import React, { useState } from "react";
import {
  Play,
  Cpu,
  ChevronDown,
  ChevronUp,
  ArrowUp,
  ArrowDown,
  AlertCircle,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import {
  Language,
  LLMBaselineOutput,
  PRSETrace,
  QueryTopic,
  RankedDoc,
} from "../types/prse";
import { getT } from "../i18n/translations";
import { ConceptGraphSVG } from "./ConceptGraphSVG";

interface PipelineLabViewProps {
  lang: Language;
  queryText: string;
  activeTopic?: QueryTopic;
  onQueryChange: (val: string) => void;
  onRunPipeline: () => void;
  trace: PRSETrace | null;
  prseDocs: RankedDoc[];
  baselineDocs: RankedDoc[];
  llmComparison: {
    loading: boolean;
    error: string | null;
    results: Array<{
      method: "Query2Doc" | "HyDE" | "ThinkQE";
      output: LLMBaselineOutput;
      topDocs: RankedDoc[];
    }>;
  };
  onRunLLMComparison: () => void;
}

export const PipelineLabView: React.FC<PipelineLabViewProps> = ({
  lang,
  queryText,
  activeTopic,
  onQueryChange,
  onRunPipeline,
  trace,
  prseDocs,
  baselineDocs,
  llmComparison,
  onRunLLMComparison,
}) => {
  const t = getT(lang);
  const [expandedStage, setExpandedStage] = useState<number>(2);

  const toggleStage = (idx: number) => {
    setExpandedStage((prev) => (prev === idx ? 0 : idx));
  };

  const renderRelevanceLabel = (grade: number) => {
    if (grade >= 2) {
      return (
        <span className="text-emerald-700 dark:text-emerald-400 font-medium text-xs">
          ● {t.lab.highlyRelevant} (2)
        </span>
      );
    }
    if (grade === 1) {
      return (
        <span className="text-blue-700 dark:text-blue-400 font-medium text-xs">
          ● {t.lab.relevant} (1)
        </span>
      );
    }
    return (
      <span className="text-slate-400 dark:text-slate-500 text-xs">
        ○ {t.lab.nonRelevant} (0)
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Query Input Bar */}
      <section className="glass-panel rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <label
            htmlFor="prse-query-input"
            className="text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            {t.lab.queryLabel}
          </label>
          {activeTopic && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono">{activeTopic.qid}</span>
              <span aria-hidden="true">·</span>
              <span>{activeTopic.category}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id="prse-query-input"
            type="text"
            value={queryText}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onRunPipeline();
            }}
            placeholder={t.lab.queryPlaceholder}
            className="flex-1 px-3.5 py-2.5 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="button"
            onClick={onRunPipeline}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {t.lab.runBtn}
          </button>
          <button
            type="button"
            onClick={onRunLLMComparison}
            disabled={llmComparison.loading || !queryText.trim()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Cpu className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            {llmComparison.loading ? t.lab.runningLlm : t.lab.compareLlmBtn}
          </button>
        </div>

        {activeTopic && (activeTopic.notesFa || activeTopic.notesEn) && (
          <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400">
            {lang === "fa" ? activeTopic.notesFa : activeTopic.notesEn}
          </p>
        )}

        {llmComparison.error && (
          <div className="mt-3 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-md p-3">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{llmComparison.error}</span>
          </div>
        )}
      </section>

      {!trace ? (
        <div className="glass-panel rounded-xl p-12 text-center text-sm text-slate-500">
          {t.lab.noQueryYet}
        </div>
      ) : (
        <>
          {/* Summary Metric Strip (Tabular Numerals, No Nested Card Boxes) */}
          <section className="glass-panel rounded-xl grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-slate-200 dark:divide-slate-800">
            <div className="p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {t.lab.labels.latency}
              </div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                {trace.timingMs.total.toFixed(2)}{" "}
                <span className="text-xs font-normal text-slate-400">ms</span>
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {t.lab.labels.memory}
              </div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                {trace.estimatedMemoryKB.toFixed(2)}{" "}
                <span className="text-xs font-normal text-slate-400">KB</span>
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Q2 → Q3 {lang === "fa" ? "انتخاب / حذف" : "Retained / Pruned"}
              </div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                <span className="text-emerald-600 dark:text-emerald-400">
                  {trace.q3.selectedConcepts.length}
                </span>
                {" / "}
                <span className="text-amber-600 dark:text-amber-400">
                  {trace.q3.prunedConcepts.length}
                </span>
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {lang === "fa" ? "موتور مرحله ۵" : "Stage 5 Engine"}
              </div>
              <div className="mt-1 text-lg font-semibold font-mono text-slate-900 dark:text-white truncate">
                {trace.rq.engine}
              </div>
            </div>
          </section>

          {/* 5-Stage PRSELayer Stepper (Q0 -> RQ) */}
          <section className="glass-panel rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
            <div className="px-4 py-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.lab.stagesTitle}
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                Q0 → Q1 → Q2 → Q3 → Q4 → RQ
              </span>
            </div>

            {/* Stage 1: Query Analysis */}
            <div>
              <button
                type="button"
                onClick={() => toggleStage(1)}
                className="w-full px-4 py-3 flex items-center justify-between gap-4 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                    Q1
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {t.lab.stages.s1}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {t.lab.stages.s1Out} · {trace.q1.tokens.length}{" "}
                      {lang === "fa" ? "توکن" : "tokens"} ·{" "}
                      {trace.q1.stopwordsRemoved.length}{" "}
                      {lang === "fa" ? "کلمه توقف" : "stopwords"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {trace.timingMs.s1.toFixed(2)} ms
                  </span>
                  {expandedStage === 1 ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </div>
              </button>
              {expandedStage === 1 && (
                <div className="px-4 pb-4 pt-1 space-y-3 bg-slate-50/70 dark:bg-slate-950/40 text-xs">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">
                      {t.lab.labels.normalized}:{" "}
                    </span>
                    <code className="font-mono text-slate-900 dark:text-slate-100">
                      {trace.q1.normalized || "—"}
                    </code>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-slate-500 dark:text-slate-400 mb-1">
                        {t.lab.labels.keywords}
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-slate-800 dark:text-slate-200">
                        {trace.q1.keywords.map((kw) => (
                          <span key={kw.term}>
                            {kw.term}{" "}
                            <span className="text-slate-400">({kw.idf.toFixed(2)})</span>
                          </span>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400 mb-1">
                        {t.lab.labels.stopwords}
                      </div>
                      <div className="font-mono text-slate-600 dark:text-slate-400">
                        {trace.q1.stopwordsRemoved.length > 0
                          ? trace.q1.stopwordsRemoved.join(", ")
                          : "—"}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Stage 2: Semantic Completion */}
            <div>
              <button
                type="button"
                onClick={() => toggleStage(2)}
                className="w-full px-4 py-3 flex items-center justify-between gap-4 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                    Q2
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {t.lab.stages.s2}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {t.lab.stages.s2Out} · {trace.q2.candidates.length}{" "}
                      {lang === "fa" ? "مفهوم کاندید" : "candidates"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {trace.timingMs.s2.toFixed(2)} ms
                  </span>
                  {expandedStage === 2 ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </div>
              </button>
              {expandedStage === 2 && (
                <div className="px-4 pb-4 pt-2 space-y-3 bg-slate-50/70 dark:bg-slate-950/40 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {t.lab.labels.contextDomains}:
                    </span>
                    <span>
                      {trace.q2.contextDomains.length > 0
                        ? trace.q2.contextDomains.join(" · ")
                        : "Corpus PMI"}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-start border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                          <th className="py-1.5 px-2 font-medium text-start">Concept</th>
                          <th className="py-1.5 px-2 font-medium text-start">Source</th>
                          <th className="py-1.5 px-2 font-medium text-start">Domain</th>
                          <th className="py-1.5 px-2 font-medium text-end">Raw Score</th>
                          <th className="py-1.5 px-2 font-medium text-end">Importance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70 font-mono tabular-nums">
                        {trace.q2.candidates.map((c) => (
                          <tr key={c.id}>
                            <td className="py-1.5 px-2 font-sans font-medium text-slate-900 dark:text-slate-100">
                              {c.term}
                            </td>
                            <td className="py-1.5 px-2 text-slate-600 dark:text-slate-400">
                              {c.source}
                            </td>
                            <td className="py-1.5 px-2 font-sans text-slate-600 dark:text-slate-400">
                              {c.contextDomain}
                            </td>
                            <td className="py-1.5 px-2 text-end text-slate-800 dark:text-slate-200">
                              {c.rawScore.toFixed(3)}
                            </td>
                            <td className="py-1.5 px-2 text-end text-slate-800 dark:text-slate-200">
                              {c.importance.toFixed(3)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Stage 3: Semantic Selection */}
            <div>
              <button
                type="button"
                onClick={() => toggleStage(3)}
                className="w-full px-4 py-3 flex items-center justify-between gap-4 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                    Q3
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {t.lab.stages.s3}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {t.lab.stages.s3Out} · {trace.q3.selectedConcepts.length}{" "}
                      {lang === "fa" ? "منتخب" : "selected"} ·{" "}
                      {trace.q3.prunedConcepts.length}{" "}
                      {lang === "fa" ? "حذف‌شده" : "pruned"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {trace.timingMs.s3.toFixed(2)} ms
                  </span>
                  {expandedStage === 3 ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </div>
              </button>
              {expandedStage === 3 && (
                <div className="px-4 pb-4 pt-2 grid md:grid-cols-2 gap-4 bg-slate-50/70 dark:bg-slate-950/40 text-xs">
                  <div>
                    <div className="font-semibold text-emerald-700 dark:text-emerald-400 mb-2 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t.lab.labels.selected}
                    </div>
                    <ul className="space-y-1.5">
                      {trace.q3.selectedConcepts.map((c) => (
                        <li
                          key={c.id}
                          className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1"
                        >
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {c.term}{" "}
                            <span className="text-slate-400 font-normal">
                              ({c.contextDomain})
                            </span>
                          </span>
                          <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                            Sim {c.similarityToQuery.toFixed(2)}
                          </span>
                        </li>
                      ))}
                      {trace.q3.selectedConcepts.length === 0 && (
                        <li className="text-slate-400">—</li>
                      )}
                    </ul>
                  </div>

                  <div>
                    <div className="font-semibold text-amber-700 dark:text-amber-400 mb-2 flex items-center gap-1.5">
                      <XCircle className="w-3.5 h-3.5" />
                      {t.lab.labels.pruned}
                    </div>
                    <ul className="space-y-1.5">
                      {trace.q3.prunedConcepts.map((c) => (
                        <li
                          key={c.id}
                          className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1"
                        >
                          <span className="text-slate-600 dark:text-slate-400 line-through">
                            {c.term}
                          </span>
                          <span className="font-mono text-amber-700 dark:text-amber-400">
                            {c.pruneReason
                              ? t.lab.pruneReasons[c.pruneReason]
                              : "Pruned"}{" "}
                            ({c.similarityToQuery.toFixed(2)})
                          </span>
                        </li>
                      ))}
                      {trace.q3.prunedConcepts.length === 0 && (
                        <li className="text-slate-400">—</li>
                      )}
                    </ul>
                  </div>
                </div>
              )}
            </div>

            {/* Stage 4: Enriched Query Construction */}
            <div>
              <button
                type="button"
                onClick={() => toggleStage(4)}
                className="w-full px-4 py-3 flex items-center justify-between gap-4 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                    Q4
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {t.lab.stages.s4}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
                      {trace.q4.structuredQuery}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {trace.timingMs.s4.toFixed(2)} ms
                  </span>
                  {expandedStage === 4 ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </div>
              </button>
              {expandedStage === 4 && (
                <div className="px-4 pb-4 pt-2 bg-slate-50/70 dark:bg-slate-950/40 text-xs space-y-2">
                  <div className="text-slate-500 dark:text-slate-400">
                    {t.lab.labels.structuredQuery}
                  </div>
                  <div dir="ltr" className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-slate-900 dark:text-slate-100 overflow-x-auto">
                    {trace.q4.structuredQuery}
                  </div>
                </div>
              )}
            </div>

            {/* Stage 5: Retrieval Integration Layer */}
            <div>
              <button
                type="button"
                onClick={() => toggleStage(5)}
                className="w-full px-4 py-3 flex items-center justify-between gap-4 text-start hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs font-semibold text-teal-600 dark:text-teal-400 shrink-0">
                    RQ
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {t.lab.stages.s5}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {t.lab.stages.s5Out} · {trace.rq.engine} ·{" "}
                      {trace.rq.requestTerms.length}{" "}
                      {lang === "fa" ? "عبارت نهایی" : "weighted terms"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {trace.timingMs.s5.toFixed(2)} ms
                  </span>
                  {expandedStage === 5 ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </div>
              </button>
              {expandedStage === 5 && (
                <div className="px-4 pb-4 pt-2 bg-slate-50/70 dark:bg-slate-950/40 text-xs space-y-2">
                  <div className="text-slate-500 dark:text-slate-400">
                    {t.lab.labels.expanderAdded} ({trace.rq.engine})
                  </div>
                  <div dir="ltr" className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-slate-800 dark:text-slate-200">
                    {trace.rq.expanderAddedTerms.length > 0
                      ? trace.rq.expanderAddedTerms.map((wt) => (
                          <span key={wt.term}>
                            {wt.term}^{wt.weight.toFixed(3)}
                          </span>
                        ))
                      : "No post-PRSE RM3/Rocchio terms added (BM25 direct mode)."}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Interactive Semantic Concept Network */}
          <ConceptGraphSVG trace={trace} lang={lang} />

          {/* Optional Live LLM Comparison Cards */}
          {llmComparison.results.length > 0 && (
            <section className="glass-panel rounded-xl p-4 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.lab.labels.llmComparisonTitle}
              </h3>
              <div className="grid lg:grid-cols-3 gap-4">
                {llmComparison.results.map(({ method, output, topDocs }) => (
                  <div
                    key={method}
                    className="border border-slate-200 dark:border-slate-800 rounded-md p-3.5 space-y-2.5 bg-slate-50/50 dark:bg-slate-950/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {method}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-slate-500">
                        {output.latencyMs.toFixed(0)} ms · {output.tokenCount} tok
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-4">
                      {output.generatedText}
                    </p>
                    {output.reasoningSteps.length > 0 && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-2">
                        {output.reasoningSteps.slice(0, 2).join(" → ")}
                      </div>
                    )}
                    <div className="text-xs border-t border-slate-200 dark:border-slate-800 pt-2 space-y-1">
                      <div className="text-slate-500 font-medium">
                        {lang === "fa" ? "۳ نتیجه برتر:" : "Top-3 Retrieved:"}
                      </div>
                      {topDocs.slice(0, 3).map((d) => (
                        <div
                          key={d.docId}
                          className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300"
                        >
                          <span className="truncate">
                            <span className="font-mono text-slate-400 mr-1">
                              #{d.rank}
                            </span>
                            {d.title}
                          </span>
                          <span className="font-mono text-[11px] shrink-0">
                            Rel:{d.relevanceGrade}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Side-by-Side Ranked Results */}
          <section className="grid lg:grid-cols-2 gap-6">
            {/* PRSE Ranked Results */}
            <div className="glass-panel rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.lab.resultsPrse} ({trace.rq.engine})
                </h3>
                <span className="text-xs font-mono text-blue-600 dark:text-blue-400">
                  Top 8
                </span>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {prseDocs.slice(0, 8).map((doc) => (
                  <div key={doc.docId} className="p-4 space-y-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-semibold text-slate-900 dark:text-white">
                            #{doc.rank}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{doc.docId}</span>
                          <span aria-hidden="true">·</span>
                          <span>{doc.domain}</span>
                        </div>
                        <h4 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {doc.title}
                        </h4>
                      </div>
                      <div className="text-end shrink-0 space-y-0.5">
                        <div className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {doc.score.toFixed(3)}
                        </div>
                        {doc.rankDelta !== undefined && doc.rankDelta !== 0 && (
                          <div
                            className={`inline-flex items-center gap-0.5 font-mono text-[11px] tabular-nums ${
                              doc.rankDelta > 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {doc.rankDelta > 0 ? (
                              <ArrowUp className="w-3 h-3" />
                            ) : (
                              <ArrowDown className="w-3 h-3" />
                            )}
                            {Math.abs(doc.rankDelta)}
                          </div>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {doc.text}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      {renderRelevanceLabel(doc.relevanceGrade)}
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {doc.matchedTerms.length > 0
                          ? `Matched: ${doc.matchedTerms.slice(0, 6).join(", ")}`
                          : "No lexical match"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Raw BM25 Baseline */}
            <div className="glass-panel rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.lab.resultsBaseline}
                </h3>
                <span className="text-xs font-mono text-slate-500">Top 8</span>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {baselineDocs.slice(0, 8).map((doc) => (
                  <div key={doc.docId} className="p-4 space-y-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-semibold text-slate-900 dark:text-white">
                            #{doc.rank}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{doc.docId}</span>
                          <span aria-hidden="true">·</span>
                          <span>{doc.domain}</span>
                        </div>
                        <h4 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {doc.title}
                        </h4>
                      </div>
                      <div className="font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                        {doc.score.toFixed(3)}
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {doc.text}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      {renderRelevanceLabel(doc.relevanceGrade)}
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {doc.matchedTerms.length > 0
                          ? `Matched: ${doc.matchedTerms.slice(0, 6).join(", ")}`
                          : "No lexical match"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
