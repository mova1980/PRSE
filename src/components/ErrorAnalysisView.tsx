import React, { useMemo, useState } from "react";
import { ArrowRight, AlertTriangle, CheckCircle2 } from "lucide-react";
import {
  BenchmarkDataset,
  Language,
  PRSEConfig,
  QueryCategory,
} from "../types/prse";
import { getT } from "../i18n/translations";
import { computeQueryMetrics, InvertedIndex, scoreBM25, tokenizeWithStopInfo } from "../engine/irEngine";
import { PRSELayer } from "../engine/prseLayer";

interface ErrorAnalysisViewProps {
  lang: Language;
  dataset: BenchmarkDataset;
  index: InvertedIndex;
  config: PRSEConfig;
  onInspectQuery: (qid: string, text: string) => void;
}

export const ErrorAnalysisView: React.FC<ErrorAnalysisViewProps> = ({
  lang,
  dataset,
  index,
  config,
  onInspectQuery,
}) => {
  const t = getT(lang);
  const [filter, setFilter] = useState<"all" | QueryCategory>("all");

  const diagnostics = useMemo(() => {
    const prse = new PRSELayer(index);
    return dataset.queries.map((topic) => {
      const qrels = dataset.qrels[topic.qid];
      const baseTokens = Array.from(new Set(tokenizeWithStopInfo(topic.text).tokens)).map(
        (term) => ({ term, weight: 1.0, isOriginal: true, source: "Q0" })
      );
      const bm25Docs = scoreBM25(index, baseTokens, config.bm25K1, config.bm25B, qrels);
      const bm25Metrics = computeQueryMetrics(bm25Docs, qrels);

      const fullRes = prse.run(
        topic.text,
        { ...config, ablationMode: "full", expander: "none" },
        qrels
      );
      const fullMetrics = computeQueryMetrics(fullRes.rankedDocs, qrels);

      const compOnlyRes = prse.run(
        topic.text,
        { ...config, ablationMode: "completion_only", expander: "none" },
        qrels
      );
      const compMetrics = computeQueryMetrics(compOnlyRes.rankedDocs, qrels);

      return {
        topic,
        bm25Metrics,
        fullMetrics,
        compMetrics,
        deltaNdcg: fullMetrics.ndcg10 - bm25Metrics.ndcg10,
        deltaP10: fullMetrics.p10 - bm25Metrics.p10,
        trace: fullRes.trace,
      };
    });
  }, [dataset, index, config]);

  const filtered = useMemo(
    () =>
      filter === "all"
        ? diagnostics
        : diagnostics.filter((d) => d.topic.category === filter),
    [diagnostics, filter]
  );

  const categoryLabel = (cat: QueryCategory) => {
    if (cat === "short") return t.errorAnalysis.filterShort;
    if (cat === "ambiguous") return t.errorAnalysis.filterAmbiguous;
    if (cat === "polysemous") return t.errorAnalysis.filterPolysemous;
    return t.errorAnalysis.filterStandard;
  };

  return (
    <div className="space-y-6">
      {/* Header + Segmented Category Filter */}
      <section className="glass-panel rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {t.errorAnalysis.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.errorAnalysis.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
          {(
            [
              ["all", t.errorAnalysis.filterAll],
              ["short", t.errorAnalysis.filterShort],
              ["ambiguous", t.errorAnalysis.filterAmbiguous],
              ["polysemous", t.errorAnalysis.filterPolysemous],
              ["standard", t.errorAnalysis.filterStandard],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                filter === key
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Diagnostic Cards */}
      <div className="grid md:grid-cols-2 gap-4">
        {filtered.map((item) => {
          const improved = item.deltaNdcg > 0.001;
          const degraded = item.deltaNdcg < -0.001;
          return (
            <article
              key={item.topic.qid}
              className="glass-panel rounded-xl p-4 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {item.topic.qid}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{categoryLabel(item.topic.category)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-medium">
                    {improved ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        +{item.deltaNdcg.toFixed(3)} nDCG@10
                      </span>
                    ) : degraded ? (
                      <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {item.deltaNdcg.toFixed(3)} nDCG@10
                      </span>
                    ) : (
                      <span className="font-mono text-slate-500">
                        Δ 0.000 nDCG@10
                      </span>
                    )}
                  </div>
                </div>

                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  &ldquo;{item.topic.text}&rdquo;
                </h3>

                {(item.topic.notesFa || item.topic.notesEn) && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {lang === "fa" ? item.topic.notesFa : item.topic.notesEn}
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">BM25</div>
                    <div className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                      {item.bm25Metrics.ndcg10.toFixed(3)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {lang === "fa" ? "بدون فیلتر (Q2)" : "No Selection"}
                    </div>
                    <div className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                      {item.compMetrics.ndcg10.toFixed(3)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">PRSE+BM25</div>
                    <div className="font-mono tabular-nums font-semibold text-blue-700 dark:text-blue-400">
                      {item.fullMetrics.ndcg10.toFixed(3)}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-400 pt-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {t.errorAnalysis.prunedCount}:{" "}
                  </span>
                  <span className="font-mono">
                    {item.trace.q3.prunedConcepts.length > 0
                      ? item.trace.q3.prunedConcepts
                          .slice(0, 4)
                          .map((p) => p.term)
                          .join(", ")
                      : "—"}
                  </span>
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onInspectQuery(item.topic.qid, item.topic.text)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {t.errorAnalysis.inspectInLab}
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
