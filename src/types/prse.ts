export type Language = "fa" | "en";
export type Theme = "light" | "dark";
export type ActiveTab = "lab" | "benchmark" | "error" | "export" | "guide";

export type QueryCategory = "standard" | "short" | "ambiguous" | "polysemous";
export type AblationMode = "full" | "completion_only" | "selection_only";
export type ExpanderType = "none" | "rm3" | "rocchio";

export type BaselineMethodId =
  | "BM25"
  | "BM25+RM3"
  | "BM25+Rocchio"
  | "Query2Doc"
  | "HyDE"
  | "ThinkQE"
  | "PRSE+BM25"
  | "PRSE+RM3";

export interface DocumentItem {
  id: string;
  title: string;
  text: string;
  domain: string;
}

export interface QueryTopic {
  qid: string;
  text: string;
  category: QueryCategory;
  notesFa?: string;
  notesEn?: string;
}

export type QrelsMap = Record<string, Record<string, number>>;

export interface BenchmarkDataset {
  id: string;
  nameEn: string;
  nameFa: string;
  descriptionEn: string;
  descriptionFa: string;
  sourceLabel: string;
  documents: DocumentItem[];
  queries: QueryTopic[];
  qrels: QrelsMap;
}

export interface PRSEConfig {
  topK: number;
  minRelevance: number;
  diversityLambda: number;
  origWeight: number;
  ablationMode: AblationMode;
  expander: ExpanderType;
  bm25K1: number;
  bm25B: number;
  rm3FbDocs: number;
  rm3FbTerms: number;
  rm3OrigWeight: number;
  rocchioAlpha: number;
  rocchioBeta: number;
}

export interface ConceptCandidate {
  id: string;
  term: string;
  source: "cooccurrence" | "contextual" | "background";
  contextDomain: string;
  rawScore: number;
  importance: number;
  similarityToQuery: number;
  driftRisk: number;
  selected: boolean;
  pruneReason?: "low_relevance" | "redundant" | "query_drift" | "top_k_cutoff";
  linkedFromToken: string;
}

export interface SemanticLink {
  from: string;
  to: string;
  relation: "core" | "contextual" | "cooccurs" | "background";
  strength: number;
  retained: boolean;
}

export interface WeightedTerm {
  term: string;
  weight: number;
  isOriginal: boolean;
  source?: string;
}

export interface PRSETrace {
  q0: {
    rawQuery: string;
  };
  q1: {
    normalized: string;
    tokens: string[];
    stopwordsRemoved: string[];
    keywords: Array<{ term: string; idf: number }>;
    initialRepresentation: string;
  };
  q2: {
    coreConcepts: string[];
    candidates: ConceptCandidate[];
    contextDomains: string[];
    enrichedRepresentationSummary: string;
  };
  q3: {
    selectedConcepts: ConceptCandidate[];
    prunedConcepts: ConceptCandidate[];
    refinedRepresentation: string[];
  };
  q4: {
    preservedTerms: string[];
    weightedTerms: WeightedTerm[];
    structuredQuery: string;
    semanticLinks: SemanticLink[];
  };
  rq: {
    expander: ExpanderType;
    engine: string;
    requestTerms: WeightedTerm[];
    expanderAddedTerms: WeightedTerm[];
    metadata: {
      ablationMode: AblationMode;
      topK: number;
      conceptCountIn: number;
      conceptCountOut: number;
    };
  };
  timingMs: {
    s1: number;
    s2: number;
    s3: number;
    s4: number;
    s5: number;
    total: number;
  };
  estimatedMemoryKB: number;
}

export interface RankedDoc {
  docId: string;
  title: string;
  text: string;
  domain: string;
  score: number;
  rank: number;
  relevanceGrade: number; // 0, 1, or 2 from qrels
  matchedTerms: string[];
  baselineRank?: number;
  rankDelta?: number; // positive = improved
}

export interface EvalMetrics {
  p10: number;
  r100: number;
  map: number;
  ndcg10: number;
  mrr: number;
  err: number;
  success10: number;
}

export interface PerQueryMetric extends EvalMetrics {
  qid: string;
  query: string;
  category: QueryCategory;
  latencyMs: number;
}

export interface MethodEvalResult {
  method: BaselineMethodId;
  category: "classical" | "llm" | "proposed";
  citation: string;
  isAvailable: boolean;
  isLLM: boolean;
  aggregate: EvalMetrics;
  perQuery: PerQueryMetric[];
  avgLatencyMs: number;
  totalTimeMs: number;
  memoryKB: number;
  avgTokens?: number;
}

export interface StatisticalComparison {
  baselineMethod: BaselineMethodId;
  proposedMethod: BaselineMethodId;
  metric: keyof EvalMetrics;
  baselineMean: number;
  proposedMean: number;
  deltaPct: number;
  tStat: number;
  pValueT: number;
  wilcoxonW: number;
  pValueWilcoxon: number;
  cohensD: number;
  ci95Low: number;
  ci95High: number;
  significant: boolean; // p < 0.05
}

export interface LLMBaselineOutput {
  qid: string;
  query: string;
  method: "Query2Doc" | "HyDE" | "ThinkQE";
  generatedText: string;
  reasoningSteps: string[];
  expansionTerms: string[];
  latencyMs: number;
  tokenCount: number;
}
