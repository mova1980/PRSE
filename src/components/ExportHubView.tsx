import React, { useMemo, useState } from "react";
import { Copy, Check, Download, Terminal, Package } from "lucide-react";
import { FullBenchmarkOutput } from "../engine/benchmarkRunner";
import { Language, PRSEConfig } from "../types/prse";
import { getT } from "../i18n/translations";
import {
  generateLatexTable,
  generateMainPy,
  generateMetricsCSV,
  generateModularPythonCore,
  generatePyseriniAdapter,
  generatePyTerrierAdapter,
  generateQueryAnalyzerPy,
  generateQueryConstructorPy,
  generateRetrievalExpanderPy,
  generateSemanticCompleterPy,
  generateSemanticSelectorPy,
  generateSetupBundlePy,
  PIP_INSTALL_COMMAND,
} from "../utils/pythonGenerator";

interface ExportHubViewProps {
  lang: Language;
  config: PRSEConfig;
  benchmark: FullBenchmarkOutput;
  datasetName: string;
}

type CodeTab =
  | "core"
  | "analyzer"
  | "completer"
  | "selector"
  | "constructor"
  | "expander"
  | "main"
  | "pyterrier"
  | "pyserini"
  | "latex";

export const ExportHubView: React.FC<ExportHubViewProps> = ({
  lang,
  config,
  benchmark,
  datasetName,
}) => {
  const t = getT(lang);
  const [activeTab, setActiveTab] = useState<CodeTab>("core");
  const [copied, setCopied] = useState(false);
  const [pipCopied, setPipCopied] = useState(false);

  const { codeContent, filename } = useMemo(() => {
    switch (activeTab) {
      case "analyzer":
        return { codeContent: generateQueryAnalyzerPy(), filename: "query_analyzer.py" };
      case "completer":
        return { codeContent: generateSemanticCompleterPy(), filename: "semantic_completer.py" };
      case "selector":
        return { codeContent: generateSemanticSelectorPy(config), filename: "semantic_selector.py" };
      case "constructor":
        return { codeContent: generateQueryConstructorPy(config), filename: "query_constructor.py" };
      case "expander":
        return { codeContent: generateRetrievalExpanderPy(config), filename: "retrieval_expander.py" };
      case "main":
        return { codeContent: generateMainPy(config), filename: "main.py" };
      case "pyterrier":
        return { codeContent: generatePyTerrierAdapter(config), filename: "pyterrier_runner.py" };
      case "pyserini":
        return { codeContent: generatePyseriniAdapter(config), filename: "pyserini_runner.py" };
      case "latex":
        return {
          codeContent: generateLatexTable(benchmark.methods, benchmark.statistics, datasetName),
          filename: "prse_results_table.tex",
        };
      case "core":
      default:
        return { codeContent: generateModularPythonCore(config), filename: "prse_layer.py" };
    }
  }, [activeTab, config, benchmark, datasetName]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(codeContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCopyPip = async () => {
    await navigator.clipboard.writeText(PIP_INSTALL_COMMAND);
    setPipCopied(true);
    setTimeout(() => setPipCopied(false), 1800);
  };

  const triggerDownload = (content: string, name: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<[CodeTab, string]> = [
    ["core", t.exportHub.tabPythonCore],
    ["analyzer", t.exportHub.tabAnalyzer],
    ["completer", t.exportHub.tabCompleter],
    ["selector", t.exportHub.tabSelector],
    ["constructor", t.exportHub.tabConstructor],
    ["expander", t.exportHub.tabExpander],
    ["main", t.exportHub.tabMain],
    ["pyterrier", t.exportHub.tabPyTerrier],
    ["pyserini", t.exportHub.tabPyserini],
    ["latex", t.exportHub.tabLatex],
  ];

  return (
    <div className="space-y-6">
      <section className="glass-panel rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {t.exportHub.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.exportHub.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                generateSetupBundlePy(config),
                "setup_prse_project.py",
                "text/x-python;charset=utf-8;"
              )
            }
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Package className="w-3.5 h-3.5" />
            {t.exportHub.downloadBundle}
          </button>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                generateMetricsCSV(benchmark.methods),
                "prse_per_query_metrics.csv",
                "text/csv;charset=utf-8;"
              )
            }
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            {t.exportHub.downloadCsv}
          </button>
        </div>
      </section>

      {/* pip install quick-setup bar */}
      <section className="glass-subtle rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          <Terminal className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="font-semibold">
            {lang === "fa" ? "نصب پکیج‌های پیشنهادی پایتون:" : "Recommended Python dependencies:"}
          </span>
          <code
            dir="ltr"
            className="px-2 py-0.5 rounded bg-slate-900 text-emerald-300 font-mono text-[11px]"
          >
            {PIP_INSTALL_COMMAND}
          </code>
        </div>
        <button
          type="button"
          onClick={handleCopyPip}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium border border-slate-300/80 dark:border-slate-700/80 rounded-md hover:bg-white/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          {pipCopied ? (
            <Check className="w-3.5 h-3.5 text-emerald-600" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          {pipCopied ? t.exportHub.copied : "pip"}
        </button>
      </section>

      <section className="glass-panel rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100/80 dark:bg-slate-800/80 rounded-lg">
            {tabs.map(([tabKey, label]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap font-mono ${
                  activeTab === tabKey
                    ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs border border-blue-200 dark:border-blue-800"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copied ? t.exportHub.copied : t.exportHub.copyCode}
            </button>
            <button
              type="button"
              onClick={() => triggerDownload(codeContent, filename, "text/plain;charset=utf-8;")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {filename}
            </button>
          </div>
        </div>

        <pre
          dir="ltr"
          className="p-4 text-xs font-mono leading-relaxed bg-slate-950 text-slate-100 overflow-x-auto max-h-[600px]"
        >
          <code>{codeContent}</code>
        </pre>
      </section>
    </div>
  );
};
