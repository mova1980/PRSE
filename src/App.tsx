import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import {
  Sun,
  Moon,
  Upload,
  Languages,
  Play,
  FlaskConical,
  BarChart3,
  AlertTriangle,
  Code2,
  BookOpen,
  LogOut,
} from "lucide-react";
import { BUILTIN_DATASETS } from "./data/datasets";
import { getT } from "./i18n/translations";
import {
  buildInvertedIndex,
  scoreBM25,
  tokenizeWithStopInfo,
} from "./engine/irEngine";
import { PRSELayer } from "./engine/prseLayer";
import { runClassicalAndPRSEBenchmark } from "./engine/benchmarkRunner";
import {
  ActiveTab,
  BenchmarkDataset,
  Language,
  LLMBaselineOutput,
  PRSEConfig,
  QueryTopic,
  RankedDoc,
  Theme,
} from "./types/prse";
import { ParameterSidebar } from "./components/ParameterSidebar";
import { PipelineLabView } from "./components/PipelineLabView";
import { BenchmarkView } from "./components/BenchmarkView";
import { ErrorAnalysisView } from "./components/ErrorAnalysisView";
import { ExportHubView } from "./components/ExportHubView";
import { UserGuideView } from "./components/UserGuideView";
import { DatasetUploadModal } from "./components/DatasetUploadModal";
import { AIAssistantWidget } from "./components/AIAssistantWidget";
import { LandingLoginView } from "./components/LandingLoginView";

const DEFAULT_CONFIG: PRSEConfig = {
  topK: 5,
  minRelevance: 0.45,
  diversityLambda: 0.75,
  origWeight: 1.2,
  ablationMode: "full",
  expander: "rm3",
  bm25K1: 1.2,
  bm25B: 0.75,
  rm3FbDocs: 4,
  rm3FbTerms: 6,
  rm3OrigWeight: 0.65,
  rocchioAlpha: 1.0,
  rocchioBeta: 0.65,
};

export default function App() {
  const [lang, setLang] = useState<Language>("fa");
  const [theme, setTheme] = useState<Theme>("light");
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<string>("admin");
  const [activeTab, setActiveTab] = useState<ActiveTab>("lab");
  const [datasets, setDatasets] = useState<BenchmarkDataset[]>(BUILTIN_DATASETS);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>(
    BUILTIN_DATASETS[0].id
  );
  const [config, setConfig] = useState<PRSEConfig>(DEFAULT_CONFIG);
  const [queryText, setQueryText] = useState<string>(
    BUILTIN_DATASETS[0].queries[0].text
  );
  const [activeQid, setActiveQid] = useState<string>(
    BUILTIN_DATASETS[0].queries[0].qid
  );
  const [uploadOpen, setUploadOpen] = useState(false);

  const [singleLLMState, setSingleLLMState] = useState<{
    loading: boolean;
    error: string | null;
    results: Array<{
      method: "Query2Doc" | "HyDE" | "ThinkQE";
      output: LLMBaselineOutput;
      topDocs: RankedDoc[];
    }>;
  }>({ loading: false, error: null, results: [] });

  const [batchLLMOutputs, setBatchLLMOutputs] = useState<
    Record<
      string,
      Partial<Record<"Query2Doc" | "HyDE" | "ThinkQE", LLMBaselineOutput[]>>
    >
  >({});
  const [batchLLMLoading, setBatchLLMLoading] = useState(false);
  const [batchLLMError, setBatchLLMError] = useState<string | null>(null);
  const [benchmarkSeed, setBenchmarkSeed] = useState(0);

  const t = getT(lang);

  useEffect(() => {
    const html = document.documentElement;
    html.lang = lang;
    html.dir = lang === "fa" ? "rtl" : "ltr";
  }, [lang]);

  useEffect(() => {
    const html = document.documentElement;
    if (theme === "dark") html.classList.add("dark");
    else html.classList.remove("dark");
  }, [theme]);

  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === selectedDatasetId) ?? datasets[0],
    [datasets, selectedDatasetId]
  );

  const invertedIndex = useMemo(
    () => buildInvertedIndex(activeDataset.documents),
    [activeDataset]
  );

  const activeTopic = useMemo(
    () =>
      activeDataset.queries.find(
        (q) => q.qid === activeQid || q.text.trim() === queryText.trim()
      ),
    [activeDataset, activeQid, queryText]
  );

  const { trace, prseDocs, baselineDocs } = useMemo(() => {
    if (!queryText.trim()) {
      return { trace: null, prseDocs: [], baselineDocs: [] };
    }
    const qrelsForQuery = activeTopic
      ? activeDataset.qrels[activeTopic.qid]
      : undefined;

    const baseTokens = Array.from(
      new Set(tokenizeWithStopInfo(queryText).tokens)
    ).map((term) => ({ term, weight: 1.0, isOriginal: true, source: "Q0" }));

    const baseRanked = scoreBM25(
      invertedIndex,
      baseTokens,
      config.bm25K1,
      config.bm25B,
      qrelsForQuery
    );
    const baselineRankMap = new Map(baseRanked.map((d) => [d.docId, d.rank]));

    const prse = new PRSELayer(invertedIndex);
    const res = prse.run(queryText, config, qrelsForQuery, baselineRankMap);
    return {
      trace: res.trace,
      prseDocs: res.rankedDocs,
      baselineDocs: baseRanked,
    };
  }, [queryText, activeTopic, activeDataset, invertedIndex, config]);

  const deferredConfig = useDeferredValue(config);

  const benchmark = useMemo(() => {
    void benchmarkSeed;
    return runClassicalAndPRSEBenchmark(
      activeDataset,
      invertedIndex,
      deferredConfig,
      batchLLMOutputs[activeDataset.id]
    );
  }, [activeDataset, invertedIndex, deferredConfig, batchLLMOutputs, benchmarkSeed]);

  // Live context string sent to the bottom-left Scientific AI Assistant
  const assistantContextSummary = useMemo(() => {
    const bm25Row = benchmark.methods.find((m) => m.method === "BM25");
    const prseBm25Row = benchmark.methods.find((m) => m.method === "PRSE+BM25");
    const prseRm3Row = benchmark.methods.find((m) => m.method === "PRSE+RM3");

    const lines = [
      `Dataset: ${activeDataset.nameEn} (${activeDataset.documents.length} docs, ${activeDataset.queries.length} queries)`,
      `Active Config: topK=${config.topK}, minRel=${config.minRelevance}, lambda=${config.diversityLambda}, ablation=${config.ablationMode}, stage5=${config.expander}`,
      `Active Query Q0: "${queryText}"`,
    ];

    if (trace) {
      lines.push(
        `Q1 Tokens: [${trace.q1.tokens.join(", ")}]`,
        `Q2 Candidate Count: ${trace.q2.candidates.length}`,
        `Q3 Selected: [${trace.q3.selectedConcepts.map((c) => `${c.term}(${c.similarityToQuery})`).join(", ")}]`,
        `Q3 Pruned (Drift/Noise): [${trace.q3.prunedConcepts.map((c) => `${c.term}:${c.pruneReason}`).join(", ")}]`,
        `Q4 Structured: ${trace.q4.structuredQuery}`,
        `Latency: ${trace.timingMs.total}ms | Memory: ${trace.estimatedMemoryKB}KB`,
        `Top-3 PRSE Docs: ${prseDocs.slice(0, 3).map((d) => `${d.docId}(Rel:${d.relevanceGrade}, Score:${d.score})`).join("; ")}`
      );
    }

    if (bm25Row && prseBm25Row && prseRm3Row) {
      lines.push(
        `Benchmark Summary -> BM25 nDCG@10=${bm25Row.aggregate.ndcg10.toFixed(4)} MAP=${bm25Row.aggregate.map.toFixed(4)} | PRSE+BM25 nDCG@10=${prseBm25Row.aggregate.ndcg10.toFixed(4)} MAP=${prseBm25Row.aggregate.map.toFixed(4)} | PRSE+RM3 nDCG@10=${prseRm3Row.aggregate.ndcg10.toFixed(4)} MAP=${prseRm3Row.aggregate.map.toFixed(4)}`
      );
    }
    return lines.join("\n");
  }, [activeDataset, config, queryText, trace, prseDocs, benchmark]);

  const handleDatasetChange = (id: string) => {
    setSelectedDatasetId(id);
    const ds = datasets.find((d) => d.id === id) ?? datasets[0];
    if (ds.queries[0]) {
      setQueryText(ds.queries[0].text);
      setActiveQid(ds.queries[0].qid);
    }
    setSingleLLMState({ loading: false, error: null, results: [] });
    setBatchLLMError(null);
  };

  const handleSelectSampleQuery = (topic: QueryTopic) => {
    setActiveQid(topic.qid);
    setQueryText(topic.text);
    setSingleLLMState({ loading: false, error: null, results: [] });
  };

  const handleRunSingleLLMComparison = async () => {
    if (!queryText.trim()) return;
    setSingleLLMState({ loading: true, error: null, results: [] });
    const qid = activeTopic?.qid ?? "CUSTOM";
    const qrelsForQuery = activeTopic
      ? activeDataset.qrels[activeTopic.qid]
      : undefined;
    const baseTokens = Array.from(
      new Set(tokenizeWithStopInfo(queryText).tokens)
    ).map((term) => ({ term, weight: 1.0, isOriginal: true, source: "Q0" }));

    try {
      const res = await fetch("/api/baselines/llm-compare", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ qid, text: queryText, lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to run LLM comparison");
      }

      const outputs = data.results as LLMBaselineOutput[];
      const responses = outputs.map((output) => {
        const expTokens = tokenizeWithStopInfo(
          `${output.expansionTerms.join(" ")} ${output.generatedText.slice(0, 180)}`
        ).tokens;
        const uniqueExp = Array.from(new Set(expTokens)).slice(0, 14);
        const combined = [
          ...baseTokens,
          ...uniqueExp
            .filter((tok) => !baseTokens.some((b) => b.term === tok))
            .map((tok) => ({
              term: tok,
              weight: 0.42,
              isOriginal: false,
              source: output.method,
            })),
        ];
        const topDocs = scoreBM25(
          invertedIndex,
          combined,
          config.bm25K1,
          config.bm25B,
          qrelsForQuery
        );
        return { method: output.method, output, topDocs };
      });
      setSingleLLMState({ loading: false, error: null, results: responses });
    } catch (err: unknown) {
      setSingleLLMState({
        loading: false,
        error: err instanceof Error ? err.message : "LLM comparison failed",
        results: [],
      });
    }
  };

  const handleRunBatchLLMBenchmark = async () => {
    setBatchLLMLoading(true);
    setBatchLLMError(null);
    try {
      const queriesPayload = activeDataset.queries.map((q) => ({
        qid: q.qid,
        text: q.text,
      }));
      const methods: Array<"Query2Doc" | "HyDE" | "ThinkQE"> = [
        "Query2Doc",
        "HyDE",
        "ThinkQE",
      ];

      for (const method of methods) {
        const res = await fetch("/api/baselines/llm", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          },
          body: JSON.stringify({ method, queries: queriesPayload, lang }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Failed on ${method}`);
        }
        setBatchLLMOutputs((prev) => ({
          ...prev,
          [activeDataset.id]: {
            ...(prev[activeDataset.id] ?? {}),
            [method]: data.results,
          },
        }));
      }
    } catch (err: unknown) {
      setBatchLLMError(
        err instanceof Error ? err.message : "Failed to run LLM benchmark"
      );
    } finally {
      setBatchLLMLoading(false);
    }
  };

  const handleImportDataset = (ds: BenchmarkDataset) => {
    setDatasets((prev) => [ds, ...prev]);
    setSelectedDatasetId(ds.id);
    if (ds.queries[0]) {
      setQueryText(ds.queries[0].text);
      setActiveQid(ds.queries[0].qid);
    }
  };

  const navItems: Array<[ActiveTab, string, typeof FlaskConical]> = [
    ["lab", t.nav.lab, FlaskConical],
    ["benchmark", t.nav.benchmark, BarChart3],
    ["error", t.nav.error, AlertTriangle],
    ["export", t.nav.export, Code2],
    ["guide", t.nav.guide, BookOpen],
  ];

  if (!authToken) {
    return (
      <MotionConfig reducedMotion="user">
        <LandingLoginView
          lang={lang}
          theme={theme}
          onToggleLang={() => setLang((l) => (l === "fa" ? "en" : "fa"))}
          onToggleTheme={() => setTheme((th) => (th === "light" ? "dark" : "light"))}
          onAuthenticated={(token, username) => {
            setAuthToken(token);
            setAdminUser(username);
          }}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col lab-canvas text-slate-900 dark:text-slate-100">
        {/* Sticky Glassmorphic 3-Zone Top Bar */}
        <header className="sticky top-0 z-30 glass-nav px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Single-line Brand Wordmark */}
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            {t.appTitle}
          </span>

          {/* Zone 2: 5 Distinct Single-Line Navigation Buttons */}
          <nav className="hidden md:flex items-center gap-2 text-xs font-semibold">
            {navItems.map(([tabKey, label, Icon]) => {
              const active = activeTab === tabKey;
              return (
                <motion.button
                  key={tabKey}
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setActiveTab(tabKey)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "bg-blue-600 text-white border-blue-500 shadow-sm shadow-blue-600/25"
                      : "bg-white/65 dark:bg-slate-800/65 text-slate-700 dark:text-slate-200 border-slate-300/80 dark:border-slate-700/80 hover:bg-white dark:hover:bg-slate-800 hover:border-blue-400 dark:hover:border-blue-500"
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? "text-white" : "text-blue-600 dark:text-blue-400"}`} />
                  <span>{label}</span>
                </motion.button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary CTA Action */}
          <div className="shrink-0">
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                setBenchmarkSeed((s) => s + 1);
                setActiveTab("benchmark");
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 shadow-sm shadow-blue-600/20 rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {t.ctaRunBenchmark}
            </motion.button>
          </div>
        </header>

        {/* Mobile Glass Nav Strip */}
        <div className="md:hidden glass-nav px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {navItems.map(([tabKey, label, Icon]) => {
            const active = activeTab === tabKey;
            return (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-blue-600 text-white border-blue-500"
                    : "bg-white/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-300/80 dark:border-slate-700/80"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {label}
              </button>
            );
          })}
        </div>

        {/* Frosted Workspace Toolbar (Dataset, Upload, FA/EN, Theme) */}
        <div className="glass-subtle border-x-0 border-t-0 px-6 py-2.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="dataset-select"
              className="text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              {t.toolbar.dataset}:
            </label>
            <select
              id="dataset-select"
              value={selectedDatasetId}
              onChange={(e) => handleDatasetChange(e.target.value)}
              className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {lang === "fa" ? ds.nameFa : ds.nameEn}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300/80 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/70 rounded-lg hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              {t.toolbar.uploadDataset}
            </button>

            <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {activeDataset.documents.length} {t.toolbar.docsCount} ·{" "}
              {activeDataset.queries.length} {t.toolbar.queriesCount}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang((l) => (l === "fa" ? "en" : "fa"))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300/80 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/70 rounded-lg hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
            >
              <Languages className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              {t.toolbar.langSwitch}
            </button>
            <button
              type="button"
              onClick={() => setTheme((th) => (th === "light" ? "dark" : "light"))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300/80 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/70 rounded-lg hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
              aria-label="Toggle Theme"
            >
              {theme === "light" ? (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  {t.toolbar.themeDark}
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  {t.toolbar.themeLight}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthToken(null);
              }}
              title={adminUser}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-rose-300/70 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/40 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 whitespace-nowrap cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              {lang === "fa" ? "خروج" : "Logout"}
            </button>
          </div>
        </div>

        {/* Main Split Workspace */}
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6 items-start">
          {activeTab !== "guide" && (
            <ParameterSidebar
              lang={lang}
              config={config}
              queries={activeDataset.queries}
              activeQueryText={queryText}
              onConfigChange={setConfig}
              onSelectSampleQuery={handleSelectSampleQuery}
            />
          )}

          <div className="flex-1 min-w-0 w-full">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              >
                {activeTab === "lab" && (
                  <PipelineLabView
                    lang={lang}
                    queryText={queryText}
                    activeTopic={activeTopic}
                    onQueryChange={(val) => {
                      setQueryText(val);
                    }}
                    onRunPipeline={() => setBenchmarkSeed((s) => s + 1)}
                    trace={trace}
                    prseDocs={prseDocs}
                    baselineDocs={baselineDocs}
                    llmComparison={singleLLMState}
                    onRunLLMComparison={handleRunSingleLLMComparison}
                  />
                )}

                {activeTab === "benchmark" && (
                  <BenchmarkView
                    lang={lang}
                    benchmark={benchmark}
                    llmRunning={batchLLMLoading}
                    llmError={batchLLMError}
                    onRecomputeClassical={() => setBenchmarkSeed((s) => s + 1)}
                    onRunLLMBenchmark={handleRunBatchLLMBenchmark}
                  />
                )}

                {activeTab === "error" && (
                  <ErrorAnalysisView
                    lang={lang}
                    dataset={activeDataset}
                    index={invertedIndex}
                    config={config}
                    onInspectQuery={(qid, text) => {
                      setActiveQid(qid);
                      setQueryText(text);
                      setActiveTab("lab");
                    }}
                  />
                )}

                {activeTab === "export" && (
                  <ExportHubView
                    lang={lang}
                    config={config}
                    benchmark={benchmark}
                    datasetName={
                      lang === "fa" ? activeDataset.nameFa : activeDataset.nameEn
                    }
                  />
                )}

                {activeTab === "guide" && (
                  <UserGuideView
                    lang={lang}
                    onNavigate={(targetTab) => setActiveTab(targetTab)}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>

        <DatasetUploadModal
          open={uploadOpen}
          lang={lang}
          onClose={() => setUploadOpen(false)}
          onImport={handleImportDataset}
        />

        {/* Circular Bottom-Left Conversational Scientific PRSE Ai Assistant */}
        <AIAssistantWidget
          lang={lang}
          contextSummary={assistantContextSummary}
          authToken={authToken}
        />
      </div>
    </MotionConfig>
  );
}
