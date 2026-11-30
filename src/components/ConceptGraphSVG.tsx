import React, { useMemo, useState } from "react";
import { ConceptCandidate, Language, PRSETrace } from "../types/prse";
import { getT } from "../i18n/translations";

interface ConceptGraphSVGProps {
  trace: PRSETrace;
  lang: Language;
}

interface PositionedNode {
  id: string;
  label: string;
  kind: "query" | "selected" | "pruned";
  x: number;
  y: number;
  candidate?: ConceptCandidate;
}

export const ConceptGraphSVG: React.FC<ConceptGraphSVGProps> = ({ trace, lang }) => {
  const t = getT(lang);
  const [activeNode, setActiveNode] = useState<PositionedNode | null>(null);

  const { nodes, links, height } = useMemo(() => {
    const queryTokens = trace.q1.tokens.slice(0, 6);
    const allCandidates = [
      ...trace.q3.selectedConcepts,
      ...trace.q3.prunedConcepts.slice(0, 8),
    ];

    const qCount = Math.max(1, queryTokens.length);
    const cCount = Math.max(1, allCandidates.length);
    const computedHeight = Math.max(320, Math.max(qCount * 64, cCount * 42) + 48);

    const qNodes: PositionedNode[] = queryTokens.map((tok, i) => ({
      id: `q_${tok}`,
      label: tok,
      kind: "query",
      x: 150,
      y: ((i + 1) * computedHeight) / (qCount + 1),
    }));

    const selectedList = trace.q3.selectedConcepts;
    const prunedList = trace.q3.prunedConcepts.slice(0, 8);
    const orderedCands = [...selectedList, ...prunedList];

    const cNodes: PositionedNode[] = orderedCands.map((cand, i) => ({
      id: cand.id,
      label: cand.term,
      kind: cand.selected ? "selected" : "pruned",
      x: cand.selected ? 520 : 620,
      y: ((i + 1) * computedHeight) / (orderedCands.length + 1),
      candidate: cand,
    }));

    const nodeLookup = new Map<string, PositionedNode>();
    for (const n of [...qNodes, ...cNodes]) {
      nodeLookup.set(n.id, n);
    }

    const edges = orderedCands
      .map((cand) => {
        const fromNode = nodeLookup.get(`q_${cand.linkedFromToken}`) ?? qNodes[0];
        const toNode = nodeLookup.get(cand.id);
        if (!fromNode || !toNode) return null;
        return {
          id: `${fromNode.id}->${toNode.id}`,
          from: fromNode,
          to: toNode,
          retained: cand.selected,
          strength: cand.similarityToQuery,
          source: cand.source,
        };
      })
      .filter((e): e is NonNullable<typeof e> => e !== null);

    return {
      nodes: [...qNodes, ...cNodes],
      links: edges,
      height: computedHeight,
    };
  }, [trace]);

  const inspectedCandidate = activeNode?.candidate;

  return (
    <div className="glass-panel rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200/70 dark:border-slate-700/60">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          {t.lab.graphTitle}
        </h3>
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" />
            {t.lab.graphLegend.query}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block" />
            {t.lab.graphLegend.selected}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/70 inline-block" />
            {t.lab.graphLegend.pruned}
          </span>
        </div>
      </div>

      <div className="relative mt-3 overflow-x-auto" dir="ltr">
        <svg
          viewBox={`0 0 780 ${height}`}
          className="w-full min-w-[600px] h-auto select-none"
          role="img"
          aria-label={t.lab.graphTitle}
        >
          {/* Column subtle guide labels */}
          <text
            x="150"
            y="20"
            textAnchor="middle"
            className="fill-slate-400 dark:fill-slate-500 text-[11px] font-mono"
          >
            Q1: Query Tokens
          </text>
          <text
            x="520"
            y="20"
            textAnchor="middle"
            className="fill-slate-400 dark:fill-slate-500 text-[11px] font-mono"
          >
            Q3: Retained Concepts
          </text>
          <text
            x="645"
            y="20"
            textAnchor="middle"
            className="fill-slate-400 dark:fill-slate-500 text-[11px] font-mono"
          >
            Pruned Noise
          </text>

          {/* Edges */}
          {links.map((edge) => {
            const cx1 = (edge.from.x + edge.to.x) / 2;
            const pathD = `M ${edge.from.x + 56} ${edge.from.y} C ${cx1} ${edge.from.y}, ${cx1} ${edge.to.y}, ${edge.to.x - 62} ${edge.to.y}`;
            return (
              <g key={edge.id}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={edge.retained ? "#059669" : "#d97706"}
                  strokeOpacity={edge.retained ? 0.65 : 0.4}
                  strokeWidth={edge.retained ? Math.max(1.5, edge.strength * 3) : 1.25}
                  strokeDasharray={edge.retained ? undefined : "4 4"}
                />
                {edge.retained && (
                  <text
                    x={cx1}
                    y={(edge.from.y + edge.to.y) / 2 - 4}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                  >
                    {edge.strength.toFixed(2)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {nodes.map((node) => {
            const isActive = activeNode?.id === node.id;
            const boxWidth = node.kind === "query" ? 116 : 138;
            const fillClass =
              node.kind === "query"
                ? "fill-blue-50 dark:fill-blue-950/60 stroke-blue-600 dark:stroke-blue-400"
                : node.kind === "selected"
                ? "fill-emerald-50 dark:fill-emerald-950/50 stroke-emerald-600 dark:stroke-emerald-400"
                : "fill-amber-50/70 dark:fill-amber-950/30 stroke-amber-500/70 dark:stroke-amber-400/60";

            const textClass =
              node.kind === "query"
                ? "fill-blue-900 dark:fill-blue-100"
                : node.kind === "selected"
                ? "fill-emerald-900 dark:fill-emerald-100"
                : "fill-amber-900/75 dark:fill-amber-200/75";

            return (
              <g
                key={node.id}
                className="cursor-pointer transition-opacity"
                onClick={() => setActiveNode(node)}
                onMouseEnter={() => setActiveNode(node)}
              >
                <rect
                  x={node.x - boxWidth / 2}
                  y={node.y - 14}
                  width={boxWidth}
                  height={28}
                  rx={6}
                  strokeWidth={isActive ? 2 : 1.2}
                  strokeDasharray={node.kind === "pruned" ? "3 2" : undefined}
                  className={fillClass}
                />
                <text
                  x={node.x}
                  y={node.y + 4}
                  textAnchor="middle"
                  className={`text-[11px] font-medium ${textClass}`}
                >
                  {node.label.length > 18
                    ? `${node.label.slice(0, 16)}…`
                    : node.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Node Inspection Strip */}
      <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs flex flex-wrap items-center justify-between gap-3">
        {inspectedCandidate ? (
          <>
            <div className="flex flex-wrap items-center gap-3 text-slate-700 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-white">
                {inspectedCandidate.term}
              </span>
              <span aria-hidden="true">·</span>
              <span>{inspectedCandidate.contextDomain}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{inspectedCandidate.source}</span>
              {!inspectedCandidate.selected && inspectedCandidate.pruneReason && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 dark:text-amber-400 font-medium">
                    {t.lab.pruneReasons[inspectedCandidate.pruneReason]}
                  </span>
                </>
              )}
            </div>
            <div className="flex items-center gap-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
              <span>Sim: {inspectedCandidate.similarityToQuery.toFixed(3)}</span>
              <span>Imp: {inspectedCandidate.importance.toFixed(3)}</span>
              <span>Drift: {inspectedCandidate.driftRisk.toFixed(2)}</span>
            </div>
          </>
        ) : (
          <span className="text-slate-500 dark:text-slate-400">
            {lang === "fa"
              ? "برای مشاهده امتیاز معنایی، منبع و دلیل حذف یا انتخاب، روی هر گره کلیک یا هاور کنید."
              : "Hover or click any concept node to inspect semantic similarity, importance, domain, and drift score."}
          </span>
        )}
      </div>
    </div>
  );
};
