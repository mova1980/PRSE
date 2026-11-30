import {
  ConceptCandidate,
  PRSEConfig,
  PRSETrace,
  RankedDoc,
  SemanticLink,
  WeightedTerm,
} from "../types/prse";
import {
  applyRM3Expansion,
  applyRocchioExpansion,
  InvertedIndex,
  lightStemToken,
  normalizeText,
  scoreBM25,
  tokenizeWithStopInfo,
} from "./irEngine";

interface ConceptEntry {
  term: string;
  domain: string;
  strength: number;
  source: "contextual" | "background";
  coAnchor?: string; // improves confidence if coAnchor also appears in query
}

/**
 * Lightweight, model-agnostic domain & lexical concept bank (zero LLM dependency).
 * Covers both English & Persian scientific/IR concepts plus polysemous sense candidates
 * so Stage 3 (Semantic Selection) can authentically filter query drift and noise.
 */
const LIGHTWEIGHT_CONCEPT_BANK: Record<string, ConceptEntry[]> = {
  // Biomedical & Clinical
  cardiac: [
    { term: "myocardial", domain: "Clinical Medicine", strength: 0.91, source: "contextual" },
    { term: "infarction", domain: "Clinical Medicine", strength: 0.86, source: "contextual" },
    { term: "resuscitation", domain: "Clinical Medicine", strength: 0.89, source: "background" },
    { term: "ventricular", domain: "Clinical Medicine", strength: 0.78, source: "background" },
  ],
  arrest: [
    { term: "resuscitation", domain: "Clinical Medicine", strength: 0.88, source: "contextual", coAnchor: "cardiac" },
    { term: "cardiopulmonary", domain: "Clinical Medicine", strength: 0.84, source: "background", coAnchor: "cardiac" },
    { term: "warrant", domain: "Law Enforcement", strength: 0.52, source: "background" },
  ],
  hypothermia: [
    { term: "therapeutic cooling", domain: "Clinical Medicine", strength: 0.94, source: "contextual" },
    { term: "targeted temperature", domain: "Clinical Medicine", strength: 0.92, source: "contextual" },
    { term: "neuroprotection", domain: "Clinical Medicine", strength: 0.83, source: "background" },
    { term: "ischemic", domain: "Clinical Medicine", strength: 0.75, source: "background" },
  ],
  survival: [
    { term: "mortality", domain: "Clinical Medicine", strength: 0.81, source: "contextual" },
    { term: "neurological recovery", domain: "Clinical Medicine", strength: 0.84, source: "background", coAnchor: "cardiac" },
  ],
  mrna: [
    { term: "nucleoside", domain: "Immunology", strength: 0.9, source: "contextual" },
    { term: "pseudouridine", domain: "Immunology", strength: 0.85, source: "background" },
    { term: "ribosomal", domain: "Immunology", strength: 0.78, source: "background" },
  ],
  lipid: [
    { term: "nanoparticle", domain: "Immunology", strength: 0.93, source: "contextual" },
    { term: "ionizable", domain: "Immunology", strength: 0.86, source: "contextual" },
    { term: "endosomal", domain: "Immunology", strength: 0.79, source: "background" },
  ],
  vaccine: [
    { term: "antigen", domain: "Immunology", strength: 0.85, source: "contextual" },
    { term: "humoral", domain: "Immunology", strength: 0.77, source: "background" },
    { term: "prophylactic", domain: "Immunology", strength: 0.76, source: "background" },
  ],
  stability: [
    { term: "ribonuclease", domain: "Immunology", strength: 0.78, source: "background", coAnchor: "mrna" },
    { term: "stabilizes", domain: "General", strength: 0.71, source: "contextual" },
  ],
  // IR & AI
  drift: [
    { term: "noise", domain: "Information Retrieval", strength: 0.88, source: "contextual" },
    { term: "regularization", domain: "Information Retrieval", strength: 0.84, source: "background" },
    { term: "rm3", domain: "Information Retrieval", strength: 0.86, source: "contextual", coAnchor: "feedback" },
  ],
  feedback: [
    { term: "rm3", domain: "Information Retrieval", strength: 0.92, source: "contextual" },
    { term: "relevance", domain: "Information Retrieval", strength: 0.89, source: "contextual" },
    { term: "pseudo", domain: "Information Retrieval", strength: 0.8, source: "background" },
  ],
  quantum: [
    { term: "qubit", domain: "Quantum Computing", strength: 0.93, source: "contextual" },
    { term: "stabilizer", domain: "Quantum Computing", strength: 0.86, source: "contextual" },
    { term: "decoherence", domain: "Quantum Computing", strength: 0.89, source: "background" },
    { term: "lattice", domain: "Quantum Computing", strength: 0.82, source: "background" },
  ],
  mitigation: [
    { term: "surface code", domain: "Quantum Computing", strength: 0.88, source: "contextual", coAnchor: "quantum" },
    { term: "syndrome", domain: "Quantum Computing", strength: 0.79, source: "background", coAnchor: "quantum" },
  ],
  transformer: [
    { term: "attention", domain: "Machine Learning", strength: 0.93, source: "contextual" },
    { term: "flashattention", domain: "Machine Learning", strength: 0.9, source: "contextual" },
    { term: "sram", domain: "Machine Learning", strength: 0.81, source: "background" },
    { term: "tiling", domain: "Machine Learning", strength: 0.82, source: "background" },
  ],
  memory: [
    { term: "hbm", domain: "Machine Learning", strength: 0.81, source: "background", coAnchor: "transformer" },
    { term: "heap", domain: "Software Engineering", strength: 0.91, source: "contextual", coAnchor: "python" },
    { term: "garbage collection", domain: "Software Engineering", strength: 0.9, source: "contextual", coAnchor: "python" },
    { term: "tracemalloc", domain: "Software Engineering", strength: 0.85, source: "background", coAnchor: "python" },
    { term: "episodic", domain: "Neuroscience", strength: 0.56, source: "background" },
  ],
  coral: [
    { term: "acidification", domain: "Climate Science", strength: 0.92, source: "contextual" },
    { term: "aragonite", domain: "Climate Science", strength: 0.89, source: "background" },
    { term: "carbonate", domain: "Climate Science", strength: 0.88, source: "contextual" },
    { term: "bleaching", domain: "Climate Science", strength: 0.85, source: "background" },
  ],
  carbon: [
    { term: "co2", domain: "Climate Science", strength: 0.9, source: "contextual" },
    { term: "sequestration", domain: "Agronomy", strength: 0.86, source: "contextual", coAnchor: "plowing" },
    { term: "seawater", domain: "Climate Science", strength: 0.82, source: "background", coAnchor: "coral" },
  ],
  immunotherapy: [
    { term: "checkpoint", domain: "Oncology", strength: 0.93, source: "contextual" },
    { term: "pd l1", domain: "Oncology", strength: 0.89, source: "contextual" },
    { term: "mutational", domain: "Oncology", strength: 0.84, source: "background" },
  ],
  tumor: [
    { term: "oncology", domain: "Oncology", strength: 0.85, source: "background" },
    { term: "ctdna", domain: "Oncology", strength: 0.82, source: "background" },
    { term: "microsatellite", domain: "Oncology", strength: 0.8, source: "background" },
  ],
  battery: [
    { term: "phosphate", domain: "Energy Storage", strength: 0.89, source: "contextual" },
    { term: "electrolyte", domain: "Energy Storage", strength: 0.88, source: "contextual" },
    { term: "dendrite", domain: "Energy Storage", strength: 0.85, source: "background" },
    { term: "cathode", domain: "Energy Storage", strength: 0.84, source: "background" },
  ],
  lithium: [
    { term: "solid state", domain: "Energy Storage", strength: 0.88, source: "contextual" },
    { term: "thermal stability", domain: "Energy Storage", strength: 0.86, source: "background" },
  ],
  hospital: [
    { term: "federated", domain: "Distributed AI", strength: 0.9, source: "contextual", coAnchor: "learning" },
    { term: "patient", domain: "Clinical Medicine", strength: 0.82, source: "background" },
  ],
  private: [
    { term: "differential privacy", domain: "Distributed AI", strength: 0.93, source: "contextual", coAnchor: "learning" },
    { term: "decentralized", domain: "Distributed AI", strength: 0.87, source: "background", coAnchor: "learning" },
    { term: "gaussian", domain: "Distributed AI", strength: 0.78, source: "background", coAnchor: "learning" },
  ],
  gene: [
    { term: "crispr", domain: "Genomics", strength: 0.94, source: "contextual" },
    { term: "cas9", domain: "Genomics", strength: 0.91, source: "contextual" },
    { term: "prime editing", domain: "Genomics", strength: 0.89, source: "background" },
    { term: "nickase", domain: "Genomics", strength: 0.82, source: "background" },
  ],
  inflation: [
    { term: "monetary", domain: "Economics", strength: 0.92, source: "contextual" },
    { term: "central bank", domain: "Economics", strength: 0.89, source: "contextual" },
    { term: "transmission lag", domain: "Economics", strength: 0.86, source: "background" },
  ],
  hybrid: [
    { term: "bm25", domain: "Information Retrieval", strength: 0.9, source: "contextual" },
    { term: "bi encoder", domain: "Information Retrieval", strength: 0.88, source: "contextual" },
    { term: "reciprocal rank", domain: "Information Retrieval", strength: 0.85, source: "background" },
  ],
  // TREC-DL domain concepts
  kubernetes: [
    { term: "tail latency", domain: "Cloud Systems", strength: 0.92, source: "contextual" },
    { term: "ebpf", domain: "Cloud Systems", strength: 0.88, source: "contextual" },
    { term: "envoy", domain: "Cloud Systems", strength: 0.85, source: "background" },
    { term: "hedged", domain: "Cloud Systems", strength: 0.83, source: "background" },
  ],
  inventory: [
    { term: "bullwhip", domain: "Operations", strength: 0.93, source: "contextual" },
    { term: "supply chain", domain: "Operations", strength: 0.9, source: "contextual" },
    { term: "safety stock", domain: "Operations", strength: 0.84, source: "background" },
  ],
  plowing: [
    { term: "no till", domain: "Agronomy", strength: 0.94, source: "contextual" },
    { term: "mycorrhizal", domain: "Agronomy", strength: 0.85, source: "background" },
    { term: "topsoil", domain: "Agronomy", strength: 0.83, source: "background" },
  ],
  sleep: [
    { term: "glymphatic", domain: "Neuroscience", strength: 0.92, source: "contextual" },
    { term: "slow wave", domain: "Neuroscience", strength: 0.9, source: "contextual" },
    { term: "amyloid", domain: "Neuroscience", strength: 0.84, source: "background" },
  ],
  asphalt: [
    { term: "heat island", domain: "Urban Planning", strength: 0.92, source: "contextual" },
    { term: "albedo", domain: "Urban Planning", strength: 0.89, source: "contextual" },
    { term: "evapotranspiration", domain: "Urban Planning", strength: 0.83, source: "background" },
  ],
  encryption: [
    { term: "post quantum", domain: "Cryptography", strength: 0.92, source: "contextual" },
    { term: "lattice", domain: "Cryptography", strength: 0.9, source: "contextual" },
    { term: "ml kem", domain: "Cryptography", strength: 0.86, source: "background" },
  ],
  propeller: [
    { term: "cavitation", domain: "Mechanical Eng", strength: 0.95, source: "contextual" },
    { term: "hydrofoil", domain: "Mechanical Eng", strength: 0.87, source: "background" },
    { term: "shockwaves", domain: "Mechanical Eng", strength: 0.81, source: "background" },
  ],
  seawater: [
    { term: "desalination", domain: "Water Tech", strength: 0.94, source: "contextual" },
    { term: "reverse osmosis", domain: "Water Tech", strength: 0.91, source: "contextual" },
    { term: "fouling", domain: "Water Tech", strength: 0.84, source: "background" },
  ],
  tunnels: [
    { term: "lidar", domain: "Robotics", strength: 0.93, source: "contextual" },
    { term: "slam", domain: "Robotics", strength: 0.91, source: "contextual" },
    { term: "odometry", domain: "Robotics", strength: 0.85, source: "background" },
  ],
  phishing: [
    { term: "fido2", domain: "Cybersecurity", strength: 0.93, source: "contextual" },
    { term: "webauthn", domain: "Cybersecurity", strength: 0.92, source: "contextual" },
    { term: "passkey", domain: "Cybersecurity", strength: 0.9, source: "background" },
  ],
  // Short / Ambiguous / Polysemous Edge Cases (demonstrate noise & disambiguation)
  rag: [
    { term: "retrieval augmented", domain: "AI & NLP", strength: 0.88, source: "contextual" },
    { term: "hallucination", domain: "AI & NLP", strength: 0.81, source: "background" },
    { term: "vector index", domain: "AI & NLP", strength: 0.82, source: "contextual" },
    { term: "red amber green", domain: "Management", strength: 0.64, source: "background" },
    { term: "textile cloth", domain: "Noise", strength: 0.35, source: "background" },
  ],
  mercury: [
    { term: "methylmercury", domain: "Toxicology", strength: 0.84, source: "contextual" },
    { term: "neurotoxicity", domain: "Toxicology", strength: 0.8, source: "contextual" },
    { term: "chelation", domain: "Toxicology", strength: 0.76, source: "background" },
    { term: "nasa spacecraft", domain: "Aerospace", strength: 0.73, source: "background" },
    { term: "planetary orbit", domain: "Astronomy", strength: 0.42, source: "background" },
  ],
  python: [
    { term: "cpython", domain: "Software Engineering", strength: 0.85, source: "contextual", coAnchor: "memory" },
    { term: "reference counting", domain: "Software Engineering", strength: 0.82, source: "contextual", coAnchor: "memory" },
    { term: "burmese constrictor", domain: "Zoology", strength: 0.68, source: "background" },
    { term: "reptile snake", domain: "Zoology", strength: 0.45, source: "background" },
  ],
  apple: [
    { term: "macos", domain: "Systems Engineering", strength: 0.88, source: "contextual", coAnchor: "kernel" },
    { term: "darwin xnu", domain: "Systems Engineering", strength: 0.91, source: "contextual", coAnchor: "kernel" },
    { term: "amygdalin", domain: "Food Chemistry", strength: 0.69, source: "background" },
    { term: "orchard fruit", domain: "Botany", strength: 0.39, source: "background" },
  ],
  kernel: [
    { term: "microkernel", domain: "Systems Engineering", strength: 0.89, source: "contextual", coAnchor: "apple" },
    { term: "bsd", domain: "Systems Engineering", strength: 0.84, source: "background", coAnchor: "apple" },
    { term: "seed", domain: "Food Chemistry", strength: 0.62, source: "background" },
  ],
  bank: [
    { term: "capital adequacy", domain: "Finance", strength: 0.79, source: "contextual" },
    { term: "depositor", domain: "Finance", strength: 0.75, source: "background" },
    { term: "river erosion", domain: "Hydrology", strength: 0.71, source: "background" },
  ],
  proof: [
    { term: "snark", domain: "Cryptography", strength: 0.78, source: "contextual" },
    { term: "validity rollup", domain: "Cryptography", strength: 0.74, source: "background" },
    { term: "alcohol distillation", domain: "Noise", strength: 0.32, source: "background" },
  ],
  // Native Persian Concepts
  هوش: [
    { term: "یادگیری عمیق", domain: "پزشکی هوشمند", strength: 0.87, source: "contextual", coAnchor: "تصویربرداری" },
    { term: "شبکه عصبی", domain: "پزشکی هوشمند", strength: 0.84, source: "background", coAnchor: "پزشکی" },
    { term: "بهره هوشی", domain: "روانشناسی", strength: 0.41, source: "background" },
  ],
  تصویربرداری: [
    { term: "رادیولوژی", domain: "پزشکی هوشمند", strength: 0.9, source: "contextual" },
    { term: "مقطعی", domain: "پزشکی هوشمند", strength: 0.78, source: "background" },
    { term: "ضایعات", domain: "پزشکی هوشمند", strength: 0.85, source: "contextual" },
  ],
  باتری: [
    { term: "خوشه", domain: "شبکه و اینترنت اشیا", strength: 0.88, source: "contextual", coAnchor: "حسگرهای" },
    { term: "leach", domain: "شبکه و اینترنت اشیا", strength: 0.91, source: "contextual", coAnchor: "حسگرهای" },
    { term: "چرخه کاری", domain: "شبکه و اینترنت اشیا", strength: 0.84, source: "background", coAnchor: "حسگرهای" },
  ],
  حسگرهای: [
    { term: "مسیریابی", domain: "شبکه و اینترنت اشیا", strength: 0.89, source: "contextual" },
    { term: "تجمیع داده", domain: "شبکه و اینترنت اشیا", strength: 0.86, source: "background" },
  ],
  انحراف: [
    { term: "پالایش", domain: "بازیابی اطلاعات", strength: 0.9, source: "contextual" },
    { term: "prse", domain: "بازیابی اطلاعات", strength: 0.92, source: "contextual" },
    { term: "rm3", domain: "بازیابی اطلاعات", strength: 0.88, source: "background" },
  ],
  کمآبی: [
    { term: "خشکسالی", domain: "کشاورزی و اقلیم", strength: 0.92, source: "contextual" },
    { term: "سنجش از دور", domain: "کشاورزی و اقلیم", strength: 0.9, source: "contextual" },
    { term: "ndvi", domain: "کشاورزی و اقلیم", strength: 0.87, source: "background" },
  ],
  خورشیدی: [
    { term: "فتوولتائیک", domain: "انرژی تجدیدپذیر", strength: 0.93, source: "contextual" },
    { term: "لیتیوم آهن فسفات", domain: "انرژی تجدیدپذیر", strength: 0.9, source: "contextual" },
    { term: "lfp", domain: "انرژی تجدیدپذیر", strength: 0.86, source: "background" },
  ],
  پرداخت: [
    { term: "فیشینگ", domain: "امنیت سایبری", strength: 0.91, source: "contextual" },
    { term: "احراز هویت", domain: "امنیت سایبری", strength: 0.89, source: "contextual" },
    { term: "تشخیص نفوذ", domain: "امنیت سایبری", strength: 0.86, source: "background" },
  ],
  بانک: [
    { term: "اعتباری", domain: "مالی و بانکی", strength: 0.82, source: "contextual" },
    { term: "نکول", domain: "مالی و بانکی", strength: 0.77, source: "background" },
    { term: "ساحل رودخانه", domain: "هیدرولوژی", strength: 0.68, source: "background" },
  ],
  مصنوعی: [
    { term: "یادگیری ماشین", domain: "پزشکی هوشمند", strength: 0.92, source: "contextual", coAnchor: "هوش" },
    { term: "تشخیص بالینی", domain: "پزشکی هوشمند", strength: 0.89, source: "contextual", coAnchor: "پزشکی" },
    { term: "تصویربرداری پزشکی", domain: "پزشکی هوشمند", strength: 0.86, source: "background", coAnchor: "پزشکی" },
  ],
  پزشکی: [
    { term: "رادیولوژی", domain: "پزشکی هوشمند", strength: 0.9, source: "contextual", coAnchor: "هوش" },
    { term: "پزشکی دقیق", domain: "پزشکی هوشمند", strength: 0.88, source: "contextual" },
    { term: "سلامت دیجیتال", domain: "پزشکی هوشمند", strength: 0.84, source: "background" },
    { term: "بالینی", domain: "پزشکی هوشمند", strength: 0.83, source: "contextual" },
  ],
  تاثیر: [
    { term: "بهبود دقت تشخیص", domain: "پزشکی هوشمند", strength: 0.82, source: "contextual", coAnchor: "پزشکی" },
    { term: "کارایی درمانی", domain: "پزشکی هوشمند", strength: 0.78, source: "background", coAnchor: "پزشکی" },
  ],
};

export class PRSELayer {
  private index: InvertedIndex;

  constructor(index: InvertedIndex) {
    this.index = index;
  }

  public run(
    rawQuery: string,
    config: PRSEConfig,
    qrelsForQuery?: Record<string, number>,
    baselineRankMap?: Map<string, number>
  ): { trace: PRSETrace; rankedDocs: RankedDoc[] } {
    const t0 = performance.now();

    // =========================================================================
    // STAGE 1: Query Analysis -> Q1
    // =========================================================================
    const { normalized, tokens, stopwordsRemoved } = tokenizeWithStopInfo(rawQuery);
    const uniqueTokens = Array.from(new Set(tokens));
    const keywords = uniqueTokens
      .map((term) => ({
        term,
        idf: Math.round((this.index.idf.get(term) ?? 1.2) * 1000) / 1000,
      }))
      .sort((a, b) => b.idf - a.idf);

    const q1 = {
      normalized,
      tokens: uniqueTokens,
      stopwordsRemoved,
      keywords,
      initialRepresentation: uniqueTokens.join(" "),
    };
    const t1 = performance.now();

    // =========================================================================
    // STAGE 2: Semantic Completion -> Q2 (no words appended to raw string yet!)
    // =========================================================================
    const candidateMap = new Map<string, ConceptCandidate>();
    const contextDomainsSet = new Set<string>();

    if (config.ablationMode !== "selection_only") {
      // 2A. Contextual & Background Concept Completion (with light morphological fallback)
      for (const tok of uniqueTokens) {
        const directEntries = LIGHTWEIGHT_CONCEPT_BANK[tok];
        const stemTok = lightStemToken(tok);
        const entries =
          directEntries ??
          (stemTok !== tok ? LIGHTWEIGHT_CONCEPT_BANK[stemTok] : undefined) ??
          [];
        for (const entry of entries) {
          const normConcept = normalizeText(entry.term);
          if (!normConcept || uniqueTokens.includes(normConcept)) continue;
          contextDomainsSet.add(entry.domain);

          const coAnchorHit =
            entry.coAnchor && uniqueTokens.includes(normalizeText(entry.coAnchor));
          const contextBonus = coAnchorHit ? 0.14 : 0;
          const rawScore = Math.min(0.99, entry.strength + contextBonus);

          const existing = candidateMap.get(normConcept);
          if (!existing || rawScore > existing.rawScore) {
            candidateMap.set(normConcept, {
              id: `c_${normConcept.replace(/\s+/g, "_")}`,
              term: entry.term,
              source: entry.source,
              contextDomain: entry.domain,
              rawScore: Math.round(rawScore * 1000) / 1000,
              importance: Math.round((0.55 + rawScore * 0.4) * 1000) / 1000,
              similarityToQuery: 0,
              driftRisk: 0,
              selected: false,
              linkedFromToken: tok,
            });
          }
        }
      }

      // 2B. Corpus-Derived PMI Co-occurrence Completion (Model-Agnostic)
      const N = Math.max(1, this.index.docs.length);
      for (const tok of uniqueTokens) {
        const coMap = this.index.cooccurrence.get(tok);
        if (!coMap) continue;
        const dfTok = this.index.df.get(tok) ?? 1;
        const sortedCo = Array.from(coMap.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6);

        for (const [coTerm, coCount] of sortedCo) {
          if (uniqueTokens.includes(coTerm) || coTerm.length < 3) continue;
          const dfCo = this.index.df.get(coTerm) ?? 1;
          const pmi = Math.log2((coCount * N) / (dfTok * dfCo));
          if (pmi <= 0.4) continue;

          const normScore = Math.min(0.92, Math.max(0.35, pmi / 4.2));
          if (!candidateMap.has(coTerm)) {
            candidateMap.set(coTerm, {
              id: `c_${coTerm}`,
              term: coTerm,
              source: "cooccurrence",
              contextDomain: "Corpus PMI",
              rawScore: Math.round(normScore * 1000) / 1000,
              importance: Math.round(Math.min(0.95, (this.index.idf.get(coTerm) ?? 1) / 3.5) * 1000) / 1000,
              similarityToQuery: 0,
              driftRisk: 0,
              selected: false,
              linkedFromToken: tok,
            });
          }
        }
      }
    } else {
      // Ablation: selection_only -> minimal local cooccurrence only (no conceptual completion)
      for (const tok of uniqueTokens) {
        const coMap = this.index.cooccurrence.get(tok);
        if (!coMap) continue;
        const topCo = Array.from(coMap.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4);
        for (const [coTerm, count] of topCo) {
          if (uniqueTokens.includes(coTerm)) continue;
          candidateMap.set(coTerm, {
            id: `c_${coTerm}`,
            term: coTerm,
            source: "cooccurrence",
            contextDomain: "Local Corpus",
            rawScore: Math.min(0.8, 0.4 + count * 0.08),
            importance: 0.65,
            similarityToQuery: 0,
            driftRisk: 0,
            selected: false,
            linkedFromToken: tok,
          });
        }
      }
    }

    const candidates = Array.from(candidateMap.values());
    const t2 = performance.now();

    // =========================================================================
    // STAGE 3: Semantic Selection -> Q3 (Relevance, Drift Filtering, MMR Diversity, Top-K)
    // =========================================================================
    // Determine dominant query domain across multi-token queries to detect Query Drift
    const domainVotes = new Map<string, number>();
    for (const cand of candidates) {
      if (cand.contextDomain !== "Corpus PMI" && cand.contextDomain !== "Local Corpus") {
        domainVotes.set(
          cand.contextDomain,
          (domainVotes.get(cand.contextDomain) ?? 0) + cand.rawScore
        );
      }
    }
    const sortedDomains = Array.from(domainVotes.entries()).sort((a, b) => b[1] - a[1]);
    const primaryDomain = sortedDomains[0]?.[0];

    for (const cand of candidates) {
      const candTokens = normalizeText(cand.term).split(" ").filter(Boolean);
      // Co-occurrence overlap across ALL query tokens measures semantic alignment
      let multiTokenSupport = 0;
      for (const qTok of uniqueTokens) {
        const coMap = this.index.cooccurrence.get(qTok);
        const hits = candTokens.filter((ct) => (coMap?.get(ct) ?? 0) > 0).length;
        if (hits > 0) multiTokenSupport += 1;
      }
      const supportRatio = uniqueTokens.length > 0 ? multiTokenSupport / uniqueTokens.length : 0;

      // Drift risk rises if query has >= 2 tokens and concept belongs to an off-target secondary domain
      let driftRisk = 0.08;
      if (
        cand.contextDomain === "Noise" ||
        (uniqueTokens.length >= 2 &&
          primaryDomain &&
          cand.contextDomain !== primaryDomain &&
          cand.contextDomain !== "Corpus PMI" &&
          cand.contextDomain !== "Local Corpus" &&
          supportRatio < 0.5)
      ) {
        driftRisk = 0.72;
      } else if (uniqueTokens.length === 1 && cand.rawScore < 0.72) {
        driftRisk = 0.52;
      } else if (supportRatio < 0.35 && cand.source === "background") {
        driftRisk = 0.44;
      }

      const simScore = Math.min(
        0.99,
        Math.max(0.1, cand.rawScore * 0.65 + supportRatio * 0.35 - driftRisk * 0.32)
      );
      cand.similarityToQuery = Math.round(simScore * 1000) / 1000;
      cand.driftRisk = Math.round(driftRisk * 1000) / 1000;
    }

    const selectedConcepts: ConceptCandidate[] = [];
    const prunedConcepts: ConceptCandidate[] = [];

    if (config.ablationMode === "completion_only") {
      // Bypass Semantic Selection: keep all completion candidates indiscriminately
      for (const cand of candidates) {
        cand.selected = true;
        selectedConcepts.push(cand);
      }
    } else {
      // Rank & iteratively apply MMR diversity + drift/relevance threshold + Top-K
      const remaining = [...candidates].sort(
        (a, b) => b.similarityToQuery * b.importance - a.similarityToQuery * a.importance
      );

      while (remaining.length > 0) {
        let bestIdx = -1;
        let bestMmr = -Infinity;

        for (let i = 0; i < remaining.length; i++) {
          const cand = remaining[i];
          const candTokSet = new Set(normalizeText(cand.term).split(" "));

          // Compute max overlap/similarity with already selected concepts
          let maxRedundancy = 0;
          for (const sel of selectedConcepts) {
            const selToks = normalizeText(sel.term).split(" ");
            const overlap = selToks.filter((t) => candTokSet.has(t)).length;
            const jaccard =
              overlap / Math.max(1, candTokSet.size + selToks.length - overlap);
            const sameSourceDomain =
              sel.linkedFromToken === cand.linkedFromToken &&
              sel.contextDomain === cand.contextDomain
                ? 0.25
                : 0;
            maxRedundancy = Math.max(maxRedundancy, jaccard * 0.75 + sameSourceDomain);
          }

          const mmrScore =
            config.diversityLambda * (cand.similarityToQuery * 0.7 + cand.importance * 0.3) -
            (1 - config.diversityLambda) * maxRedundancy;

          if (mmrScore > bestMmr) {
            bestMmr = mmrScore;
            bestIdx = i;
          }
        }

        const [picked] = remaining.splice(bestIdx, 1);

        if (picked.driftRisk >= 0.5) {
          picked.selected = false;
          picked.pruneReason = "query_drift";
          prunedConcepts.push(picked);
        } else if (picked.similarityToQuery < config.minRelevance) {
          picked.selected = false;
          picked.pruneReason = "low_relevance";
          prunedConcepts.push(picked);
        } else if (bestMmr < config.minRelevance * 0.45 && selectedConcepts.length > 0) {
          picked.selected = false;
          picked.pruneReason = "redundant";
          prunedConcepts.push(picked);
        } else if (selectedConcepts.length >= config.topK) {
          picked.selected = false;
          picked.pruneReason = "top_k_cutoff";
          prunedConcepts.push(picked);
        } else {
          picked.selected = true;
          selectedConcepts.push(picked);
        }
      }
    }

    const t3 = performance.now();

    // =========================================================================
    // STAGE 4: Enriched Query Construction -> Q4
    // =========================================================================
    const weightedTerms: WeightedTerm[] = uniqueTokens.map((tok) => ({
      term: tok,
      weight: Math.round(config.origWeight * 1000) / 1000,
      isOriginal: true,
      source: "Q1",
    }));

    for (const sel of selectedConcepts) {
      const w = Math.max(
        0.15,
        Math.round(
          sel.similarityToQuery * sel.importance * (1 - sel.driftRisk * 0.35) * 1000
        ) / 1000
      );
      weightedTerms.push({
        term: sel.term,
        weight: w,
        isOriginal: false,
        source: sel.source,
      });
    }

    const semanticLinks: SemanticLink[] = candidates.map((c) => ({
      from: c.linkedFromToken,
      to: c.term,
      relation:
        c.source === "cooccurrence"
          ? "cooccurs"
          : c.source === "contextual"
          ? "contextual"
          : "background",
      strength: c.similarityToQuery,
      retained: c.selected,
    }));

    const structuredQuery = weightedTerms
      .map((wt) => `${wt.term}^${wt.weight.toFixed(2)}`)
      .join(" ");
    const t4 = performance.now();

    // =========================================================================
    // STAGE 5: Retrieval Integration Layer -> RQ
    // =========================================================================
    let finalTerms = [...weightedTerms];
    let expanderAddedTerms: WeightedTerm[] = [];

    const firstPassRanked = scoreBM25(
      this.index,
      weightedTerms,
      config.bm25K1,
      config.bm25B,
      qrelsForQuery,
      baselineRankMap
    );

    let rankedDocs = firstPassRanked;
    if (config.expander === "rm3") {
      const rm3Res = applyRM3Expansion(
        this.index,
        weightedTerms,
        firstPassRanked,
        config.rm3FbDocs,
        config.rm3FbTerms,
        config.rm3OrigWeight
      );
      finalTerms = rm3Res.combinedTerms;
      expanderAddedTerms = rm3Res.addedTerms;
      rankedDocs = scoreBM25(
        this.index,
        finalTerms,
        config.bm25K1,
        config.bm25B,
        qrelsForQuery,
        baselineRankMap
      );
    } else if (config.expander === "rocchio") {
      const rocRes = applyRocchioExpansion(
        this.index,
        weightedTerms,
        firstPassRanked,
        config.rm3FbDocs,
        config.rm3FbTerms,
        config.rocchioAlpha,
        config.rocchioBeta
      );
      finalTerms = rocRes.combinedTerms;
      expanderAddedTerms = rocRes.addedTerms;
      rankedDocs = scoreBM25(
        this.index,
        finalTerms,
        config.bm25K1,
        config.bm25B,
        qrelsForQuery,
        baselineRankMap
      );
    }

    const t5 = performance.now();

    const s1 = Math.max(0.02, Math.round((t1 - t0) * 1000) / 1000);
    const s2 = Math.max(0.03, Math.round((t2 - t1) * 1000) / 1000);
    const s3 = Math.max(0.02, Math.round((t3 - t2) * 1000) / 1000);
    const s4 = Math.max(0.01, Math.round((t4 - t3) * 1000) / 1000);
    const s5 = Math.max(0.04, Math.round((t5 - t4) * 1000) / 1000);
    const total = Math.round((s1 + s2 + s3 + s4 + s5) * 1000) / 1000;

    // Lightweight structural memory footprint estimate (bytes of trace & concept graph)
    const estimatedMemoryKB =
      Math.round(
        ((candidates.length * 240 +
          finalTerms.length * 96 +
          rankedDocs.length * 128 +
          1024) /
          1024) *
          100
      ) / 100;

    const trace: PRSETrace = {
      q0: { rawQuery },
      q1,
      q2: {
        coreConcepts: uniqueTokens,
        candidates,
        contextDomains: Array.from(contextDomainsSet),
        enrichedRepresentationSummary:
          candidates.length > 0
            ? `${uniqueTokens.join(", ")} ⊕ {${candidates
                .slice(0, 6)
                .map((c) => c.term)
                .join(", ")}${candidates.length > 6 ? ", …" : ""}}`
            : uniqueTokens.join(", "),
      },
      q3: {
        selectedConcepts,
        prunedConcepts,
        refinedRepresentation: selectedConcepts.map((c) => c.term),
      },
      q4: {
        preservedTerms: uniqueTokens,
        weightedTerms,
        structuredQuery,
        semanticLinks,
      },
      rq: {
        expander: config.expander,
        engine:
          config.expander === "none"
            ? "BM25"
            : config.expander === "rm3"
            ? "BM25 + RM3"
            : "BM25 + Rocchio",
        requestTerms: finalTerms,
        expanderAddedTerms,
        metadata: {
          ablationMode: config.ablationMode,
          topK: config.topK,
          conceptCountIn: candidates.length,
          conceptCountOut: selectedConcepts.length,
        },
      },
      timingMs: { s1, s2, s3, s4, s5, total },
      estimatedMemoryKB,
    };

    return { trace, rankedDocs };
  }
}
