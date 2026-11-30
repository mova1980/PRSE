import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bot, X, Send, Trash2, AlertCircle } from "lucide-react";
import { Language } from "../types/prse";

interface MessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  meta?: string;
}

interface AIAssistantWidgetProps {
  lang: Language;
  contextSummary: string;
  authToken: string | null;
}

export const AIAssistantWidget: React.FC<AIAssistantWidgetProps> = ({
  lang,
  contextSummary,
  authToken,
}) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providerInfo, setProviderInfo] = useState<{
    configured: boolean;
    provider: string;
    model: string;
  } | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => {
        setProviderInfo({
          configured: Boolean(d.aiConfigured),
          provider: String(d.activeProvider ?? "gemini"),
          model: String(d.activeModel ?? "gemini-4-hydrogen"),
        });
      })
      .catch(() => {
        setProviderInfo(null);
      });
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, open]);

  const starterPrompts =
    lang === "fa"
      ? [
          "نتایج و مراحل Q0 تا RQ پرس‌وجوی فعلی را تحلیل علمی کن",
          "مرحله ۳ (Semantic Selection) دقیقاً چطور از Query Drift جلوگیری می‌کند؟",
          "تفاوت PRSE با Query2Doc، HyDE و ThinkQE از نظر دقت و هزینه چیست؟",
          "نتایج آزمون آماری Paired t-test و Wilcoxon فعلی چطور تفسیر می‌شوند؟",
        ]
      : [
          "Analyze the current Q0 to RQ trace and ranked results",
          "How does Stage 3 Semantic Selection prevent Query Drift?",
          "Compare PRSE vs Query2Doc, HyDE, and ThinkQE on cost & accuracy",
          "Interpret the current Paired t-test and Wilcoxon statistics",
        ];

  const sendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? input).trim();
    if (!content || loading) return;

    const userMsg: MessageItem = {
      id: `u_${Date.now()}`,
      role: "user",
      content,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!textToSend) setInput("");
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          lang,
          contextSummary,
          messages: nextHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Assistant request failed");
      }

      const assistantMsg: MessageItem = {
        id: `a_${Date.now()}`,
        role: "assistant",
        content: String(data.reply ?? ""),
        meta: `${data.model} · ${Number(data.latencyMs ?? 0).toFixed(0)} ms`,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to reach AI assistant");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Expandable Glassmorphic Assistant Drawer anchored bottom-left */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-24 left-6 z-50 w-[min(420px,calc(100vw-3rem))] h-[min(560px,calc(100vh-8rem))] glass-panel rounded-2xl flex flex-col overflow-hidden"
            dir={lang === "fa" ? "rtl" : "ltr"}
          >
            {/* Assistant Header */}
            <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                    <span className="font-mono text-blue-600 dark:text-cyan-400">PRSE Ai</span>
                    <span>·</span>
                    <span className="font-semibold">
                      {lang === "fa" ? "دستیار علمی هوشمند" : "Scientific Assistant"}
                    </span>
                  </h3>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    {providerInfo
                      ? `${providerInfo.provider} · ${providerInfo.model}`
                      : "env-configured AI"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setError(null);
                    }}
                    title={lang === "fa" ? "پاک کردن گفتگو" : "Clear chat"}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close AI Assistant"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages Area */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {lang === "fa"
                      ? "سلام! من دستیار پژوهشی PRSE هستم و به وضعیت زنده آزمایش فعلی شما (پرس‌وجوی Q0، مراحل Q1 تا RQ و نتایج بنچمارک) دسترسی دارم. هر سؤال علمی یا تحلیلی دارید بپرسید:"
                      : "Hello! I am the PRSE Scientific Assistant with live visibility into your current query trace (Q0–RQ) and benchmark metrics. Ask any research or diagnostic question:"}
                  </p>
                  <div className="space-y-2">
                    {starterPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => sendMessage(prompt)}
                        className="w-full text-start text-xs p-2.5 rounded-xl glass-subtle hover:border-blue-400/70 dark:hover:border-blue-500/60 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                        msg.role === "user"
                          ? "bg-blue-600 text-white"
                          : "glass-subtle text-slate-800 dark:text-slate-100"
                      }`}
                    >
                      {msg.content}
                    </div>
                    {msg.meta && (
                      <span className="mt-1 px-1 text-[10px] font-mono text-slate-400">
                        {msg.meta}
                      </span>
                    )}
                  </div>
                ))
              )}

              {loading && (
                <div className="flex items-start">
                  <div className="glass-subtle rounded-2xl px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                    {lang === "fa"
                      ? "در حال تحلیل علمی و تدوین پاسخ..."
                      : "Analyzing experiment context..."}
                  </div>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50/90 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-xl p-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            {/* Input Footer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="p-3 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  lang === "fa"
                    ? "سؤال علمی خود را بنویسید..."
                    : "Ask a scientific question..."
                }
                className="flex-1 px-3 py-2 text-xs rounded-xl glass-subtle text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send message"
                className="w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4 rtl:rotate-180" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Circular Glowing PRSE Ai Floating Button pinned at Bottom-Left */}
      <div className="fixed bottom-6 left-6 z-50">
        <motion.span
          aria-hidden="true"
          animate={{
            scale: [1, 1.24, 1],
            opacity: [0.55, 0.15, 0.55],
          }}
          transition={{
            duration: 2.6,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="absolute inset-0 rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-indigo-500 blur-md pointer-events-none"
        />
        <motion.button
          type="button"
          onClick={() => setOpen((o) => !o)}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.94 }}
          aria-label={
            lang === "fa" ? "باز کردن دستیار PRSE Ai" : "Toggle PRSE Ai Assistant"
          }
          style={{
            boxShadow:
              "0 0 24px rgba(37, 99, 235, 0.65), 0 0 44px rgba(6, 182, 212, 0.45), inset 0 1px 1px rgba(255,255,255,0.45)",
          }}
          className="relative w-16 h-16 rounded-full bg-gradient-to-br from-blue-600 via-cyan-500 to-indigo-600 text-white border border-white/50 flex flex-col items-center justify-center p-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          {open ? (
            <X className="w-6 h-6" />
          ) : (
            <span
              dir="ltr"
              className="text-xs font-black tracking-tighter leading-tight font-mono drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)] text-center"
            >
              PRSE<br />Ai
            </span>
          )}
        </motion.button>
      </div>
    </>
  );
};
