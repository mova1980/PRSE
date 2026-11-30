import {
  DocumentItem,
  EvalMetrics,
  QrelsMap,
  RankedDoc,
  StatisticalComparison,
  WeightedTerm,
  BaselineMethodId,
} from "../types/prse";

const EN_STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "for", "from",
  "has", "have", "in", "into", "is", "it", "its", "of", "on", "or", "such",
  "that", "the", "their", "then", "there", "these", "they", "this", "to",
  "was", "were", "will", "with", "without", "how", "what", "when", "where",
  "which", "who", "why", "via", "using", "based", "after", "during", "between",
]);

const FA_STOPWORDS = new Set([
  "و", "در", "به", "از", "که", "این", "را", "با", "برای", "است", "یک",
  "های", "ها", "تا", "بر", "شد", "شده", "می", "شود", "یا", "اما",
  "اگر", "آن", "هم", "نیز", "هر", "چند", "پس", "پیش", "روی", "دارد", "دارند",
  "کند", "کنند", "کرد", "بود", "باشد", "خود", "بین", "توسط", "بدون", "مورد",
  "درباره", "همچون", "براساس", "جهت", "هنگام", "سپس", "چرا", "چگونه",
]);

/**
 * Lightweight morphological normalizer (no heavy NLP dependency) used as a
 * secondary lookup fallback for Persian/English plural and affix variants.
 */
export function lightStemToken(token: string): string {
  if (!token || token.length <= 3) return token;
  if (/[\u0600-\u06FF]/.test(token)) {
    const faSuffixes = ["های", "ها", "ترین", "تر", "ات", "ان"];
    for (const suf of faSuffixes) {
      if (token.endsWith(suf) && token.length - suf.length >= 3) {
        return token.slice(0, -suf.length);
      }
    }
    return token;
  }
  if (token.endsWith("ies") && token.length > 5) return `${token.slice(0, -3)}y`;
  if (token.endsWith("ing") && token.length > 6) return token.slice(0, -3);
  if (token.endsWith("ed") && token.length > 5) return token.slice(0, -2);
  if (token.endsWith("s") && !token.endsWith("ss") && token.length > 4) {
    return token.slice(0, -1);
  }
  return token;
}

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/\u200c/g, " ") // replace ZWNJ with space for clean tokenization
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[ًٌٍَُِّْ]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenizeWithStopInfo(text: string): {
  normalized: string;
  rawTokens: string[];
  tokens: string[];
  stopwordsRemoved: string[];
} {
  const normalized = normalizeText(text);
  const rawTokens = normalized ? normalized.split(" ").filter(Boolean) : [];
  const tokens: string[] = [];
  const stopwordsRemoved: string[] = [];

  for (const tok of rawTokens) {
    if (tok.length <= 1 && !/^\d+$/.test(tok)) {
      stopwordsRemoved.push(tok);
      continue;
    }
    if (EN_STOPWORDS.has(tok) || FA_STOPWORDS.has(tok)) {
      stopwordsRemoved.push(tok);
    } else {
      tokens.push(tok);
    }
  }
  return { normalized, rawTokens, tokens, stopwordsRemoved };
}

export interface InvertedIndex {
  docs: DocumentItem[];
  docMap: Map<string, DocumentItem>;
  docLengths: Map<string, number>;
  avgDocLength: number;
  docTermFreqs: Map<string, Map<string, number>>;
  df: Map<string, number>;
  idf: Map<string, number>;
  postings: Map<string, Array<{ docId: string; tf: number }>>;
  cooccurrence: Map<string, Map<string, number>>;
}

export function buildInvertedIndex(docs: DocumentItem[]): InvertedIndex {
  const docMap = new Map<string, DocumentItem>();
  const docLengths = new Map<string, number>();
  const docTermFreqs = new Map<string, Map<string, number>>();
  const df = new Map<string, number>();
  const postings = new Map<string, Array<{ docId: string; tf: number }>>();
  const cooccurrence = new Map<string, Map<string, number>>();

  let totalLength = 0;
  const WINDOW_SIZE = 14;

  for (const doc of docs) {
    docMap.set(doc.id, doc);
    const { tokens } = tokenizeWithStopInfo(`${doc.title} ${doc.title} ${doc.text}`);
    docLengths.set(doc.id, tokens.length);
    totalLength += tokens.length;

    const tfMap = new Map<string, number>();
    for (const tok of tokens) {
      tfMap.set(tok, (tfMap.get(tok) ?? 0) + 1);
    }
    docTermFreqs.set(doc.id, tfMap);

    const uniqueTerms = Array.from(tfMap.keys());
    for (const term of uniqueTerms) {
      df.set(term, (df.get(term) ?? 0) + 1);
      const list = postings.get(term) ?? [];
      list.push({ docId: doc.id, tf: tfMap.get(term) ?? 0 });
      postings.set(term, list);
    }

    // Bounded sliding-window co-occurrence (deduplicated per doc) avoids O(V^2) blowup on large docs
    const seenPairs = new Set<string>();
    for (let i = 0; i < tokens.length; i++) {
      const a = tokens[i];
      const end = Math.min(tokens.length, i + WINDOW_SIZE);
      for (let j = i + 1; j < end; j++) {
        const b = tokens[j];
        if (a === b) continue;
        const pairKey = a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);

        let mapA = cooccurrence.get(a);
        if (!mapA) {
          mapA = new Map<string, number>();
          cooccurrence.set(a, mapA);
        }
        mapA.set(b, (mapA.get(b) ?? 0) + 1);

        let mapB = cooccurrence.get(b);
        if (!mapB) {
          mapB = new Map<string, number>();
          cooccurrence.set(b, mapB);
        }
        mapB.set(a, (mapB.get(a) ?? 0) + 1);
      }
    }
  }

  const N = Math.max(1, docs.length);
  const idf = new Map<string, number>();
  for (const [term, freq] of df.entries()) {
    // Robertson-Sparck Jones BM25 IDF (non-negative smoothed)
    const val = Math.log(1 + (N - freq + 0.5) / (freq + 0.5));
    idf.set(term, val);
  }

  return {
    docs,
    docMap,
    docLengths,
    avgDocLength: totalLength / Math.max(1, docs.length),
    docTermFreqs,
    df,
    idf,
    postings,
    cooccurrence,
  };
}

export function scoreBM25(
  index: InvertedIndex,
  weightedTerms: WeightedTerm[],
  k1 = 1.2,
  b = 0.75,
  qrelsForQuery?: Record<string, number>,
  baselineRankMap?: Map<string, number>
): RankedDoc[] {
  const scores = new Map<string, number>();
  const matchedMap = new Map<string, Set<string>>();

  for (const doc of index.docs) {
    scores.set(doc.id, 0);
    matchedMap.set(doc.id, new Set());
  }

  for (const wt of weightedTerms) {
    if (wt.weight <= 0) continue;
    const term = normalizeText(wt.term);
    if (!term) continue;
    // Handle multi-word phrases gracefully by summing constituent tokens
    const subTokens = term.split(" ").filter(Boolean);
    const perTokenWeight = wt.weight / Math.max(1, subTokens.length);

    for (const subTok of subTokens) {
      const idfVal = index.idf.get(subTok) ?? 0;
      if (idfVal <= 0) continue;
      const list = index.postings.get(subTok) ?? [];
      for (const { docId, tf } of list) {
        const dl = index.docLengths.get(docId) ?? index.avgDocLength;
        const norm = 1 - b + b * (dl / Math.max(1, index.avgDocLength));
        const bm25TermScore =
          idfVal * ((tf * (k1 + 1)) / (tf + k1 * norm));
        scores.set(docId, (scores.get(docId) ?? 0) + perTokenWeight * bm25TermScore);
        matchedMap.get(docId)?.add(subTok);
      }
    }
  }

  const sorted = Array.from(scores.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return a[0].localeCompare(b[0]);
  });

  return sorted.map(([docId, score], idx) => {
    const doc = index.docMap.get(docId)!;
    const rank = idx + 1;
    const baselineRank = baselineRankMap?.get(docId);
    return {
      docId,
      title: doc.title,
      text: doc.text,
      domain: doc.domain,
      score: Math.round(score * 10000) / 10000,
      rank,
      relevanceGrade: qrelsForQuery?.[docId] ?? 0,
      matchedTerms: Array.from(matchedMap.get(docId) ?? []),
      baselineRank,
      rankDelta: baselineRank !== undefined ? baselineRank - rank : undefined,
    };
  });
}

export function applyRM3Expansion(
  index: InvertedIndex,
  baseTerms: WeightedTerm[],
  initialRanked: RankedDoc[],
  fbDocs = 5,
  fbTerms = 8,
  origWeight = 0.6
): { combinedTerms: WeightedTerm[]; addedTerms: WeightedTerm[] } {
  const topDocs = initialRanked.slice(0, Math.min(fbDocs, initialRanked.length)).filter((d) => d.score > 0);
  if (topDocs.length === 0) {
    return { combinedTerms: baseTerms, addedTerms: [] };
  }

  // Softmax over top-k retrieval scores for P(Q|D)
  const maxS = Math.max(...topDocs.map((d) => d.score));
  const expScores = topDocs.map((d) => Math.exp(Math.min(10, d.score - maxS)));
  const sumExp = expScores.reduce((a, b) => a + b, 0) || 1;
  const docProbs = expScores.map((e) => e / sumExp);

  const feedbackDist = new Map<string, number>();
  topDocs.forEach((d, idx) => {
    const tfMap = index.docTermFreqs.get(d.docId);
    const dl = Math.max(1, index.docLengths.get(d.docId) ?? 1);
    if (!tfMap) return;
    for (const [term, tf] of tfMap.entries()) {
      const idfVal = index.idf.get(term) ?? 0;
      const contrib = (tf / dl) * docProbs[idx] * Math.max(0.2, idfVal);
      feedbackDist.set(term, (feedbackDist.get(term) ?? 0) + contrib);
    }
  });

  // Normalize feedback distribution & select top fbTerms
  const sortedFb = Array.from(feedbackDist.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, fbTerms);
  const fbNorm = sortedFb.reduce((acc, [, v]) => acc + v, 0) || 1;

  const baseNorm = baseTerms.reduce((acc, t) => acc + t.weight, 0) || 1;
  const merged = new Map<string, WeightedTerm>();

  for (const bt of baseTerms) {
    const key = normalizeText(bt.term);
    merged.set(key, {
      term: bt.term,
      weight: (bt.weight / baseNorm) * origWeight * baseNorm,
      isOriginal: bt.isOriginal,
      source: bt.source,
    });
  }

  const addedTerms: WeightedTerm[] = [];
  for (const [term, rawW] of sortedFb) {
    const rmWeight = (rawW / fbNorm) * (1 - origWeight) * baseNorm;
    const existing = merged.get(term);
    if (existing) {
      existing.weight = Math.round((existing.weight + rmWeight) * 1000) / 1000;
    } else {
      const item: WeightedTerm = {
        term,
        weight: Math.round(rmWeight * 1000) / 1000,
        isOriginal: false,
        source: "RM3",
      };
      merged.set(term, item);
      addedTerms.push(item);
    }
  }

  return {
    combinedTerms: Array.from(merged.values()),
    addedTerms,
  };
}

export function applyRocchioExpansion(
  index: InvertedIndex,
  baseTerms: WeightedTerm[],
  initialRanked: RankedDoc[],
  fbDocs = 5,
  fbTerms = 8,
  alpha = 1.0,
  beta = 0.65
): { combinedTerms: WeightedTerm[]; addedTerms: WeightedTerm[] } {
  const topDocs = initialRanked.slice(0, Math.min(fbDocs, initialRanked.length)).filter((d) => d.score > 0);
  if (topDocs.length === 0) {
    return { combinedTerms: baseTerms, addedTerms: [] };
  }

  const centroid = new Map<string, number>();
  for (const d of topDocs) {
    const tfMap = index.docTermFreqs.get(d.docId);
    const dl = Math.max(1, index.docLengths.get(d.docId) ?? 1);
    if (!tfMap) continue;
    for (const [term, tf] of tfMap.entries()) {
      const tfidf = (1 + Math.log(tf)) * (index.idf.get(term) ?? 0) / Math.sqrt(dl);
      centroid.set(term, (centroid.get(term) ?? 0) + tfidf / topDocs.length);
    }
  }

  const sortedCentroid = Array.from(centroid.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, fbTerms);
  const maxC = sortedCentroid[0]?.[1] || 1;

  const merged = new Map<string, WeightedTerm>();
  for (const bt of baseTerms) {
    const key = normalizeText(bt.term);
    merged.set(key, {
      term: bt.term,
      weight: Math.round(bt.weight * alpha * 1000) / 1000,
      isOriginal: bt.isOriginal,
      source: bt.source,
    });
  }

  const addedTerms: WeightedTerm[] = [];
  for (const [term, score] of sortedCentroid) {
    const rocWeight = Math.round((score / maxC) * beta * 1000) / 1000;
    const existing = merged.get(term);
    if (existing) {
      existing.weight = Math.round((existing.weight + rocWeight) * 1000) / 1000;
    } else {
      const item: WeightedTerm = {
        term,
        weight: rocWeight,
        isOriginal: false,
        source: "Rocchio",
      };
      merged.set(term, item);
      addedTerms.push(item);
    }
  }

  return {
    combinedTerms: Array.from(merged.values()),
    addedTerms,
  };
}

export function computeQueryMetrics(
  ranked: RankedDoc[],
  qrelsForQuery: Record<string, number> | undefined
): EvalMetrics {
  const relEntries = Object.entries(qrelsForQuery ?? {}).filter(([, g]) => g > 0);
  const totalRel = relEntries.length;
  if (totalRel === 0) {
    return { p10: 0, r100: 0, map: 0, ndcg10: 0, mrr: 0, err: 0, success10: 0 };
  }

  const top10 = ranked.slice(0, 10);
  const top100 = ranked.slice(0, 100);

  // Precision@10 & Success@10
  const relIn10 = top10.filter((d) => (qrelsForQuery?.[d.docId] ?? 0) > 0).length;
  const p10 = relIn10 / 10;
  const success10 = relIn10 > 0 ? 1 : 0;

  // Recall@100
  const relIn100 = top100.filter((d) => (qrelsForQuery?.[d.docId] ?? 0) > 0).length;
  const r100 = relIn100 / totalRel;

  // MRR
  const firstRelIdx = ranked.findIndex((d) => (qrelsForQuery?.[d.docId] ?? 0) > 0);
  const mrr = firstRelIdx >= 0 ? 1 / (firstRelIdx + 1) : 0;

  // MAP
  let relSeen = 0;
  let sumPrec = 0;
  for (let i = 0; i < ranked.length; i++) {
    if ((qrelsForQuery?.[ranked[i].docId] ?? 0) > 0) {
      relSeen++;
      sumPrec += relSeen / (i + 1);
    }
  }
  const map = sumPrec / totalRel;

  // nDCG@10
  const dcg10 = top10.reduce((acc, d, idx) => {
    const g = qrelsForQuery?.[d.docId] ?? 0;
    if (g <= 0) return acc;
    return acc + (Math.pow(2, g) - 1) / Math.log2(idx + 2);
  }, 0);

  const idealGrades = relEntries
    .map(([, g]) => g)
    .sort((a, b) => b - a)
    .slice(0, 10);
  const idcg10 = idealGrades.reduce(
    (acc, g, idx) => acc + (Math.pow(2, g) - 1) / Math.log2(idx + 2),
    0
  );
  const ndcg10 = idcg10 > 0 ? dcg10 / idcg10 : 0;

  // ERR@10
  const maxGrade = Math.max(2, ...relEntries.map(([, g]) => g));
  let pNotSatisfied = 1.0;
  let err = 0;
  for (let i = 0; i < top10.length; i++) {
    const g = qrelsForQuery?.[top10[i].docId] ?? 0;
    const R = g > 0 ? (Math.pow(2, g) - 1) / Math.pow(2, maxGrade) : 0;
    err += pNotSatisfied * (R / (i + 1));
    pNotSatisfied *= 1 - R;
  }

  return { p10, r100, map, ndcg10, mrr, err, success10 };
}

export function averageMetrics(list: EvalMetrics[]): EvalMetrics {
  const n = Math.max(1, list.length);
  return {
    p10: list.reduce((a, m) => a + m.p10, 0) / n,
    r100: list.reduce((a, m) => a + m.r100, 0) / n,
    map: list.reduce((a, m) => a + m.map, 0) / n,
    ndcg10: list.reduce((a, m) => a + m.ndcg10, 0) / n,
    mrr: list.reduce((a, m) => a + m.mrr, 0) / n,
    err: list.reduce((a, m) => a + m.err, 0) / n,
    success10: list.reduce((a, m) => a + m.success10, 0) / n,
  };
}

// --- Statistical Significance Mathematics (Paired t-test & Wilcoxon Signed-Rank) ---

function logGamma(z: number): number {
  const p = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  z -= 1;
  let x = 0.99999999999980993;
  for (let i = 0; i < p.length; i++) {
    x += p[i] / (z + i + 1);
  }
  const t = z + p.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 120;
  const EPS = 3e-7;
  const FPMIN = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

function regularizedIncompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(a, b, x)) / a;
  }
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

function twoTailedStudentTPValue(tAbs: number, df: number): number {
  if (df <= 0 || !Number.isFinite(tAbs)) return 1;
  if (tAbs === 0) return 1;
  const x = df / (df + tAbs * tAbs);
  return Math.min(1, Math.max(0, regularizedIncompleteBeta(df / 2, 0.5, x)));
}

function normalCDF(z: number): number {
  // Abramowitz & Stegun approximation
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p =
    d *
    t *
    (0.3193815 +
      t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

export function computeStatisticalComparison(
  baselineMethod: BaselineMethodId,
  proposedMethod: BaselineMethodId,
  metric: keyof EvalMetrics,
  baselineVec: number[],
  proposedVec: number[]
): StatisticalComparison {
  const n = Math.min(baselineVec.length, proposedVec.length);
  const diffs: number[] = [];
  for (let i = 0; i < n; i++) {
    diffs.push(proposedVec[i] - baselineVec[i]);
  }

  const baselineMean =
    baselineVec.slice(0, n).reduce((a, b) => a + b, 0) / Math.max(1, n);
  const proposedMean =
    proposedVec.slice(0, n).reduce((a, b) => a + b, 0) / Math.max(1, n);
  const meanDiff = diffs.reduce((a, b) => a + b, 0) / Math.max(1, n);

  const variance =
    n > 1
      ? diffs.reduce((acc, d) => acc + (d - meanDiff) ** 2, 0) / (n - 1)
      : 0;
  const sd = Math.sqrt(variance);
  const se = sd / Math.sqrt(Math.max(1, n));

  const tStat = se > 1e-12 ? meanDiff / se : 0;
  const pValueT = se > 1e-12 ? twoTailedStudentTPValue(Math.abs(tStat), n - 1) : 1;
  const cohensD = sd > 1e-12 ? meanDiff / sd : 0;

  // Approximate 95% CI using t_{0.025, n-1} ~ 2.09 for typical n=12..20
  const tCrit = n <= 10 ? 2.262 : n <= 16 ? 2.131 : 2.045;
  const ci95Low = meanDiff - tCrit * se;
  const ci95High = meanDiff + tCrit * se;

  // Wilcoxon Signed-Rank Test on non-zero differences
  const nonZero = diffs
    .map((d) => ({ diff: d, abs: Math.abs(d) }))
    .filter((item) => item.abs > 1e-9)
    .sort((a, b) => a.abs - b.abs);

  let wPos = 0;
  let wNeg = 0;
  let tieCorrection = 0;
  let i = 0;
  while (i < nonZero.length) {
    let j = i;
    while (j + 1 < nonZero.length && Math.abs(nonZero[j + 1].abs - nonZero[i].abs) < 1e-9) {
      j++;
    }
    const avgRank = (i + 1 + (j + 1)) / 2;
    const count = j - i + 1;
    if (count > 1) {
      tieCorrection += count * count * count - count;
    }
    for (let k = i; k <= j; k++) {
      if (nonZero[k].diff > 0) wPos += avgRank;
      else wNeg += avgRank;
    }
    i = j + 1;
  }

  const nw = nonZero.length;
  const wilcoxonW = Math.min(wPos, wNeg);
  let pValueWilcoxon = 1;
  if (nw >= 5) {
    const meanW = (nw * (nw + 1)) / 4;
    const varW =
      (nw * (nw + 1) * (2 * nw + 1)) / 24 - tieCorrection / 48;
    const z = varW > 0 ? (Math.abs(wilcoxonW - meanW) - 0.5) / Math.sqrt(varW) : 0;
    pValueWilcoxon = Math.min(1, Math.max(0, 2 * (1 - normalCDF(Math.max(0, z)))));
  }

  const deltaPct =
    baselineMean > 1e-9 ? ((proposedMean - baselineMean) / baselineMean) * 100 : 0;

  return {
    baselineMethod,
    proposedMethod,
    metric,
    baselineMean,
    proposedMean,
    deltaPct,
    tStat,
    pValueT,
    wilcoxonW,
    pValueWilcoxon,
    cohensD,
    ci95Low,
    ci95High,
    significant: pValueT < 0.05 || pValueWilcoxon < 0.05,
  };
}
