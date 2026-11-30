import React from "react";
import { Sliders, ListFilter } from "lucide-react";
import {
  AblationMode,
  ExpanderType,
  Language,
  PRSEConfig,
  QueryTopic,
} from "../types/prse";
import { getT } from "../i18n/translations";

interface ParameterSidebarProps {
  lang: Language;
  config: PRSEConfig;
  queries: QueryTopic[];
  activeQueryText: string;
  onConfigChange: (next: PRSEConfig) => void;
  onSelectSampleQuery: (topic: QueryTopic) => void;
}

export const ParameterSidebar: React.FC<ParameterSidebarProps> = ({
  lang,
  config,
  queries,
  activeQueryText,
  onConfigChange,
  onSelectSampleQuery,
}) => {
  const t = getT(lang);

  const update = <K extends keyof PRSEConfig>(key: K, value: PRSEConfig[K]) => {
    onConfigChange({ ...config, [key]: value });
  };

  return (
    <aside className="w-full lg:w-[310px] shrink-0 space-y-5">
      {/* PRSELayer Core Parameters */}
      <div className="glass-panel rounded-xl p-4 space-y-4">
        <div className="flex items-center gap-2 pb-2.5 border-b border-slate-200/70 dark:border-slate-700/60">
          <Sliders className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h2 className="text-xs font-bold text-slate-900 dark:text-slate-100">
            {t.sidebar.parameters}
          </h2>
        </div>

        {/* Top-K */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="param-topk" className="text-slate-700 dark:text-slate-300">
              {t.sidebar.topK}
            </label>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
              {config.topK}
            </span>
          </div>
          <input
            id="param-topk"
            type="range"
            min={1}
            max={12}
            step={1}
            value={config.topK}
            onChange={(e) => update("topK", Number(e.target.value))}
            className="w-full accent-blue-600 cursor-pointer"
          />
        </div>

        {/* Min Relevance */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="param-minrel" className="text-slate-700 dark:text-slate-300">
              {t.sidebar.minRel}
            </label>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
              {config.minRelevance.toFixed(2)}
            </span>
          </div>
          <input
            id="param-minrel"
            type="range"
            min={0.1}
            max={0.85}
            step={0.05}
            value={config.minRelevance}
            onChange={(e) => update("minRelevance", Number(e.target.value))}
            className="w-full accent-blue-600 cursor-pointer"
          />
        </div>

        {/* Diversity Lambda */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="param-lambda" className="text-slate-700 dark:text-slate-300">
              {t.sidebar.diversity}
            </label>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
              {config.diversityLambda.toFixed(2)}
            </span>
          </div>
          <input
            id="param-lambda"
            type="range"
            min={0.3}
            max={1.0}
            step={0.05}
            value={config.diversityLambda}
            onChange={(e) => update("diversityLambda", Number(e.target.value))}
            className="w-full accent-blue-600 cursor-pointer"
          />
        </div>

        {/* Original Query Weight */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="param-origw" className="text-slate-700 dark:text-slate-300">
              {t.sidebar.origWeight}
            </label>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
              {config.origWeight.toFixed(2)}
            </span>
          </div>
          <input
            id="param-origw"
            type="range"
            min={0.5}
            max={2.0}
            step={0.1}
            value={config.origWeight}
            onChange={(e) => update("origWeight", Number(e.target.value))}
            className="w-full accent-blue-600 cursor-pointer"
          />
        </div>

        {/* Ablation Mode */}
        <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {t.sidebar.ablationMode}
          </div>
          <div className="flex flex-col gap-1">
            {(
              [
                ["full", t.sidebar.ablationFull],
                ["completion_only", t.sidebar.ablationCompletion],
                ["selection_only", t.sidebar.ablationSelection],
              ] as Array<[AblationMode, string]>
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => update("ablationMode", mode)}
                className={`px-2.5 py-1.5 text-xs text-start rounded-md transition-colors cursor-pointer ${
                  config.ablationMode === mode
                    ? "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium border border-blue-200 dark:border-blue-800"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 border border-transparent"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Stage 5 Expander */}
        <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {t.sidebar.expanderTitle}
          </div>
          <div className="flex flex-col gap-1">
            {(
              [
                ["none", t.sidebar.expanderNone],
                ["rm3", t.sidebar.expanderRM3],
                ["rocchio", t.sidebar.expanderRocchio],
              ] as Array<[ExpanderType, string]>
            ).map(([exp, label]) => (
              <button
                key={exp}
                type="button"
                onClick={() => update("expander", exp)}
                className={`px-2.5 py-1.5 text-xs text-start rounded-md transition-colors cursor-pointer ${
                  config.expander === exp
                    ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Compact BM25/RM3 Tuning */}
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
          <div>
            <label className="text-[11px] text-slate-500 block mb-1 font-mono">
              BM25 k1
            </label>
            <input
              type="number"
              min={0.2}
              max={3.0}
              step={0.1}
              value={config.bm25K1}
              onChange={(e) => update("bm25K1", Number(e.target.value) || 1.2)}
              className="w-full px-2 py-1 font-mono tabular-nums text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-500 block mb-1 font-mono">
              BM25 b
            </label>
            <input
              type="number"
              min={0.0}
              max={1.0}
              step={0.05}
              value={config.bm25B}
              onChange={(e) => update("bm25B", Number(e.target.value) || 0.75)}
              className="w-full px-2 py-1 font-mono tabular-nums text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-500 block mb-1 font-mono">
              RM3 fbDocs
            </label>
            <input
              type="number"
              min={1}
              max={15}
              step={1}
              value={config.rm3FbDocs}
              onChange={(e) => update("rm3FbDocs", Number(e.target.value) || 5)}
              className="w-full px-2 py-1 font-mono tabular-nums text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-500 block mb-1 font-mono">
              RM3 λ
            </label>
            <input
              type="number"
              min={0.1}
              max={0.95}
              step={0.05}
              value={config.rm3OrigWeight}
              onChange={(e) => update("rm3OrigWeight", Number(e.target.value) || 0.6)}
              className="w-full px-2 py-1 font-mono tabular-nums text-xs rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      </div>

      {/* Dataset Sample Queries */}
      <div className="glass-panel rounded-xl p-4 space-y-2.5">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-700/60">
          <ListFilter className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
            {t.sidebar.sampleQueries}
          </h3>
        </div>
        <div className="max-h-72 overflow-y-auto space-y-1">
          {queries.map((q) => {
            const isSelected = activeQueryText.trim() === q.text.trim();
            return (
              <button
                key={q.qid}
                type="button"
                onClick={() => onSelectSampleQuery(q)}
                className={`w-full py-2 px-2.5 text-start text-xs transition-all cursor-pointer rounded-lg border ${
                  isSelected
                    ? "bg-blue-600/12 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 font-semibold border-blue-500/40"
                    : "border-transparent text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="font-mono">{q.qid}</span>
                  <span>{q.category}</span>
                </div>
                <div className="mt-0.5 truncate">{q.text}</div>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
