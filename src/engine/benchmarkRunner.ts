import {
  BaselineMethodId,
  BenchmarkDataset,
  EvalMetrics,
  LLMBaselineOutput,
  MethodEvalResult,
  PerQueryMetric,
  PRSEConfig,
  StatisticalComparison,
  WeightedTerm,
} from "../types/prse";
import {
  applyRM3Expansion,
  applyRocchioExpansion,
  averageMetrics,
  computeQueryMetrics,
  computeStatisticalComparison,
  InvertedIndex,
  scoreBM25,
  tokenizeWithStopInfo,
} from "./irEngine";
import { PRSELayer } from "./prseLayer";

export interface AblationResult {
  mode: "completion_only" | "selection_only" | "full";
  labelEn: string;
  labelFa: string;
  aggregate: EvalMetrics;
  avgLatencyMs: number;
  avgSelectedConcepts: number;
  avgPrunedConcepts: number;
}

export interface FullBenchmarkOutput {
  methods: MethodEvalResult[];
  ablation: AblationResult[];
  statistics: StatisticalComparison[];
  llmOutputsByMethod: Partial<Record<"Query2Doc" | "HyDE" | "ThinkQE", LLMBaselineOutput[]>>;
}

function buildBaselineTerms(query: string): WeightedTerm[] {
  const { tokens } = tokenizeWithStopInfo(query);
  const unique = Array.from(new Set(tokens));
  return unique.map((term) => ({ term, weight: 1.0, isOriginal: true, source: "Q0" }));
}

export function runClassicalAndPRSEBenchmark(
  dataset: BenchmarkDataset,
  index: InvertedIndex,
  config: PRSEConfig,
  cachedLLM?: Partial<Record<"Query2Doc" | "HyDE" | "ThinkQE", LLMBaselineOutput[]>>
): FullBenchmarkOutput {
  const prse = new PRSELayer(index);

  const bm25PerQ: PerQueryMetric[] = [];
  const rm3PerQ: PerQueryMetric[] = [];
  const rocchioPerQ: PerQueryMetric[] = [];
  const prseBm25PerQ: PerQueryMetric[] = [];
  const prseRm3PerQ: PerQueryMetric[] = [];

  const ablCompPerQ: PerQueryMetric[] = [];
  const ablSelPerQ: PerQueryMetric[] = [];
  const ablFullPerQ: PerQueryMetric[] = [];

  let bm25Mem = 0;
  let rm3Mem = 0;
  let rocMem = 0;
  let prseBm25Mem = 0;
  let prseRm3Mem = 0;

  let ablCompSelected = 0;
  let ablCompPruned = 0;
  let ablSelSelected = 0;
  let ablSelPruned = 0;
  let ablFullSelected = 0;
  let ablFullPruned = 0;

  for (const topic of dataset.queries) {
    const qrels = dataset.qrels[topic.qid];
    const baseTerms = buildBaselineTerms(topic.text);

    // 1. BM25
    const t0 = performance.now();
    const bm25Ranked = scoreBM25(index, baseTerms, config.bm25K1, config.bm25B, qrels);
    const t1 = performance.now();
    bm25PerQ.push({
      qid: topic.qid,
      query: topic.text,
      category: topic.category,
      latencyMs: Math.max(0.05, t1 - t0),
      ...computeQueryMetrics(bm25Ranked, qrels),
    });
    bm25Mem += baseTerms.length * 0.08 + 0.5;

    // 2. BM25 + RM3
    const t2 = performance.now();
    const rm3Exp = applyRM3Expansion(
      index,
      baseTerms,
      bm25Ranked,
      config.rm3FbDocs,
      config.rm3FbTerms,
      config.rm3OrigWeight
    );
    const rm3Ranked = scoreBM25(index, rm3Exp.combinedTerms, config.bm25K1, config.bm25B, qrels);
    const t3 = performance.now();
    rm3PerQ.push({
      qid: topic.qid,
      query: topic.text,
      category: topic.category,
      latencyMs: Math.max(0.08, t3 - t2),
      ...computeQueryMetrics(rm3Ranked, qrels),
    });
    rm3Mem += rm3Exp.combinedTerms.length * 0.1 + 1.2;

    // 3. BM25 + Rocchio
    const t4 = performance.now();
    const rocExp = applyRocchioExpansion(
      index,
      baseTerms,
      bm25Ranked,
      config.rm3FbDocs,
      config.rm3FbTerms,
      config.rocchioAlpha,
      config.rocchioBeta
    );
    const rocRanked = scoreBM25(index, rocExp.combinedTerms, config.bm25K1, config.bm25B, qrels);
    const t5 = performance.now();
    rocchioPerQ.push({
      qid: topic.qid,
      query: topic.text,
      category: topic.category,
      latencyMs: Math.max(0.08, t5 - t4),
      ...computeQueryMetrics(rocRanked, qrels),
    });
    rocMem += rocExp.combinedTerms.length * 0.1 + 1.1;

    // 4. PRSE + BM25 (full PRSE, expander: none)
    const prseBm25Res = prse.run(
      topic.text,
      { ...config, ablationMode: "full", expander: "none" },
      qrels
    );
    prseBm25PerQ.push({
      qid: topic.qid,
      query: topic.text,
      category: topic.category,
      latencyMs: prseBm25Res.trace.timingMs.total,
      ...computeQueryMetrics(prseBm25Res.rankedDocs, qrels),
    });
    prseBm25Mem += prseBm25Res.trace.estimatedMemoryKB;

    // 5. PRSE + RM3 (full PRSE, expander: rm3)
    const prseRm3Res = prse.run(
      topic.text,
      { ...config, ablationMode: "full", expander: "rm3" },
      qrels
    );
    prseRm3PerQ.push({
      qid: topic.qid,
      query: topic.text,
      category: topic.category,
      latencyMs: prseRm3Res.trace.timingMs.total,
      ...computeQueryMetrics(prseRm3Res.rankedDocs, qrels),
    });
    prseRm3Mem += prseRm3Res.trace.estimatedMemoryKB;

    // Ablation runs (with BM25 backbone to isolate PRSE components cleanly)
    const compOnly = prse.run(
      topic.text,
      { ...config, ablationMode: "completion_only", expander: "none" },
      qrels
    );
    ablCompPerQ.push({
      qid: topic.qid,
      query: topic.text,
      category: topic.category,
      latencyMs: compOnly.trace.timingMs.total,
      ...computeQueryMetrics(compOnly.rankedDocs, qrels),
    });
    ablCompSelected += compOnly.trace.q3.selectedConcepts.length;
    ablCompPruned += compOnly.trace.q3.prunedConcepts.length;

    const selOnly = prse.run(
      topic.text,
      { ...config, ablationMode: "selection_only", expander: "none" },
      qrels
    );
    ablSelPerQ.push({
      qid: topic.qid,
      query: topic.text,
      category: topic.category,
      latencyMs: selOnly.trace.timingMs.total,
      ...computeQueryMetrics(selOnly.rankedDocs, qrels),
    });
    ablSelSelected += selOnly.trace.q3.selectedConcepts.length;
    ablSelPruned += selOnly.trace.q3.prunedConcepts.length;

    ablFullPerQ.push(prseBm25PerQ[prseBm25PerQ.length - 1]);
    ablFullSelected += prseBm25Res.trace.q3.selectedConcepts.length;
    ablFullPruned += prseBm25Res.trace.q3.prunedConcepts.length;
  }

  const nQ = Math.max(1, dataset.queries.length);
  const summarize = (
    method: BaselineMethodId,
    category: "classical" | "llm" | "proposed",
    citation: string,
    perQuery: PerQueryMetric[],
    totalMemKB: number,
    isAvailable = true,
    isLLM = false,
    avgTokens?: number
  ): MethodEvalResult => {
    const totalTimeMs = perQuery.reduce((a, q) => a + q.latencyMs, 0);
    return {
      method,
      category,
      citation,
      isAvailable,
      isLLM,
      aggregate: averageMetrics(perQuery),
      perQuery,
      avgLatencyMs: Math.round((totalTimeMs / Math.max(1, perQuery.length)) * 1000) / 1000,
      totalTimeMs: Math.round(totalTimeMs * 100) / 100,
      memoryKB: Math.round((totalMemKB / Math.max(1, perQuery.length)) * 100) / 100,
      avgTokens,
    };
  };

  const methods: MethodEvalResult[] = [
    summarize("BM25", "classical", "Robertson et al. (TREC-3, 1995)", bm25PerQ, bm25Mem),
    summarize("BM25+RM3", "classical", "Lavrenko & Croft (SIGIR, 2001)", rm3PerQ, rm3Mem),
    summarize("BM25+Rocchio", "classical", "Rocchio Vector Feedback", rocchioPerQ, rocMem),
  ];

  const llmNames: Array<{ id: "Query2Doc" | "HyDE" | "ThinkQE"; citation: string }> = [
    { id: "Query2Doc", citation: "Wang et al. (EMNLP, 2023)" },
    { id: "HyDE", citation: "Gao et al. (ACL Findings, 2023)" },
    { id: "ThinkQE", citation: "Yao et al. (EMNLP Findings, 2025)" },
  ];

  for (const llmMeta of llmNames) {
    const outputs = cachedLLM?.[llmMeta.id];
    if (outputs && outputs.length > 0) {
      const outputMap = new Map(outputs.map((o) => [o.qid, o]));
      const perQ: PerQueryMetric[] = [];
      let totalTokens = 0;

      for (const topic of dataset.queries) {
        const llmOut = outputMap.get(topic.qid);
        const qrels = dataset.qrels[topic.qid];
        const baseTerms = buildBaselineTerms(topic.text);

        if (llmOut) {
          totalTokens += llmOut.tokenCount;
          const expTokens = tokenizeWithStopInfo(
            `${llmOut.expansionTerms.join(" ")} ${llmOut.generatedText.slice(0, 180)}`
          ).tokens;
          const uniqueExp = Array.from(new Set(expTokens)).slice(0, 14);
          const combined: WeightedTerm[] = [
            ...baseTerms.map((t) => ({ ...t, weight: 1.0 })),
            ...uniqueExp
              .filter((t) => !baseTerms.some((b) => b.term === t))
              .map((t) => ({ term: t, weight: 0.42, isOriginal: false, source: llmMeta.id })),
          ];
          const tStart = performance.now();
          const ranked = scoreBM25(index, combined, config.bm25K1, config.bm25B, qrels);
          const bm25Time = performance.now() - tStart;

          perQ.push({
            qid: topic.qid,
            query: topic.text,
            category: topic.category,
            latencyMs: Math.round((llmOut.latencyMs + bm25Time) * 100) / 100,
            ...computeQueryMetrics(ranked, qrels),
          });
        }
      }

      methods.push(
        summarize(
          llmMeta.id,
          "llm",
          llmMeta.citation,
          perQ,
          perQ.length * 4200, // remote LLM context & tokenization overhead estimate in KB
          true,
          true,
          Math.round(totalTokens / Math.max(1, perQ.length))
        )
      );
    } else {
      methods.push({
        method: llmMeta.id,
        category: "llm",
        citation: llmMeta.citation,
        isAvailable: false,
        isLLM: true,
        aggregate: { p10: 0, r100: 0, map: 0, ndcg10: 0, mrr: 0, err: 0, success10: 0 },
        perQuery: [],
        avgLatencyMs: 0,
        totalTimeMs: 0,
        memoryKB: 0,
      });
    }
  }

  methods.push(
    summarize("PRSE+BM25", "proposed", "This Work (2026)", prseBm25PerQ, prseBm25Mem),
    summarize("PRSE+RM3", "proposed", "This Work (2026)", prseRm3PerQ, prseRm3Mem)
  );

  const ablation: AblationResult[] = [
    {
      mode: "completion_only",
      labelEn: "Semantic Completion Only (No Filtering)",
      labelFa: "فقط تکمیل معنایی (بدون انتخاب و فیلتر نویز)",
      aggregate: averageMetrics(ablCompPerQ),
      avgLatencyMs:
        Math.round(
          (ablCompPerQ.reduce((a, q) => a + q.latencyMs, 0) / nQ) * 1000
        ) / 1000,
      avgSelectedConcepts: Math.round((ablCompSelected / nQ) * 10) / 10,
      avgPrunedConcepts: Math.round((ablCompPruned / nQ) * 10) / 10,
    },
    {
      mode: "selection_only",
      labelEn: "Semantic Selection Only (Local Co-occurrence)",
      labelFa: "فقط انتخاب معنایی (بدون تکمیل مفهومی)",
      aggregate: averageMetrics(ablSelPerQ),
      avgLatencyMs:
        Math.round(
          (ablSelPerQ.reduce((a, q) => a + q.latencyMs, 0) / nQ) * 1000
        ) / 1000,
      avgSelectedConcepts: Math.round((ablSelSelected / nQ) * 10) / 10,
      avgPrunedConcepts: Math.round((ablSelPruned / nQ) * 10) / 10,
    },
    {
      mode: "full",
      labelEn: "Full PRSE (Completion + Selection)",
      labelFa: "چارچوب کامل PRSE (تکمیل + انتخاب معنایی)",
      aggregate: averageMetrics(ablFullPerQ),
      avgLatencyMs:
        Math.round(
          (ablFullPerQ.reduce((a, q) => a + q.latencyMs, 0) / nQ) * 1000
        ) / 1000,
      avgSelectedConcepts: Math.round((ablFullSelected / nQ) * 10) / 10,
      avgPrunedConcepts: Math.round((ablFullPruned / nQ) * 10) / 10,
    },
  ];

  // Statistical significance comparisons on primary metrics (nDCG@10, MAP, MRR, Recall@100)
  const metricsToTest: Array<keyof EvalMetrics> = ["ndcg10", "map", "mrr", "r100"];
  const pairs: Array<[BaselineMethodId, BaselineMethodId]> = [
    ["BM25", "PRSE+BM25"],
    ["BM25+RM3", "PRSE+RM3"],
    ["BM25+Rocchio", "PRSE+RM3"],
  ];

  for (const llmMeta of llmNames) {
    const llmMethod = methods.find((m) => m.method === llmMeta.id);
    if (llmMethod?.isAvailable && llmMethod.perQuery.length === dataset.queries.length) {
      pairs.push([llmMeta.id, "PRSE+RM3"]);
    }
  }

  const methodMap = new Map(methods.map((m) => [m.method, m]));
  const statistics: StatisticalComparison[] = [];

  for (const [baseId, propId] of pairs) {
    const baseRes = methodMap.get(baseId);
    const propRes = methodMap.get(propId);
    if (!baseRes || !propRes) continue;
    for (const metric of metricsToTest) {
      statistics.push(
        computeStatisticalComparison(
          baseId,
          propId,
          metric,
          baseRes.perQuery.map((q) => q[metric]),
          propRes.perQuery.map((q) => q[metric])
        )
      );
    }
  }

  return {
    methods,
    ablation,
    statistics,
    llmOutputsByMethod: cachedLLM ?? {},
  };
}
