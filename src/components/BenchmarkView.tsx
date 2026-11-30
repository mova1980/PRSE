import React, { useMemo, useState } from "react";
import { Play, Cpu, AlertCircle, CheckCircle2, MinusCircle } from "lucide-react";
import { FullBenchmarkOutput } from "../engine/benchmarkRunner";
import { EvalMetrics, Language } from "../types/prse";
import { getT } from "../i18n/translations";

interface BenchmarkViewProps {
  lang: Language;
  benchmark: FullBenchmarkOutput;
  llmRunning: boolean;
  llmError: string | null;
  onRecomputeClassical: () => void;
  onRunLLMBenchmark: () => void;
}

export const BenchmarkView: React.FC<BenchmarkViewProps> = ({
  lang,
  benchmark,
  llmRunning,
  llmError,
  onRecomputeClassical,
  onRunLLMBenchmark,
}) => {
  const t = getT(lang);
  const [statMetricFilter, setStatMetricFilter] = useState<keyof EvalMetrics>("ndcg10");
  const [hoveredBar, setHoveredBar] = useState<string | null>(null);

  const availableMethods = useMemo(
    () => benchmark.methods.filter((m) => m.isAvailable),
    [benchmark.methods]
  );

  // Best value per column for academic table highlighting
  const bestByMetric = useMemo(() => {
    const keys: Array<keyof EvalMetrics> = [
      "p10",
      "r100",
      "map",
      "ndcg10",
      "mrr",
      "err",
      "success10",
    ];
    const map: Record<string, number> = {};
    for (const k of keys) {
      map[k] = Math.max(...availableMethods.map((m) => m.aggregate[k]), 0);
    }
    return map;
  }, [availableMethods]);

  const filteredStats = useMemo(
    () => benchmark.statistics.filter((s) => s.metric === statMetricFilter),
    [benchmark.statistics, statMetricFilter]
  );

  const chartColors: Record<string, string> = {
    BM25: "#94a3b8",
    "BM25+RM3": "#64748b",
    "BM25+Rocchio": "#475569",
    Query2Doc: "#f59e0b",
    HyDE: "#d97706",
    ThinkQE: "#b45309",
    "PRSE+BM25": "#2563eb",
    "PRSE+RM3": "#059669",
  };

  return (
    <div className="space-y-6">
      {/* Header & Execution Controls */}
      <section className="glass-panel rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {t.benchmark.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.benchmark.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onRecomputeClassical}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {t.benchmark.runAllClassical}
          </button>
          <button
            type="button"
            onClick={onRunLLMBenchmark}
            disabled={llmRunning}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Cpu className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            {llmRunning ? t.benchmark.runningBenchmark : t.benchmark.includeLLM}
          </button>
        </div>
      </section>

      {llmError && (
        <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-md p-3">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{llmError}</span>
        </div>
      )}

      {/* Table 1: Retrieval Effectiveness Comparison */}
      <section className="glass-panel rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t.benchmark.tableTitle}
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {availableMethods.length} / {benchmark.methods.length}{" "}
            {lang === "fa" ? "روش فعال" : "active methods"}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-slate-600 dark:text-slate-400">
                <th className="py-2.5 px-3 text-start font-semibold">{t.benchmark.methodCol}</th>
                <th className="py-2.5 px-3 text-start font-semibold">{t.benchmark.categoryCol}</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">P@10</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">R@100</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">MAP</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">nDCG@10</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">MRR</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">ERR</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">Succ@10</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">{t.benchmark.latencyCol}</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">{t.benchmark.memoryCol}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {benchmark.methods.map((m) => {
                const isProposed = m.category === "proposed";
                return (
                  <tr
                    key={m.method}
                    className={`${
                      isProposed
                        ? "bg-blue-50/40 dark:bg-blue-950/20"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    } ${!m.isAvailable ? "opacity-55" : ""}`}
                  >
                    <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      <div>{m.method}</div>
                      <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        {m.citation}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {t.benchmark.categories[m.category]}
                    </td>
                    {m.isAvailable ? (
                      <>
                        {(
                          ["p10", "r100", "map", "ndcg10", "mrr", "err", "success10"] as Array<
                            keyof EvalMetrics
                          >
                        ).map((k) => {
                          const val = m.aggregate[k];
                          const isBest = Math.abs(val - bestByMetric[k]) < 1e-6 && val > 0;
                          return (
                            <td
                              key={k}
                              className={`py-2.5 px-3 text-end font-mono tabular-nums ${
                                isBest
                                  ? "font-bold text-blue-700 dark:text-blue-400"
                                  : "text-slate-800 dark:text-slate-200"
                              }`}
                            >
                              {val.toFixed(4)}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-3 text-end font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {m.avgLatencyMs.toFixed(2)} ms
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {m.memoryKB >= 1024
                            ? `${(m.memoryKB / 1024).toFixed(1)} MB`
                            : `${m.memoryKB.toFixed(1)} KB`}
                        </td>
                      </>
                    ) : (
                      <td
                        colSpan={9}
                        className="py-2.5 px-3 text-center text-slate-500 dark:text-slate-400 italic"
                      >
                        {lang === "fa"
                          ? "برای اندازه‌گیری زنده، دکمه «افزودن ارزیابی زنده LLM» را بزنید."
                          : "Click 'Include Live LLM Baselines' above to execute live Gemini comparison."}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Visual Charts Row: Effectiveness Bars & Efficiency (Latency vs nDCG@10) */}
      <section className="grid lg:grid-cols-2 gap-6">
        {/* Grouped Bar Chart */}
        <div className="glass-panel rounded-xl p-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {lang === "fa"
                ? "مقایسه بصری معیارهای کلیدی بازیابی"
                : "Retrieval Effectiveness Profile"}
            </h3>
            <span className="text-xs font-mono text-slate-500">
              {hoveredBar || "P@10 · MAP · nDCG@10 · MRR"}
            </span>
          </div>
          <div className="mt-4 overflow-x-auto" dir="ltr">
            <svg viewBox="0 0 540 240" className="w-full min-w-[440px] h-auto">
              {[0, 0.25, 0.5, 0.75, 1.0].map((tick) => {
                const y = 200 - tick * 170;
                return (
                  <g key={tick}>
                    <line
                      x1="45"
                      y1={y}
                      x2="520"
                      y2={y}
                      className="stroke-slate-200 dark:stroke-slate-800"
                      strokeDasharray={tick === 0 ? undefined : "3 3"}
                    />
                    <text
                      x="38"
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px] font-mono"
                    >
                      {tick.toFixed(2)}
                    </text>
                  </g>
                );
              })}

              {(["p10", "map", "ndcg10", "mrr"] as Array<keyof EvalMetrics>).map(
                (metricKey, gIdx) => {
                  const groupX = 70 + gIdx * 114;
                  const barW = Math.min(16, 86 / Math.max(1, availableMethods.length));
                  return (
                    <g key={metricKey}>
                      {availableMethods.map((m, mIdx) => {
                        const val = m.aggregate[metricKey];
                        const h = Math.max(2, val * 170);
                        const x = groupX + mIdx * (barW + 2);
                        const y = 200 - h;
                        return (
                          <rect
                            key={`${metricKey}_${m.method}`}
                            x={x}
                            y={y}
                            width={barW}
                            height={h}
                            rx={2}
                            fill={chartColors[m.method] ?? "#3b82f6"}
                            className="cursor-pointer transition-opacity hover:opacity-80"
                            onMouseEnter={() =>
                              setHoveredBar(
                                `${m.method} · ${metricKey.toUpperCase()}: ${val.toFixed(4)}`
                              )
                            }
                            onMouseLeave={() => setHoveredBar(null)}
                          />
                        );
                      })}
                      <text
                        x={groupX + 35}
                        y="222"
                        textAnchor="middle"
                        className="fill-slate-600 dark:fill-slate-300 text-[11px] font-mono"
                      >
                        {metricKey === "p10"
                          ? "P@10"
                          : metricKey === "ndcg10"
                          ? "nDCG@10"
                          : metricKey.toUpperCase()}
                      </text>
                    </g>
                  );
                }
              )}
            </svg>
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-600 dark:text-slate-400">
            {availableMethods.map((m) => (
              <span key={m.method} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-sm inline-block"
                  style={{ backgroundColor: chartColors[m.method] ?? "#3b82f6" }}
                />
                {m.method}
              </span>
            ))}
          </div>
        </div>

        {/* Computational Cost: Latency (Log) vs Effectiveness */}
        <div className="glass-panel rounded-xl p-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.benchmark.costTitle}
            </h3>
            <span className="text-xs font-mono text-slate-500">
              nDCG@10 vs log10(Latency ms)
            </span>
          </div>
          <div className="mt-4 overflow-x-auto" dir="ltr">
            <svg viewBox="0 0 540 240" className="w-full min-w-[440px] h-auto">
              {/* Grid */}
              {[0, 0.25, 0.5, 0.75, 1.0].map((tick) => {
                const y = 195 - tick * 165;
                return (
                  <g key={tick}>
                    <line
                      x1="50"
                      y1={y}
                      x2="515"
                      y2={y}
                      className="stroke-slate-200 dark:stroke-slate-800"
                      strokeDasharray="3 3"
                    />
                    <text
                      x="42"
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px] font-mono"
                    >
                      {tick.toFixed(2)}
                    </text>
                  </g>
                );
              })}

              {/* X-axis log ticks: 0.1ms, 1ms, 10ms, 100ms, 1000ms */}
              {[0.1, 1, 10, 100, 1000].map((ms) => {
                const logPos = (Math.log10(ms) - -1) / 4; // -1 to 3
                const x = 50 + logPos * 465;
                return (
                  <g key={ms}>
                    <line
                      x1={x}
                      y1="30"
                      x2={x}
                      y2="195"
                      className="stroke-slate-200 dark:stroke-slate-800"
                      strokeDasharray="2 4"
                    />
                    <text
                      x={x}
                      y="214"
                      textAnchor="middle"
                      className="fill-slate-400 text-[10px] font-mono"
                    >
                      {ms}ms
                    </text>
                  </g>
                );
              })}

              {/* Points */}
              {availableMethods.map((m) => {
                const clampedMs = Math.max(0.08, Math.min(3000, m.avgLatencyMs));
                const logPos = (Math.log10(clampedMs) - -1) / 4;
                const x = 50 + Math.max(0, Math.min(1, logPos)) * 465;
                const y = 195 - m.aggregate.ndcg10 * 165;
                const isProposed = m.category === "proposed";
                return (
                  <g key={m.method}>
                    <circle
                      cx={x}
                      cy={y}
                      r={isProposed ? 7 : 5.5}
                      fill={chartColors[m.method] ?? "#2563eb"}
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                    <text
                      x={x + 9}
                      y={y + 3}
                      className="fill-slate-700 dark:fill-slate-200 text-[10px] font-mono font-medium"
                    >
                      {m.method}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {lang === "fa"
              ? "روش‌های PRSE در ناحیه بهینه بالا-چپ (کیفیت بازیابی بالا با تاخیر زیر چند میلی‌ثانیه و بدون هزینه توکن LLM) قرار می‌گیرند."
              : "Optimal lightweight zone is top-left: high nDCG@10 with sub-millisecond local latency vs. hundred-millisecond LLM overhead."}
          </p>
        </div>
      </section>

      {/* Ablation Study Table */}
      <section className="glass-panel rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t.benchmark.ablationTitle}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-slate-600 dark:text-slate-400">
                <th className="py-2.5 px-3 text-start font-semibold">
                  {lang === "fa" ? "پیکربندی مؤلفه" : "Ablation Configuration"}
                </th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">P@10</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">MAP</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">nDCG@10</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">MRR</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">
                  {lang === "fa" ? "مفاهیم منتخب" : "Avg Retained"}
                </th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">
                  {lang === "fa" ? "نویز حذف‌شده" : "Avg Pruned"}
                </th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {benchmark.ablation.map((row) => (
                <tr
                  key={row.mode}
                  className={
                    row.mode === "full"
                      ? "bg-emerald-50/40 dark:bg-emerald-950/20 font-medium"
                      : ""
                  }
                >
                  <td className="py-2.5 px-3 text-slate-900 dark:text-slate-100">
                    {lang === "fa" ? row.labelFa : row.labelEn}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                    {row.aggregate.p10.toFixed(4)}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                    {row.aggregate.map.toFixed(4)}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono tabular-nums font-semibold">
                    {row.aggregate.ndcg10.toFixed(4)}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                    {row.aggregate.mrr.toFixed(4)}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {row.avgSelectedConcepts.toFixed(1)}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono tabular-nums text-amber-700 dark:text-amber-400">
                    {row.avgPrunedConcepts.toFixed(1)}
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                    {row.avgLatencyMs.toFixed(2)} ms
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Statistical Significance Table */}
      <section className="glass-panel rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t.benchmark.statsTitle}
          </h3>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            {(["ndcg10", "map", "mrr", "r100"] as Array<keyof EvalMetrics>).map((mk) => (
              <button
                key={mk}
                type="button"
                onClick={() => setStatMetricFilter(mk)}
                className={`px-2.5 py-1 text-xs font-mono rounded transition-colors cursor-pointer whitespace-nowrap ${
                  statMetricFilter === mk
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                {mk === "ndcg10"
                  ? "nDCG@10"
                  : mk === "r100"
                  ? "R@100"
                  : mk.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-slate-600 dark:text-slate-400">
                <th className="py-2.5 px-3 text-start font-semibold">{t.benchmark.statsBaseline}</th>
                <th className="py-2.5 px-3 text-start font-semibold">{t.benchmark.statsProposed}</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">Δ (%)</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">t-stat</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">p (t-test)</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">p (Wilcoxon)</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">Cohen&apos;s d</th>
                <th className="py-2.5 px-3 text-end font-mono font-semibold">95% CI</th>
                <th className="py-2.5 px-3 text-start font-semibold">
                  {lang === "fa" ? "وضعیت" : "Status"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
              {filteredStats.map((s) => (
                <tr key={`${s.baselineMethod}_${s.proposedMethod}_${s.metric}`}>
                  <td className="py-2.5 px-3 font-sans text-slate-700 dark:text-slate-300">
                    {s.baselineMethod}
                  </td>
                  <td className="py-2.5 px-3 font-sans font-semibold text-slate-900 dark:text-white">
                    {s.proposedMethod}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-end ${
                      s.deltaPct >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {s.deltaPct >= 0 ? "+" : ""}
                    {s.deltaPct.toFixed(2)}%
                  </td>
                  <td className="py-2.5 px-3 text-end">{s.tStat.toFixed(3)}</td>
                  <td className="py-2.5 px-3 text-end">{s.pValueT.toFixed(4)}</td>
                  <td className="py-2.5 px-3 text-end">{s.pValueWilcoxon.toFixed(4)}</td>
                  <td className="py-2.5 px-3 text-end">{s.cohensD.toFixed(3)}</td>
                  <td className="py-2.5 px-3 text-end whitespace-nowrap">
                    [{s.ci95Low.toFixed(3)}, {s.ci95High.toFixed(3)}]
                  </td>
                  <td className="py-2.5 px-3 font-sans whitespace-nowrap">
                    {s.significant ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t.benchmark.significantBadge}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                        <MinusCircle className="w-3.5 h-3.5" />
                        {t.benchmark.notSignificantBadge}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
