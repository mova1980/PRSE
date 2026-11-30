import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

export type LLMBaselineMethod = "Query2Doc" | "HyDE" | "ThinkQE";
export type ActiveAIProvider = "gemini" | "openai_compatible";

export interface LLMQueryInput {
  qid: string;
  text: string;
}

export interface LLMBaselineResultItem {
  qid: string;
  query: string;
  method: LLMBaselineMethod;
  generatedText: string;
  reasoningSteps: string[];
  expansionTerms: string[];
  latencyMs: number;
  tokenCount: number;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface StoredAdminCredential {
  username: string;
  salt: string;
  hash: string;
  createdAt: string;
}

// Ephemeral fallback signing key when SESSION_SECRET is not set in env
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString("hex");
const TOKEN_TTL_SECONDS = 60 * 60 * 24;

// Server-side persistent cache & optional first-run admin credential store
const CACHE_FILE_PATH = path.join(os.tmpdir(), "prse-llm-baseline-cache.json");
const ADMIN_AUTH_FILE_PATH = path.join(os.tmpdir(), "prse-admin-auth.json");
const baselineCache = new Map<string, LLMBaselineResultItem>();
let inMemoryAdminCred: StoredAdminCredential | null = null;

try {
  if (fs.existsSync(CACHE_FILE_PATH)) {
    const raw = fs.readFileSync(CACHE_FILE_PATH, "utf-8");
    const entries = JSON.parse(raw) as Array<[string, LLMBaselineResultItem]>;
    if (Array.isArray(entries)) {
      for (const [k, v] of entries) baselineCache.set(k, v);
    }
  }
} catch {
  // Ignore corrupted cache file
}

try {
  if (fs.existsSync(ADMIN_AUTH_FILE_PATH)) {
    const raw = fs.readFileSync(ADMIN_AUTH_FILE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as StoredAdminCredential;
    if (parsed?.username && parsed?.salt && parsed?.hash) {
      inMemoryAdminCred = parsed;
    }
  }
} catch {
  // Ignore corrupted credential file
}

function setCachedBaseline(key: string, value: LLMBaselineResultItem) {
  baselineCache.set(key, value);
  try {
    const serialized = JSON.stringify(Array.from(baselineCache.entries()).slice(-300));
    fs.writeFileSync(CACHE_FILE_PATH, serialized, "utf-8");
  } catch {
    // Non-fatal on read-only filesystems
  }
}

function getEnvAdminCredentials(): { username: string; password: string } | null {
  const password = process.env.ADMIN_PASSWORD?.trim();
  if (!password) return null;
  const username = process.env.ADMIN_USERNAME?.trim() || "admin";
  return { username, password };
}

function safeCompareText(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a, "utf-8").digest();
  const hb = crypto.createHash("sha256").update(b, "utf-8").digest();
  return crypto.timingSafeEqual(ha, hb);
}

function hashPasswordScrypt(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash: derived };
}

function verifyScryptPassword(password: string, cred: StoredAdminCredential): boolean {
  const { hash } = hashPasswordScrypt(password, cred.salt);
  const bufA = Buffer.from(hash, "hex");
  const bufB = Buffer.from(cred.hash, "hex");
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(username: string): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({ sub: username, role: "admin", iat: now, exp: now + TOKEN_TTL_SECONDS }),
    "utf-8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): { sub: string; role: string } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payloadB64)
    .digest();
  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigB64, "base64url");
  } catch {
    return null;
  }
  if (expectedSig.length !== providedSig.length || !crypto.timingSafeEqual(expectedSig, providedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf-8")) as {
      sub?: string;
      role?: string;
      exp?: number;
    };
    const now = Math.floor(Date.now() / 1000);
    if (!parsed.sub || !parsed.exp || parsed.exp < now) {
      return null;
    }
    return { sub: parsed.sub, role: parsed.role || "admin" };
  } catch {
    return null;
  }
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token =
    typeof authHeader === "string" && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
  const session = token ? verifySessionToken(token) : null;
  if (!session) {
    res.status(401).json({
      error: "Authentication required. Please sign in.",
      code: "UNAUTHORIZED",
    });
    return;
  }
  (req as Request & { user?: { sub: string; role: string } }).user = session;
  next();
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient503 =
        (msg.includes("503") || msg.includes("UNAVAILABLE")) &&
        !msg.includes("429") &&
        !msg.includes("RESOURCE_EXHAUSTED");
      if (!isTransient503 || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 450 * attempt));
    }
  }
  throw lastErr;
}

function sendAIError(res: Response, err: unknown, lang: "fa" | "en" = "en") {
  const message = err instanceof Error ? err.message : String(err);

  if (message === "AI_API_KEY_NOT_CONFIGURED") {
    res.status(503).json({
      error:
        lang === "fa"
          ? "کلید API در فایل .env یا Settings > Secrets تنظیم نشده است. روش‌های کلاسیک BM25، RM3، Rocchio و PRSE بدون نیاز به API کاملاً فعال هستند."
          : "AI API key is not configured in Settings > Secrets (or .env). Classical BM25, RM3, Rocchio, and PRSE pipelines remain fully operational.",
      code: "MISSING_API_KEY",
    });
    return;
  }

  if (message.includes("429") || message.includes("RESOURCE_EXHAUSTED")) {
    const retryMatch = message.match(/retry in\s+([\d.]+)s/i);
    const waitSec = retryMatch ? Math.ceil(Number(retryMatch[1])) : 15;
    res.status(429).json({
      error:
        lang === "fa"
          ? `محدودیت نرخ درخواست رایگان Gemini (۵ درخواست در دقیقه) پر شده است. لطفاً ${waitSec} ثانیه صبر کنید و دوباره تلاش کنید، یا در بخش Settings > Secrets یک کلید API دارای صورت‌حساب (Paid Tier) انتخاب کنید.`
          : `Gemini Free Tier rate limit (5 requests/min) temporarily reached. Please retry in ~${waitSec}s, or select a billing-enabled API key in Settings > Secrets for higher quota.`,
      code: "RATE_LIMIT_EXCEEDED",
      retryAfterSeconds: waitSec,
    });
    return;
  }

  if (message.includes("403") || message.includes("PERMISSION_DENIED") || message.includes("API_KEY_INVALID")) {
    res.status(403).json({
      error:
        lang === "fa"
          ? "کلید API نامعتبر است یا دسترسی ندارد. لطفاً کلید خود را در Settings > Secrets بررسی کنید."
          : "API key is invalid or lacks permission. Please verify your key in Settings > Secrets.",
      code: "API_KEY_INVALID",
    });
    return;
  }

  console.error("AI endpoint error:", message);
  res.status(500).json({
    error: `AI execution error: ${message}`,
    code: "UPSTREAM_ERROR",
  });
}

function resolveAIProvider(): {
  provider: ActiveAIProvider;
  configured: boolean;
  model: string;
  baseUrl?: string;
} {
  const explicit = process.env.AI_PROVIDER?.trim().toLowerCase();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const hasGemini = Boolean(geminiKey && geminiKey !== "MY_GEMINI_API_KEY");
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const openaiBase = process.env.OPENAI_BASE_URL?.trim();
  const hasOpenAI = Boolean(
    (openaiKey && openaiKey !== "MY_OPENAI_API_KEY") || openaiBase
  );

  if (explicit === "openai_compatible" || (!hasGemini && hasOpenAI)) {
    return {
      provider: "openai_compatible",
      configured: hasOpenAI,
      model: process.env.AI_MODEL?.trim() || "gpt-4o-mini",
      baseUrl: (openaiBase || "https://api.openai.com/v1").replace(/\/+$/, ""),
    };
  }

  return {
    provider: "gemini",
    configured: hasGemini,
    model: process.env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen",
  };
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("AI_API_KEY_NOT_CONFIGURED");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function callOpenAICompatible(params: {
  baseUrl: string;
  model: string;
  systemInstruction: string;
  messages: Array<{ role: "user" | "assistant" | "system"; content: string }>;
  jsonMode?: boolean;
}): Promise<{ text: string; totalTokens: number }> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
  }

  const bodyPayload: Record<string, unknown> = {
    model: params.model,
    messages: [
      { role: "system", content: params.systemInstruction },
      ...params.messages,
    ],
  };

  if (params.jsonMode) {
    bodyPayload.response_format = { type: "json_object" };
  }

  const res = await fetch(`${params.baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify(bodyPayload),
  });

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { total_tokens?: number };
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(data.error?.message || `HTTP ${res.status} from AI provider`);
  }

  const text = data.choices?.[0]?.message?.content ?? "";
  const totalTokens =
    data.usage?.total_tokens ?? Math.ceil(text.split(/\s+/).length * 1.4);
  return { text, totalTokens };
}

function getMethodDescription(method: LLMBaselineMethod): string {
  if (method === "Query2Doc") {
    return "Query2Doc (Wang et al., EMNLP 2023): write a concise pseudo-relevant passage (55-80 words) directly answering the query and extract 8-12 expansionTerms.";
  }
  if (method === "HyDE") {
    return "HyDE (Gao et al., ACL Findings 2023): generate a hypothetical encyclopedic/scientific passage (55-85 words) matching the query and extract 8-12 expansionTerms.";
  }
  return "ThinkQE (Yao et al., Findings of EMNLP 2025): perform brief 2-step intent/disambiguation reasoning in reasoningSteps, summarize in generatedText (45-70 words), and extract 8-12 expansionTerms.";
}

async function runSingleQueryAllBaselines(
  item: LLMQueryInput
): Promise<LLMBaselineResultItem[]> {
  const resolved = resolveAIProvider();
  if (!resolved.configured) {
    throw new Error("AI_API_KEY_NOT_CONFIGURED");
  }

  const methods: LLMBaselineMethod[] = ["Query2Doc", "HyDE", "ThinkQE"];
  const cachedAll = methods.map((m) =>
    baselineCache.get(`${resolved.provider}:${resolved.model}:${m}:${item.qid}:${item.text}`)
  );
  if (cachedAll.every((c): c is LLMBaselineResultItem => Boolean(c))) {
    return cachedAll;
  }

  const start = performance.now();
  const systemInstruction = `You are evaluating three Information Retrieval LLM baselines on a single query:
1. ${getMethodDescription("Query2Doc")}
2. ${getMethodDescription("HyDE")}
3. ${getMethodDescription("ThinkQE")}
Return a single JSON object with keys "Query2Doc", "HyDE", and "ThinkQE".`;

  const userPrompt = `Query (${item.qid}): "${item.text}"`;
  let rawJsonText = "{}";
  let totalTokens = 0;

  if (resolved.provider === "openai_compatible") {
    const out = await withRetry(() =>
      callOpenAICompatible({
        baseUrl: resolved.baseUrl!,
        model: resolved.model,
        systemInstruction,
        messages: [{ role: "user", content: userPrompt }],
        jsonMode: true,
      })
    );
    rawJsonText = out.text;
    totalTokens = out.totalTokens;
  } else {
    const ai = createGeminiClient();
    const methodObjSchema = {
      type: Type.OBJECT,
      properties: {
        generatedText: { type: Type.STRING },
        reasoningSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
        expansionTerms: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ["generatedText", "expansionTerms"],
    };

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: resolved.model,
        contents: userPrompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              Query2Doc: methodObjSchema,
              HyDE: methodObjSchema,
              ThinkQE: methodObjSchema,
            },
            required: ["Query2Doc", "HyDE", "ThinkQE"],
          },
        },
      })
    );
    rawJsonText = (response.text ?? "{}").trim();
    totalTokens =
      (response.usageMetadata?.totalTokenCount ?? 0) ||
      Math.ceil(rawJsonText.split(/\s+/).length * 1.4);
  }

  const elapsed = Math.round((performance.now() - start) * 100) / 100;
  const parsed = JSON.parse(rawJsonText) as Record<
    string,
    { generatedText?: string; reasoningSteps?: string[]; expansionTerms?: string[] }
  >;

  const perMethodTokens = Math.max(40, Math.round(totalTokens / 3));
  return methods.map((m) => {
    const block = parsed[m] ?? {};
    const entry: LLMBaselineResultItem = {
      qid: item.qid,
      query: item.text,
      method: m,
      generatedText: String(block.generatedText ?? ""),
      reasoningSteps: Array.isArray(block.reasoningSteps)
        ? block.reasoningSteps.map(String)
        : [],
      expansionTerms: Array.isArray(block.expansionTerms)
        ? block.expansionTerms.map(String)
        : [],
      latencyMs: elapsed,
      tokenCount: perMethodTokens,
    };
    setCachedBaseline(
      `${resolved.provider}:${resolved.model}:${m}:${item.qid}:${item.text}`,
      entry
    );
    return entry;
  });
}

async function runBatchedMethodQueries(
  method: LLMBaselineMethod,
  queries: LLMQueryInput[]
): Promise<LLMBaselineResultItem[]> {
  const resolved = resolveAIProvider();
  if (!resolved.configured) {
    throw new Error("AI_API_KEY_NOT_CONFIGURED");
  }

  const uncached: LLMQueryInput[] = [];
  const cachedMap = new Map<string, LLMBaselineResultItem>();

  for (const q of queries) {
    const key = `${resolved.provider}:${resolved.model}:${method}:${q.qid}:${q.text}`;
    const hit = baselineCache.get(key);
    if (hit) cachedMap.set(q.qid, hit);
    else uncached.push(q);
  }

  if (uncached.length > 0) {
    const start = performance.now();
    const systemInstruction = `You are evaluating ${getMethodDescription(method)}
Process EVERY query in the input JSON array and return a JSON object with a "results" array matching each input qid.`;

    const userPrompt = JSON.stringify(uncached);
    let rawJsonText = '{"results":[]}';
    let totalTokens = 0;

    if (resolved.provider === "openai_compatible") {
      const out = await withRetry(() =>
        callOpenAICompatible({
          baseUrl: resolved.baseUrl!,
          model: resolved.model,
          systemInstruction,
          messages: [{ role: "user", content: userPrompt }],
          jsonMode: true,
        })
      );
      rawJsonText = out.text;
      totalTokens = out.totalTokens;
    } else {
      const ai = createGeminiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: resolved.model,
          contents: userPrompt,
          config: {
            systemInstruction,
            thinkingConfig: {
              thinkingLevel:
                method === "ThinkQE" ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
            },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                results: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      qid: { type: Type.STRING },
                      generatedText: { type: Type.STRING },
                      reasoningSteps: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      expansionTerms: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                    required: ["qid", "generatedText", "expansionTerms"],
                  },
                },
              },
              required: ["results"],
            },
          },
        })
      );
      rawJsonText = (response.text ?? '{"results":[]}').trim();
      totalTokens =
        (response.usageMetadata?.totalTokenCount ?? 0) ||
        Math.ceil(rawJsonText.split(/\s+/).length * 1.4);
    }

    const totalElapsed = Math.round((performance.now() - start) * 100) / 100;
    const perQueryLatency =
      Math.round((totalElapsed / Math.max(1, uncached.length)) * 100) / 100;
    const perQueryTokens = Math.max(
      35,
      Math.round(totalTokens / Math.max(1, uncached.length))
    );

    const parsed = JSON.parse(rawJsonText) as {
      results?: Array<{
        qid?: string;
        generatedText?: string;
        reasoningSteps?: string[];
        expansionTerms?: string[];
      }>;
    };

    const byQid = new Map(
      (parsed.results ?? []).map((r) => [String(r.qid ?? ""), r])
    );

    for (let i = 0; i < uncached.length; i++) {
      const q = uncached[i];
      const item = byQid.get(q.qid) ?? parsed.results?.[i] ?? {};
      const entry: LLMBaselineResultItem = {
        qid: q.qid,
        query: q.text,
        method,
        generatedText: String(item.generatedText ?? ""),
        reasoningSteps: Array.isArray(item.reasoningSteps)
          ? item.reasoningSteps.map(String)
          : [],
        expansionTerms: Array.isArray(item.expansionTerms)
          ? item.expansionTerms.map(String)
          : [],
        latencyMs: perQueryLatency,
        tokenCount: perQueryTokens,
      };
      cachedMap.set(q.qid, entry);
      setCachedBaseline(
        `${resolved.provider}:${resolved.model}:${method}:${q.qid}:${q.text}`,
        entry
      );
    }
  }

  return queries.map((q) => cachedMap.get(q.qid)!);
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    const resolved = resolveAIProvider();
    const envAdmin = getEnvAdminCredentials();
    res.json({
      status: "ok",
      aiConfigured: resolved.configured,
      activeProvider: resolved.provider,
      activeModel: resolved.model,
      needsInitialSetup: !envAdmin && !inMemoryAdminCred,
    });
  });

  // Auth Status (checks whether first-run admin setup is needed and validates Bearer token if sent)
  app.get("/api/auth/status", (req: Request, res: Response) => {
    const envAdmin = getEnvAdminCredentials();
    const needsInitialSetup = !envAdmin && !inMemoryAdminCred;
    const configuredUsername =
      envAdmin?.username || inMemoryAdminCred?.username || process.env.ADMIN_USERNAME?.trim() || "admin";

    const authHeader = req.headers.authorization;
    const token =
      typeof authHeader === "string" && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : "";
    const session = token ? verifySessionToken(token) : null;

    res.json({
      authenticated: Boolean(session),
      username: session?.sub ?? null,
      needsInitialSetup,
      configuredUsername,
    });
  });

  // One-time First-Run Admin Claim (only active when ADMIN_PASSWORD env var is unset AND no hash exists yet)
  app.post("/api/auth/setup", (req: Request, res: Response) => {
    const lang = req.body?.lang === "fa" ? "fa" : "en";
    const envAdmin = getEnvAdminCredentials();
    if (envAdmin || inMemoryAdminCred) {
      res.status(409).json({
        error:
          lang === "fa"
            ? "حساب ادمین قبلاً پیکربندی شده است. لطفاً وارد شوید."
            : "Admin account is already configured. Please sign in.",
        code: "ALREADY_CONFIGURED",
      });
      return;
    }

    const username =
      typeof req.body?.username === "string" ? req.body.username.trim() : "admin";
    const password =
      typeof req.body?.password === "string" ? req.body.password : "";

    if (!username || username.length < 3) {
      res.status(400).json({
        error: lang === "fa" ? "نام کاربری معتبر نیست." : "Invalid username.",
        code: "INVALID_INPUT",
      });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({
        error:
          lang === "fa"
            ? "رمز عبور باید حداقل ۸ کاراکتر باشد."
            : "Password must be at least 8 characters.",
        code: "WEAK_PASSWORD",
      });
      return;
    }

    const { salt, hash } = hashPasswordScrypt(password);
    const cred: StoredAdminCredential = {
      username,
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };
    inMemoryAdminCred = cred;
    try {
      fs.writeFileSync(ADMIN_AUTH_FILE_PATH, JSON.stringify(cred), "utf-8");
    } catch {
      // Safe fallback in memory on read-only serverless FS
    }

    const token = signSessionToken(username);
    res.json({ token, username, role: "admin" });
  });

  // Admin Login (verifies server-side against process.env ADMIN_PASSWORD or scrypt hash)
  app.post("/api/auth/login", (req: Request, res: Response) => {
    const lang = req.body?.lang === "fa" ? "fa" : "en";
    const username =
      typeof req.body?.username === "string" ? req.body.username.trim() : "";
    const password =
      typeof req.body?.password === "string" ? req.body.password : "";

    if (!username || !password) {
      res.status(400).json({
        error:
          lang === "fa"
            ? "نام کاربری و کلمه عبور الزامی است."
            : "Username and password are required.",
        code: "INVALID_INPUT",
      });
      return;
    }

    const envAdmin = getEnvAdminCredentials();
    if (envAdmin) {
      const userOk = safeCompareText(username, envAdmin.username);
      const passOk = safeCompareText(password, envAdmin.password);
      if (!userOk || !passOk) {
        res.status(401).json({
          error:
            lang === "fa"
              ? "نام کاربری یا کلمه عبور ادمین نادرست است."
              : "Invalid admin username or password.",
          code: "INVALID_CREDENTIALS",
        });
        return;
      }
      const token = signSessionToken(envAdmin.username);
      res.json({ token, username: envAdmin.username, role: "admin" });
      return;
    }

    if (!inMemoryAdminCred) {
      res.status(403).json({
        error:
          lang === "fa"
            ? "ابتدا رمز ادمین را در فرم راه‌اندازی اولیه تنظیم کنید."
            : "Please complete initial admin password setup first.",
        code: "SETUP_REQUIRED",
      });
      return;
    }

    const userOk = safeCompareText(username, inMemoryAdminCred.username);
    const passOk = verifyScryptPassword(password, inMemoryAdminCred);
    if (!userOk || !passOk) {
      res.status(401).json({
        error:
          lang === "fa"
            ? "نام کاربری یا کلمه عبور ادمین نادرست است."
            : "Invalid admin username or password.",
        code: "INVALID_CREDENTIALS",
      });
      return;
    }

    const token = signSessionToken(inMemoryAdminCred.username);
    res.json({ token, username: inMemoryAdminCred.username, role: "admin" });
  });

  app.get("/api/auth/me", requireAuth, (req: Request, res: Response) => {
    const user = (req as Request & { user?: { sub: string; role: string } }).user;
    res.json({ authenticated: true, username: user?.sub, role: user?.role });
  });

  // Protected PRSE Ai Assistant endpoint
  app.post("/api/assistant/chat", requireAuth, async (req: Request, res: Response) => {
    const lang = req.body?.lang === "fa" ? "fa" : "en";
    try {
      const { messages, contextSummary } = req.body as {
        messages?: ChatMessage[];
        lang?: "fa" | "en";
        contextSummary?: string;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({
          error: "Messages array is required.",
          code: "INVALID_INPUT",
        });
        return;
      }

      const resolved = resolveAIProvider();
      if (!resolved.configured) {
        throw new Error("AI_API_KEY_NOT_CONFIGURED");
      }

      const systemInstruction = `You are PRSE Ai, a senior Information Retrieval (IR) & NLP Research Scientist integrated inside the "PRSE Research Workbench".
Your domain expertise centers on the paper: "PRSE: A Lightweight Model-Agnostic Framework for Pre-Retrieval Semantic Enrichment".
Core architecture you know accurately:
- PRSE is an independent, lightweight, model-agnostic pre-retrieval layer placed BEFORE query expansion (RM3, Rocchio) and retrieval (BM25, PyTerrier, Pyserini, Dense/Hybrid).
- 5 Stages:
  1. Query Analysis -> Q1 (normalization, tokenization, stop-word removal, IDF keyword extraction).
  2. Semantic Completion -> Q2 (conceptual & contextual enrichment + PMI co-occurrence + background knowledge WITHOUT directly appending strings to the raw query yet).
  3. Semantic Selection -> Q3 (semantic relevance scoring, importance estimation, MMR diversity, and Query Drift filtering to retain Top-K concepts).
  4. Enriched Query Construction -> Q4 (preserving original query structure, weighted concept integration, semantic links).
  5. Retrieval Integration Layer -> RQ (packaging weighted request for BM25, RM3, or Rocchio).
- Baselines compared: BM25 (1995), RM3 (2001), Rocchio, Query2Doc (2023), HyDE (2023), ThinkQE (2025), PRSE+BM25 (2026), PRSE+RM3 (2026).

Instructions:
- Answer in ${lang === "fa" ? "clear, fluent academic Persian (with accurate English IR terms like Query Drift, BM25, nDCG@10, RM3)" : "clear, rigorous academic English"}.
- Ground your response in the user's live workspace context when provided below.
- Be concise, accurate, scientific, and helpful.

Live Workbench Context:
${contextSummary || "No active trace provided."}`;

      const start = performance.now();
      let reply = "";

      if (resolved.provider === "openai_compatible") {
        const out = await withRetry(() =>
          callOpenAICompatible({
            baseUrl: resolved.baseUrl!,
            model: resolved.model,
            systemInstruction,
            messages: messages.slice(-12).map((m) => ({
              role: m.role,
              content: m.content,
            })),
          })
        );
        reply = out.text;
      } else {
        const ai = createGeminiClient();
        const contents = messages.slice(-12).map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        }));
        const response = await withRetry(() =>
          ai.models.generateContent({
            model: resolved.model,
            contents,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          })
        );
        reply = (response.text ?? "").trim();
      }

      const latencyMs = Math.round((performance.now() - start) * 100) / 100;
      res.json({
        reply,
        provider: resolved.provider,
        model: resolved.model,
        latencyMs,
      });
    } catch (err: unknown) {
      sendAIError(res, err, lang);
    }
  });

  // Protected Single-query 3-baseline comparison in 1 API call
  app.post("/api/baselines/llm-compare", requireAuth, async (req: Request, res: Response) => {
    const lang = req.body?.lang === "fa" ? "fa" : "en";
    try {
      const { qid, text } = req.body as { qid?: string; text?: string };
      if (!text || !text.trim()) {
        res.status(400).json({ error: "Query text is required.", code: "INVALID_INPUT" });
        return;
      }
      const results = await runSingleQueryAllBaselines({
        qid: qid || "CUSTOM",
        text: text.trim(),
      });
      res.json({ results });
    } catch (err: unknown) {
      sendAIError(res, err, lang);
    }
  });

  // Protected Batched LLM Baselines endpoint
  app.post("/api/baselines/llm", requireAuth, async (req: Request, res: Response) => {
    const lang = req.body?.lang === "fa" ? "fa" : "en";
    try {
      const { method, queries } = req.body as {
        method?: LLMBaselineMethod;
        queries?: LLMQueryInput[];
      };

      if (
        !method ||
        !["Query2Doc", "HyDE", "ThinkQE"].includes(method) ||
        !Array.isArray(queries) ||
        queries.length === 0
      ) {
        res.status(400).json({
          error:
            "Invalid request payload. Expected method (Query2Doc | HyDE | ThinkQE) and non-empty queries array.",
          code: "INVALID_INPUT",
        });
        return;
      }

      if (queries.length > 25) {
        res.status(400).json({
          error: "Maximum 25 queries per batch LLM baseline call.",
          code: "BATCH_LIMIT_EXCEEDED",
        });
        return;
      }

      const results = await runBatchedMethodQueries(method, queries);
      res.json({ method, results });
    } catch (err: unknown) {
      sendAIError(res, err, lang);
    }
  });

  return app;
}
