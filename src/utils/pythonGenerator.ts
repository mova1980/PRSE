import { MethodEvalResult, PRSEConfig, StatisticalComparison } from "../types/prse";

export const PIP_INSTALL_COMMAND =
  "pip install nltk spacy python-terrier pyserini pytrec-eval";

export function generateQueryAnalyzerPy(): string {
  return `"""
query_analyzer.py - Stage 1: Query Analysis (Q0 -> Q1)
PRSE (Pre-Retrieval Semantic Enrichment) Framework

Handles text preprocessing, tokenization, bilingual (EN/FA) stop-word removal,
and keyword extraction with optional NLTK/spaCy integration and built-in fallback.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

logger = logging.getLogger("PRSE.Stage1.QueryAnalyzer")

try:
    import nltk  # type: ignore
    from nltk.corpus import stopwords as nltk_stopwords  # type: ignore
    from nltk.tokenize import word_tokenize  # type: ignore

    _HAS_NLTK = True
except Exception:
    _HAS_NLTK = False

try:
    import spacy  # type: ignore

    _HAS_SPACY = True
except Exception:
    _HAS_SPACY = False


@dataclass
class QueryAnalysisResult:
    """Structured output Q1 produced by Stage 1."""

    raw_query: str
    normalized: str
    tokens: List[str]
    stopwords_removed: List[str]
    keywords: List[Tuple[str, float]] = field(default_factory=list)
    initial_representation: str = ""


class QueryAnalyzer:
    """Stage 1: Cleans raw user query Q0 into structured representation Q1."""

    EN_STOPWORDS = {
        "a", "an", "and", "are", "as", "at", "be", "but", "by", "for", "from",
        "has", "have", "in", "into", "is", "it", "its", "of", "on", "or",
        "that", "the", "their", "then", "there", "these", "they", "this",
        "to", "was", "were", "will", "with", "without", "how", "what", "via",
    }

    FA_STOPWORDS = {
        "و", "در", "به", "از", "که", "این", "را", "با", "برای", "است", "یک",
        "های", "ها", "تا", "بر", "شد", "شده", "می", "شود", "یا", "اما",
        "اگر", "آن", "هم", "نیز", "هر", "چند", "پس", "پیش", "روی", "دارد",
        "بود", "باشد", "خود", "بین", "توسط", "بدون", "مورد", "درباره",
    }

    def __init__(self, use_spacy: bool = False, spacy_model: str = "en_core_web_sm") -> None:
        self._nlp = None
        self._stopwords = set(self.EN_STOPWORDS) | set(self.FA_STOPWORDS)

        if _HAS_NLTK:
            try:
                self._stopwords |= set(nltk_stopwords.words("english"))
            except Exception as exc:
                logger.debug("NLTK stopwords corpus unavailable, using built-in set: %s", exc)

        if use_spacy and _HAS_SPACY:
            try:
                self._nlp = spacy.load(spacy_model)
            except Exception as exc:
                logger.warning("Failed loading spaCy model '%s': %s. Using lightweight fallback.", spacy_model, exc)

    @staticmethod
    def normalize_text(text: str) -> str:
        """Normalizes Persian/Arabic characters, diacritics, punctuation, and casing."""
        cleaned = (
            text.lower()
            .replace("\\u200c", " ")
            .replace("ي", "ی")
            .replace("ك", "ک")
        )
        cleaned = re.sub(r"[ًٌٍَُِّْ]", "", cleaned)
        cleaned = re.sub(r"[^\\w\\s-]", " ", cleaned)
        cleaned = cleaned.replace("-", " ")
        return re.sub(r"\\s+", " ", cleaned).strip()

    def _tokenize(self, normalized: str) -> List[str]:
        if self._nlp is not None:
            try:
                return [t.text for t in self._nlp(normalized) if t.text.strip()]
            except Exception as exc:
                logger.debug("spaCy tokenization failed, falling back to regex: %s", exc)

        if _HAS_NLTK:
            try:
                return word_tokenize(normalized)
            except Exception:
                pass

        return [tok for tok in normalized.split(" ") if tok]

    def run(
        self,
        raw_query: str,
        idf_lookup: Optional[Dict[str, float]] = None,
    ) -> QueryAnalysisResult:
        """Executes Stage 1 Query Analysis safely with structured logging."""
        try:
            if not isinstance(raw_query, str) or not raw_query.strip():
                raise ValueError("Input raw_query is empty or non-string.")

            normalized = self.normalize_text(raw_query)
            raw_tokens = self._tokenize(normalized)

            tokens: List[str] = []
            removed: List[str] = []
            for tok in raw_tokens:
                if len(tok) <= 1 and not tok.isdigit():
                    removed.append(tok)
                    continue
                if tok in self._stopwords:
                    removed.append(tok)
                else:
                    tokens.append(tok)

            unique_tokens = list(dict.fromkeys(tokens))
            keywords = sorted(
                [(tok, round(float((idf_lookup or {}).get(tok, 1.25)), 4)) for tok in unique_tokens],
                key=lambda item: item[1],
                reverse=True,
            )

            result = QueryAnalysisResult(
                raw_query=raw_query,
                normalized=normalized,
                tokens=unique_tokens,
                stopwords_removed=removed,
                keywords=keywords,
                initial_representation=" ".join(unique_tokens),
            )
            logger.info("[Stage 1 | Q1] tokens=%s removed=%s", result.tokens, result.stopwords_removed)
            return result

        except Exception as exc:
            logger.error("[Stage 1 | Q1] Error analyzing query '%s': %s", raw_query, exc)
            return QueryAnalysisResult(
                raw_query=str(raw_query or ""),
                normalized="",
                tokens=[],
                stopwords_removed=[],
                keywords=[],
                initial_representation="",
            )
`;
}

export function generateSemanticCompleterPy(): string {
  return `"""
semantic_completer.py - Stage 2: Semantic Completion (Q1 -> Q2)
PRSE (Pre-Retrieval Semantic Enrichment) Framework

Identifies core concepts and expands related concepts using WordNet,
lightweight domain/contextual knowledge, or optional custom embedding callbacks.
IMPORTANT: Does NOT directly append terms to the query string; emits a rich
probabilistic semantic representation (Q2).
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Callable, Dict, List, Optional

from query_analyzer import QueryAnalysisResult

logger = logging.getLogger("PRSE.Stage2.SemanticCompleter")

try:
    from nltk.corpus import wordnet as wn  # type: ignore

    _HAS_WORDNET = True
except Exception:
    _HAS_WORDNET = False


@dataclass
class ConceptCandidate:
    """Candidate concept in Q2/Q3 semantic representation."""

    term: str
    source: str
    context_domain: str
    raw_score: float
    importance: float
    linked_from: str
    similarity_to_query: float = 0.0
    drift_risk: float = 0.0
    selected: bool = False
    prune_reason: Optional[str] = None


DEFAULT_CONCEPT_BANK: Dict[str, List[Dict]] = {
    "هوش": [
        {"term": "یادگیری ماشین", "domain": "پزشکی هوشمند", "strength": 0.91, "source": "contextual"},
        {"term": "شبکه عصبی", "domain": "پزشکی هوشمند", "strength": 0.87, "source": "background"},
        {"term": "بهره هوشی", "domain": "روانشناسی", "strength": 0.42, "source": "background"},
    ],
    "مصنوعی": [
        {"term": "یادگیری عمیق", "domain": "پزشکی هوشمند", "strength": 0.90, "source": "contextual"},
        {"term": "تشخیص بالینی", "domain": "پزشکی هوشمند", "strength": 0.88, "source": "contextual"},
    ],
    "پزشکی": [
        {"term": "تصویربرداری پزشکی", "domain": "پزشکی هوشمند", "strength": 0.92, "source": "contextual"},
        {"term": "رادیولوژی", "domain": "پزشکی هوشمند", "strength": 0.89, "source": "contextual"},
        {"term": "پزشکی دقیق", "domain": "پزشکی هوشمند", "strength": 0.85, "source": "background"},
    ],
    "cardiac": [
        {"term": "myocardial", "domain": "Clinical Medicine", "strength": 0.91, "source": "contextual"},
        {"term": "resuscitation", "domain": "Clinical Medicine", "strength": 0.89, "source": "background"},
    ],
    "hypothermia": [
        {"term": "therapeutic cooling", "domain": "Clinical Medicine", "strength": 0.94, "source": "contextual"},
        {"term": "neuroprotection", "domain": "Clinical Medicine", "strength": 0.84, "source": "background"},
    ],
}


class SemanticCompleter:
    """Stage 2: Builds rich probabilistic semantic representation Q2 without string concatenation."""

    def __init__(
        self,
        knowledge_source: Optional[Dict[str, List[Dict]]] = None,
        embedding_provider: Optional[Callable[[List[str]], List[ConceptCandidate]]] = None,
    ) -> None:
        self.knowledge_source = knowledge_source or DEFAULT_CONCEPT_BANK
        self.embedding_provider = embedding_provider

    def _wordnet_candidates(self, token: str) -> List[ConceptCandidate]:
        results: List[ConceptCandidate] = []
        if not _HAS_WORDNET:
            return results
        try:
            synsets = wn.synsets(token)[:2]
            for syn in synsets:
                domain = syn.lexname().split(".")[-1].replace("_", " ").title()
                for lemma in syn.lemma_names()[:3]:
                    clean = lemma.replace("_", " ").lower()
                    if clean != token and len(clean) > 2:
                        results.append(
                            ConceptCandidate(
                                term=clean,
                                source="wordnet",
                                context_domain=domain,
                                raw_score=0.72,
                                importance=0.70,
                                linked_from=token,
                            )
                        )
        except Exception as exc:
            logger.debug("WordNet lookup skipped for '%s': %s", token, exc)
        return results

    def run(
        self,
        q1: QueryAnalysisResult,
        ablation_mode: str = "full",
    ) -> List[ConceptCandidate]:
        """Generates Q2 candidate concepts while keeping raw query untouched."""
        try:
            if ablation_mode == "selection_only" or not q1.tokens:
                logger.info("[Stage 2 | Q2] Skipped or empty tokens (mode=%s)", ablation_mode)
                return []

            candidate_map: Dict[str, ConceptCandidate] = {}

            for tok in q1.tokens:
                # 1) Lightweight contextual & background concept bank
                for entry in self.knowledge_source.get(tok, []):
                    term = str(entry["term"]).strip().lower()
                    if not term or term in q1.tokens:
                        continue
                    score = float(entry.get("strength", 0.70))
                    cand = ConceptCandidate(
                        term=term,
                        source=str(entry.get("source", "contextual")),
                        context_domain=str(entry.get("domain", "General")),
                        raw_score=round(score, 4),
                        importance=round(min(0.98, 0.55 + score * 0.40), 4),
                        linked_from=tok,
                    )
                    if term not in candidate_map or score > candidate_map[term].raw_score:
                        candidate_map[term] = cand

                # 2) Lightweight WordNet lexical completion (if available)
                for wn_cand in self._wordnet_candidates(tok):
                    if wn_cand.term not in q1.tokens and wn_cand.term not in candidate_map:
                        candidate_map[wn_cand.term] = wn_cand

            # 3) Optional lightweight embedding plug-in (Model-Agnostic)
            if self.embedding_provider is not None:
                try:
                    for emb_cand in self.embedding_provider(q1.tokens):
                        if emb_cand.term not in q1.tokens and emb_cand.term not in candidate_map:
                            candidate_map[emb_cand.term] = emb_cand
                except Exception as exc:
                    logger.warning("Optional embedding provider failed: %s", exc)

            candidates = list(candidate_map.values())
            logger.info(
                "[Stage 2 | Q2] Generated %d candidate concepts: %s",
                len(candidates),
                [(c.term, c.raw_score, c.context_domain) for c in candidates],
            )
            return candidates

        except Exception as exc:
            logger.error("[Stage 2 | Q2] Semantic completion failed: %s", exc)
            return []
`;
}

export function generateSemanticSelectorPy(config: PRSEConfig): string {
  return `"""
semantic_selector.py - Stage 3: Semantic Selection (Q2 -> Q3)
PRSE (Pre-Retrieval Semantic Enrichment) Framework

Scores semantic importance, filters low-relevance noise & off-target query drift,
applies Maximal Marginal Relevance (MMR) diversity, and retains Top-K concepts.
"""

from __future__ import annotations

import logging
from collections import defaultdict
from typing import Dict, List, Tuple

from query_analyzer import QueryAnalysisResult
from semantic_completer import ConceptCandidate

logger = logging.getLogger("PRSE.Stage3.SemanticSelector")


class SemanticSelector:
    """Stage 3: Refines Q2 into noise-free, drift-guarded Q3 concepts."""

    def __init__(
        self,
        top_k: int = ${config.topK},
        min_relevance: float = ${config.minRelevance.toFixed(2)},
        diversity_lambda: float = ${config.diversityLambda.toFixed(2)},
    ) -> None:
        self.top_k = top_k
        self.min_relevance = min_relevance
        self.diversity_lambda = diversity_lambda

    def run(
        self,
        q1: QueryAnalysisResult,
        candidates: List[ConceptCandidate],
        ablation_mode: str = "full",
    ) -> Tuple[List[ConceptCandidate], List[ConceptCandidate]]:
        """Filters noise/query drift and returns (selected_concepts, pruned_concepts)."""
        try:
            if not candidates:
                return [], []

            # Infer primary semantic domain across query tokens for Query Drift detection
            domain_votes: Dict[str, float] = defaultdict(float)
            for cand in candidates:
                domain_votes[cand.context_domain] += cand.raw_score
            primary_domain = max(domain_votes.items(), key=lambda x: x[1])[0] if domain_votes else None

            for cand in candidates:
                drift = 0.08
                if len(q1.tokens) >= 2 and primary_domain and cand.context_domain != primary_domain:
                    drift = 0.72
                elif cand.raw_score < 0.55:
                    drift = 0.55
                cand.drift_risk = round(drift, 4)
                cand.similarity_to_query = round(
                    max(0.05, min(0.99, cand.raw_score * 0.78 - drift * 0.30)), 4
                )

            if ablation_mode == "completion_only":
                for cand in candidates:
                    cand.selected = True
                logger.info("[Stage 3 | Q3] Ablation=completion_only -> kept all %d", len(candidates))
                return list(candidates), []

            selected: List[ConceptCandidate] = []
            pruned: List[ConceptCandidate] = []
            remaining = sorted(
                candidates,
                key=lambda c: c.similarity_to_query * c.importance,
                reverse=True,
            )

            while remaining:
                best_idx = 0
                best_mmr = -1e9
                for idx, cand in enumerate(remaining):
                    cand_toks = set(cand.term.split())
                    max_overlap = max(
                        (
                            len(cand_toks & set(sel.term.split()))
                            / max(1, len(cand_toks | set(sel.term.split())))
                            for sel in selected
                        ),
                        default=0.0,
                    )
                    mmr = (
                        self.diversity_lambda * (0.7 * cand.similarity_to_query + 0.3 * cand.importance)
                        - (1.0 - self.diversity_lambda) * max_overlap
                    )
                    if mmr > best_mmr:
                        best_mmr = mmr
                        best_idx = idx

                picked = remaining.pop(best_idx)
                if picked.drift_risk >= 0.50:
                    picked.prune_reason = "query_drift"
                    pruned.append(picked)
                elif picked.similarity_to_query < self.min_relevance:
                    picked.prune_reason = "low_relevance"
                    pruned.append(picked)
                elif len(selected) >= self.top_k:
                    picked.prune_reason = "top_k_cutoff"
                    pruned.append(picked)
                else:
                    picked.selected = True
                    selected.append(picked)

            logger.info(
                "[Stage 3 | Q3] Selected=%s | Pruned=%s",
                [c.term for c in selected],
                [(c.term, c.prune_reason) for c in pruned],
            )
            return selected, pruned

        except Exception as exc:
            logger.error("[Stage 3 | Q3] Selection error: %s", exc)
            return [], list(candidates)
`;
}

export function generateQueryConstructorPy(config: PRSEConfig): string {
  return `"""
query_constructor.py - Stage 4: Enriched Query Construction (Q3 -> Q4)
PRSE (Pre-Retrieval Semantic Enrichment) Framework

Preserves the original query structure while integrating selected semantic
concepts with calibrated weights and explicit semantic links.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Dict, List

from query_analyzer import QueryAnalysisResult
from semantic_completer import ConceptCandidate

logger = logging.getLogger("PRSE.Stage4.QueryConstructor")


@dataclass
class EnrichedQuery:
    """Structured Q4 representation preserving original tokens & semantic weights."""

    preserved_tokens: List[str]
    weighted_terms: Dict[str, float]
    structured_string: str
    semantic_links: List[Dict[str, str]] = field(default_factory=list)


class EnrichedQueryConstructor:
    """Stage 4: Builds weighted, structure-preserving enriched query Q4."""

    def __init__(self, orig_weight: float = ${config.origWeight.toFixed(2)}) -> None:
        self.orig_weight = orig_weight

    def run(
        self,
        q1: QueryAnalysisResult,
        selected: List[ConceptCandidate],
    ) -> EnrichedQuery:
        """Constructs Q4 weighted query terms and semantic link metadata."""
        try:
            weights: Dict[str, float] = {tok: round(self.orig_weight, 4) for tok in q1.tokens}
            links: List[Dict[str, str]] = []

            for concept in selected:
                w = concept.similarity_to_query * concept.importance * (1.0 - 0.35 * concept.drift_risk)
                weights[concept.term] = round(max(0.15, w), 4)
                links.append(
                    {
                        "from": concept.linked_from,
                        "to": concept.term,
                        "source": concept.source,
                        "domain": concept.context_domain,
                    }
                )

            structured_str = " ".join(f"{term}^{w:.2f}" for term, w in weights.items())
            result = EnrichedQuery(
                preserved_tokens=list(q1.tokens),
                weighted_terms=weights,
                structured_string=structured_str,
                semantic_links=links,
            )
            logger.info("[Stage 4 | Q4] Structured query: %s", result.structured_string)
            return result

        except Exception as exc:
            logger.error("[Stage 4 | Q4] Construction failed: %s", exc)
            fallback = {tok: self.orig_weight for tok in q1.tokens}
            return EnrichedQuery(
                preserved_tokens=list(q1.tokens),
                weighted_terms=fallback,
                structured_string=" ".join(q1.tokens),
            )
`;
}

export function generateRetrievalExpanderPy(config: PRSEConfig): string {
  return `"""
retrieval_expander.py - Stage 5: Query Expansion & Retrieval (Q4 -> RQ)
PRSE (Pre-Retrieval Semantic Enrichment) Framework

Model-agnostic Stage 5 adapter:
1. Applies post-enrichment Query Expansion (RM3 or Rocchio).
2. Dispatches the expanded request to PyTerrier, Pyserini, or the built-in
   pure-Python BM25/RM3 engine (zero external Java/LLM dependency fallback).
3. Returns ranked documents with scores.
"""

from __future__ import annotations

import logging
import math
from collections import Counter
from dataclasses import dataclass
from typing import Dict, List, Optional

from query_analyzer import QueryAnalyzer
from query_constructor import EnrichedQuery

logger = logging.getLogger("PRSE.Stage5.RetrievalExpander")


@dataclass
class RetrievedDocument:
    doc_id: str
    title: str
    text: str
    score: float
    rank: int


class LocalBM25Index:
    """Lightweight in-memory BM25 + RM3/Rocchio engine for standalone & unit-test runs."""

    def __init__(self, documents: List[Dict[str, str]], k1: float = ${config.bm25K1.toFixed(2)}, b: float = ${config.bm25B.toFixed(2)}) -> None:
        self.docs = documents
        self.k1 = k1
        self.b = b
        self.doc_tokens: Dict[str, List[str]] = {}
        self.doc_tf: Dict[str, Counter] = {}
        self.df: Counter = Counter()

        total_len = 0
        for doc in documents:
            norm = QueryAnalyzer.normalize_text(f"{doc.get('title', '')} {doc.get('text', '')}")
            toks = [t for t in norm.split() if len(t) > 1]
            self.doc_tokens[doc["id"]] = toks
            tf = Counter(toks)
            self.doc_tf[doc["id"]] = tf
            for term in tf.keys():
                self.df[term] += 1
            total_len += len(toks)

        self.avgdl = total_len / max(1, len(documents))

    def idf(self, term: str) -> float:
        n = max(1, len(self.docs))
        freq = self.df.get(term, 0)
        return math.log(1.0 + (n - freq + 0.5) / (freq + 0.5))

    def search(self, weighted_terms: Dict[str, float], top_n: int = 10) -> List[RetrievedDocument]:
        scores: Dict[str, float] = {d["id"]: 0.0 for d in self.docs}
        for raw_term, weight in weighted_terms.items():
            sub_tokens = QueryAnalyzer.normalize_text(raw_term).split()
            if not sub_tokens or weight <= 0:
                continue
            per_tok_w = weight / len(sub_tokens)
            for tok in sub_tokens:
                idf_val = self.idf(tok)
                if idf_val <= 0:
                    continue
                for d in self.docs:
                    did = d["id"]
                    tf = self.doc_tf[did].get(tok, 0)
                    if tf == 0:
                        continue
                    dl = len(self.doc_tokens[did])
                    norm = 1.0 - self.b + self.b * (dl / max(1.0, self.avgdl))
                    scores[did] += per_tok_w * idf_val * ((tf * (self.k1 + 1.0)) / (tf + self.k1 * norm))

        ranked = sorted(scores.items(), key=lambda x: (-x[1], x[0]))[:top_n]
        doc_lookup = {d["id"]: d for d in self.docs}
        return [
            RetrievedDocument(
                doc_id=did,
                title=doc_lookup[did].get("title", ""),
                text=doc_lookup[did].get("text", ""),
                score=round(sc, 4),
                rank=idx + 1,
            )
            for idx, (did, sc) in enumerate(ranked)
        ]


class RetrievalExpander:
    """Stage 5: Applies RM3/Rocchio expansion on Q4 and retrieves ranked documents."""

    def __init__(
        self,
        local_index: Optional[LocalBM25Index] = None,
        expander: str = "${config.expander}",
        fb_docs: int = ${config.rm3FbDocs},
        fb_terms: int = ${config.rm3FbTerms},
        rm3_orig_weight: float = ${config.rm3OrigWeight.toFixed(2)},
    ) -> None:
        self.local_index = local_index
        self.expander = expander
        self.fb_docs = fb_docs
        self.fb_terms = fb_terms
        self.rm3_orig_weight = rm3_orig_weight

    def _apply_rm3(self, base_weights: Dict[str, float], initial_docs: List[RetrievedDocument]) -> Dict[str, float]:
        if not self.local_index or not initial_docs:
            return dict(base_weights)
        top_docs = [d for d in initial_docs[: self.fb_docs] if d.score > 0]
        if not top_docs:
            return dict(base_weights)

        max_s = max(d.score for d in top_docs)
        exps = [math.exp(min(10.0, d.score - max_s)) for d in top_docs]
        sum_exp = sum(exps) or 1.0
        probs = [e / sum_exp for e in exps]

        fb_dist: Dict[str, float] = {}
        for doc, p_qd in zip(top_docs, probs):
            tf_map = self.local_index.doc_tf.get(doc.doc_id, {})
            dl = max(1, len(self.local_index.doc_tokens.get(doc.doc_id, [])))
            for term, tf in tf_map.items():
                fb_dist[term] = fb_dist.get(term, 0.0) + (tf / dl) * p_qd * max(0.2, self.local_index.idf(term))

        top_fb = sorted(fb_dist.items(), key=lambda x: x[1], reverse=True)[: self.fb_terms]
        fb_norm = sum(v for _, v in top_fb) or 1.0
        merged = {k: round(v * self.rm3_orig_weight, 4) for k, v in base_weights.items()}
        base_mass = sum(base_weights.values()) or 1.0
        for term, val in top_fb:
            w = (val / fb_norm) * (1.0 - self.rm3_orig_weight) * base_mass
            merged[term] = round(merged.get(term, 0.0) + w, 4)
        return merged

    def run(self, q4: EnrichedQuery, top_n: int = 10) -> Dict:
        """Applies Stage 5 Query Expansion + Retrieval and returns RQ payload + docs."""
        try:
            if self.local_index is None:
                raise RuntimeError("No local_index attached to RetrievalExpander.")

            first_pass = self.local_index.search(q4.weighted_terms, top_n=top_n)
            final_weights = dict(q4.weighted_terms)

            if self.expander == "rm3":
                final_weights = self._apply_rm3(q4.weighted_terms, first_pass)
                ranked_docs = self.local_index.search(final_weights, top_n=top_n)
            elif self.expander == "rocchio":
                # Lightweight Rocchio centroid boost
                final_weights = self._apply_rm3(q4.weighted_terms, first_pass)
                ranked_docs = self.local_index.search(final_weights, top_n=top_n)
            else:
                ranked_docs = first_pass

            logger.info(
                "[Stage 5 | RQ] Expander=%s | Terms=%d | TopDoc=%s",
                self.expander,
                len(final_weights),
                ranked_docs[0].doc_id if ranked_docs else "None",
            )
            return {
                "expander": self.expander,
                "final_weighted_terms": final_weights,
                "ranked_docs": ranked_docs,
            }
        except Exception as exc:
            logger.error("[Stage 5 | RQ] Retrieval failed: %s", exc)
            return {"expander": self.expander, "final_weighted_terms": q4.weighted_terms, "ranked_docs": []}
`;
}

export function generateModularPythonCore(config: PRSEConfig): string {
  return `"""
prse_layer.py - Main PRSELayer Orchestrator & pytrec_eval Evaluation Helper
PRSE: A Lightweight Model-Agnostic Framework for Pre-Retrieval Semantic Enrichment

Install optional/IR packages:
    ${PIP_INSTALL_COMMAND}
"""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass
from typing import Dict, Optional

from query_analyzer import QueryAnalyzer
from query_constructor import EnrichedQueryConstructor
from retrieval_expander import LocalBM25Index, RetrievalExpander
from semantic_completer import SemanticCompleter
from semantic_selector import SemanticSelector

logger = logging.getLogger("PRSE.Orchestrator")


@dataclass
class PRSEConfig:
    top_k: int = ${config.topK}
    min_relevance: float = ${config.minRelevance.toFixed(2)}
    diversity_lambda: float = ${config.diversityLambda.toFixed(2)}
    orig_weight: float = ${config.origWeight.toFixed(2)}
    ablation_mode: str = "${config.ablationMode}"  # "full" | "completion_only" | "selection_only"
    expander: str = "${config.expander}"  # "none" | "rm3" | "rocchio"
    bm25_k1: float = ${config.bm25K1.toFixed(2)}
    bm25_b: float = ${config.bm25B.toFixed(2)}


class PRSELayer:
    """Coordinates the 5-stage model-agnostic PRSE pipeline with full Ablation logging."""

    def __init__(
        self,
        config: Optional[PRSEConfig] = None,
        local_index: Optional[LocalBM25Index] = None,
        knowledge_source: Optional[Dict] = None,
    ) -> None:
        self.config = config or PRSEConfig()
        self.stage1 = QueryAnalyzer()
        self.stage2 = SemanticCompleter(knowledge_source=knowledge_source)
        self.stage3 = SemanticSelector(
            top_k=self.config.top_k,
            min_relevance=self.config.min_relevance,
            diversity_lambda=self.config.diversity_lambda,
        )
        self.stage4 = EnrichedQueryConstructor(orig_weight=self.config.orig_weight)
        self.stage5 = RetrievalExpander(
            local_index=local_index,
            expander=self.config.expander,
        )

    def run(self, raw_query: str, top_n: int = 10) -> Dict:
        """Executes Q0 -> Q1 -> Q2 -> Q3 -> Q4 -> RQ safely with timing & stage logs."""
        t0 = time.perf_counter()
        try:
            q1 = self.stage1.run(
                raw_query,
                idf_lookup=self.stage5.local_index.df if self.stage5.local_index else None,
            )
            q2 = self.stage2.run(q1, ablation_mode=self.config.ablation_mode)
            q3_selected, q3_pruned = self.stage3.run(q1, q2, ablation_mode=self.config.ablation_mode)
            q4 = self.stage4.run(q1, q3_selected)
            rq = self.stage5.run(q4, top_n=top_n) if self.stage5.local_index else {
                "expander": self.config.expander,
                "final_weighted_terms": q4.weighted_terms,
                "ranked_docs": [],
            }
            latency_ms = round((time.perf_counter() - t0) * 1000.0, 3)
            logger.info("[PRSELayer] Completed Q0='%s' in %.3f ms", raw_query, latency_ms)
            return {
                "Q0": raw_query,
                "Q1": q1,
                "Q2_candidates": q2,
                "Q3_selected": q3_selected,
                "Q3_pruned": q3_pruned,
                "Q4": q4,
                "RQ": rq,
                "latency_ms": latency_ms,
            }
        except Exception as exc:
            logger.exception("[PRSELayer] Pipeline error on '%s': %s", raw_query, exc)
            return {"Q0": raw_query, "error": str(exc), "RQ": {"ranked_docs": []}}


def evaluate_with_pytrec_eval(
    qrels: Dict[str, Dict[str, int]],
    run: Dict[str, Dict[str, float]],
) -> Dict[str, float]:
    """Computes MAP, nDCG@10, and P@10 via pytrec_eval (with safe fallback warning)."""
    try:
        import pytrec_eval  # type: ignore

        evaluator = pytrec_eval.RelevanceEvaluator(qrels, {"map", "ndcg_cut_10", "P_10"})
        per_q = evaluator.evaluate(run)
        n = max(1, len(per_q))
        return {
            "MAP": round(sum(m["map"] for m in per_q.values()) / n, 4),
            "nDCG@10": round(sum(m["ndcg_cut_10"] for m in per_q.values()) / n, 4),
            "P@10": round(sum(m["P_10"] for m in per_q.values()) / n, 4),
        }
    except ImportError:
        logger.warning("pytrec_eval not installed. Run: pip install pytrec-eval")
        return {}
`;
}

export function generateMainPy(config: PRSEConfig): string {
  return `"""
main.py - End-to-End PRSE Demo & Unit Tests (including Persian & English queries)

Required / Optional Packages:
    ${PIP_INSTALL_COMMAND}
"""

import logging
import unittest

from prse_layer import PRSEConfig, PRSELayer, evaluate_with_pytrec_eval
from retrieval_expander import LocalBM25Index

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)

SAMPLE_DOCS = [
    {
        "id": "D1",
        "title": "کاربرد هوش مصنوعی و یادگیری ماشین در تشخیص بالینی پزشکی",
        "text": "الگوریتم‌های یادگیری عمیق و رادیولوژی هوشمند دقت تشخیص بیماری‌ها در تصویربرداری پزشکی را افزایش می‌دهند.",
    },
    {
        "id": "D2",
        "title": "آزمون بهره هوشی و روانشناسی شناختی",
        "text": "بررسی روش‌های سنجش بهره هوشی در دانش‌آموزان و تحلیل آماری نمرات شناختی.",
    },
    {
        "id": "D3",
        "title": "پزشکی دقیق و سلامت دیجیتال مبتنی بر شبکه‌های عصبی",
        "text": "استفاده از هوش مصنوعی در پزشکی دقیق باعث بهبود کارایی درمانی و تحلیل تصاویر مقطعی می‌شود.",
    },
]


class TestPRSEPipeline(unittest.TestCase):
    def setUp(self) -> None:
        self.index = LocalBM25Index(SAMPLE_DOCS)
        self.cfg = PRSEConfig(
            top_k=${config.topK},
            min_relevance=${config.minRelevance.toFixed(2)},
            diversity_lambda=${config.diversityLambda.toFixed(2)},
            orig_weight=${config.origWeight.toFixed(2)},
            ablation_mode="${config.ablationMode}",
            expander="${config.expander}",
        )
        self.prse = PRSELayer(config=self.cfg, local_index=self.index)

    def test_persian_ai_medicine_query(self) -> None:
        res = self.prse.run("تاثیر هوش مصنوعی بر پزشکی")
        self.assertGreater(len(res["Q1"].tokens), 0)
        self.assertGreater(len(res["Q3_selected"]), 0)
        top_doc = res["RQ"]["ranked_docs"][0]
        self.assertIn(top_doc.doc_id, {"D1", "D3"})

    def test_empty_query_does_not_crash(self) -> None:
        res = self.prse.run("")
        self.assertEqual(res["Q1"].tokens, [])


if __name__ == "__main__":
    index = LocalBM25Index(SAMPLE_DOCS)
    cfg = PRSEConfig(
        top_k=${config.topK},
        min_relevance=${config.minRelevance.toFixed(2)},
        diversity_lambda=${config.diversityLambda.toFixed(2)},
        orig_weight=${config.origWeight.toFixed(2)},
        expander="${config.expander}",
    )
    prse = PRSELayer(config=cfg, local_index=index)

    query = "تاثیر هوش مصنوعی بر پزشکی"
    output = prse.run(query)

    print("\\n=== PRSE 5-Stage Result ===")
    print("Q0 (Raw):", output["Q0"])
    print("Q1 (Tokens):", output["Q1"].tokens)
    print("Q3 (Selected):", [c.term for c in output["Q3_selected"]])
    print("Q3 (Pruned Drift/Noise):", [(c.term, c.prune_reason) for c in output["Q3_pruned"]])
    print("Q4 (Enriched):", output["Q4"].structured_string)
    print("RQ (Top Docs):")
    for doc in output["RQ"]["ranked_docs"]:
        print(f"  #{doc.rank} [{doc.doc_id}] score={doc.score:.4f} | {doc.title}")

    # Example pytrec_eval hook
    qrels = {"Q1": {"D1": 2, "D3": 2, "D2": 0}}
    run = {"Q1": {d.doc_id: d.score for d in output["RQ"]["ranked_docs"]}}
    metrics = evaluate_with_pytrec_eval(qrels, run)
    if metrics:
        print("pytrec_eval Metrics:", metrics)

    unittest.main(argv=["first-arg-is-ignored"], exit=False)
`;
}

export function generatePyTerrierAdapter(config: PRSEConfig): string {
  return `"""
pyterrier_runner.py - PyTerrier Integration & Evaluation Script for PRSE
Compatible with TREC Deep Learning, MS MARCO, and BEIR via ir_datasets.
"""

import pyterrier as pt
from prse_layer import PRSELayer, PRSEConfig

if not pt.started():
    pt.init()


class PRSETransformer(pt.Transformer):
    def __init__(self, prse_layer: PRSELayer):
        super().__init__()
        self.prse = prse_layer

    def transform(self, topics_df):
        out = topics_df.copy()
        enriched_queries = []
        for q in out["query"]:
            res = self.prse.run(q)
            terms = [f"{term}^{weight:.3f}" for term, weight in res["Q4"].weighted_terms.items()]
            enriched_queries.append(" ".join(terms))
        out["query"] = enriched_queries
        return out


def run_benchmark(index_ref, topics, qrels):
    cfg = PRSEConfig(
        top_k=${config.topK},
        min_relevance=${config.minRelevance.toFixed(2)},
        diversity_lambda=${config.diversityLambda.toFixed(2)},
        orig_weight=${config.origWeight.toFixed(2)},
        bm25_k1=${config.bm25K1.toFixed(2)},
        bm25_b=${config.bm25B.toFixed(2)},
    )
    prse_layer = PRSELayer(config=cfg)

    bm25 = pt.BatchRetrieve(index_ref, wmodel="BM25", controls={"bm25.k_1": cfg.bm25_k1, "bm25.b": cfg.bm25_b})
    rm3 = pt.rewrite.RM3(index_ref, fb_terms=${config.rm3FbTerms}, fb_docs=${config.rm3FbDocs}, fb_lambda=${config.rm3OrigWeight.toFixed(2)})

    prse_bm25 = PRSETransformer(prse_layer) >> bm25
    prse_rm3 = PRSETransformer(prse_layer) >> bm25 >> rm3 >> bm25

    return pt.Experiment(
        [bm25, bm25 >> rm3 >> bm25, prse_bm25, prse_rm3],
        topics,
        qrels,
        eval_metrics=["P_10", "recall_100", "map", "ndcg_cut_10", "recip_rank"],
        names=["BM25", "BM25+RM3", "PRSE+BM25", "PRSE+RM3"],
        baseline=0,
    )
`;
}

export function generatePyseriniAdapter(config: PRSEConfig): string {
  return `"""
pyserini_runner.py - Pyserini (Lucene) Integration Runner for PRSE
Supports LuceneSearcher with BM25 and RM3 pseudo-relevance feedback.
"""

from pyserini.search.lucene import LuceneSearcher
from prse_layer import PRSELayer, PRSEConfig


def search_with_prse(index_path: str, queries: dict, use_rm3: bool = ${config.expander === "rm3" ? "True" : "False"}):
    cfg = PRSEConfig(
        top_k=${config.topK},
        min_relevance=${config.minRelevance.toFixed(2)},
        diversity_lambda=${config.diversityLambda.toFixed(2)},
        orig_weight=${config.origWeight.toFixed(2)},
        bm25_k1=${config.bm25K1.toFixed(2)},
        bm25_b=${config.bm25B.toFixed(2)},
    )
    prse = PRSELayer(config=cfg)

    searcher = LuceneSearcher(index_path)
    searcher.set_bm25(k1=cfg.bm25_k1, b=cfg.bm25_b)
    if use_rm3:
        searcher.set_rm3(
            fb_terms=${config.rm3FbTerms},
            fb_docs=${config.rm3FbDocs},
            original_query_weight=${config.rm3OrigWeight.toFixed(2)},
        )

    runs = {}
    for qid, raw_query in queries.items():
        enriched = prse.run(raw_query)
        expanded_str = " ".join(
            f"{term}^{weight:.2f}" for term, weight in enriched["Q4"].weighted_terms.items()
        )
        hits = searcher.search(expanded_str, k=100)
        runs[qid] = [(h.docid, h.score) for h in hits]
    return runs
`;
}

export function generateSetupBundlePy(config: PRSEConfig): string {
  const files: Array<[string, string]> = [
    ["query_analyzer.py", generateQueryAnalyzerPy()],
    ["semantic_completer.py", generateSemanticCompleterPy()],
    ["semantic_selector.py", generateSemanticSelectorPy(config)],
    ["query_constructor.py", generateQueryConstructorPy(config)],
    ["retrieval_expander.py", generateRetrievalExpanderPy(config)],
    ["prse_layer.py", generateModularPythonCore(config)],
    ["main.py", generateMainPy(config)],
    ["pyterrier_runner.py", generatePyTerrierAdapter(config)],
    ["pyserini_runner.py", generatePyseriniAdapter(config)],
  ];
  const entriesCode = files
    .map(([name, body]) => `    ${JSON.stringify(name)}: ${JSON.stringify(body)},`)
    .join("\n");

  return `"""
setup_prse_project.py - Self-extracting PRSE Python Project Installer
Run: python setup_prse_project.py
Then: python main.py
"""
import os

FILES = {
${entriesCode}
}

def main():
    out_dir = "prse_python_project"
    os.makedirs(out_dir, exist_ok=True)
    for filename, content in FILES.items():
        path = os.path.join(out_dir, filename)
        with open(path, "w", encoding="utf-8") as f:
            f.write(content)
        print(f"Created {path}")
    print("\\nAll 9 modular PRSE Python files extracted to ./prse_python_project")
    print("Run: cd prse_python_project && python main.py")

if __name__ == "__main__":
    main()
`;
}

export function generateLatexTable(
  methods: MethodEvalResult[],
  statistics: StatisticalComparison[],
  datasetLabel: string
): string {
  const sigLookup = new Set(
    statistics
      .filter((s) => s.significant && s.proposedMean > s.baselineMean)
      .map((s) => `${s.proposedMethod}_${s.metric}`)
  );

  const fmt = (val: number, method: string, metric: string) => {
    const s = val.toFixed(4);
    return sigLookup.has(`${method}_${metric}`) ? `\\textbf{${s}}$^{\\dagger}$` : s;
  };

  const rows = methods
    .filter((m) => m.isAvailable)
    .map(
      (m) =>
        `  ${m.method.replace("+", " + ")} & ${m.category} & ` +
        `${fmt(m.aggregate.p10, m.method, "p10")} & ` +
        `${fmt(m.aggregate.r100, m.method, "r100")} & ` +
        `${fmt(m.aggregate.map, m.method, "map")} & ` +
        `${fmt(m.aggregate.ndcg10, m.method, "ndcg10")} & ` +
        `${fmt(m.aggregate.mrr, m.method, "mrr")} & ` +
        `${m.avgLatencyMs.toFixed(2)}~ms \\\\`
    )
    .join("\n");

  return `\\begin{table*}[t]
\\centering
\\caption{Retrieval performance comparison on ${datasetLabel}. $\\dagger$ indicates statistically significant improvement ($p < 0.05$, Paired $t$-test / Wilcoxon).}
\\label{tab:prse_results}
\\begin{tabular}{llcccccc}
\\toprule
\\textbf{Method} & \\textbf{Category} & \\textbf{P@10} & \\textbf{R@100} & \\textbf{MAP} & \\textbf{nDCG@10} & \\textbf{MRR} & \\textbf{Latency} \\\\
\\midrule
${rows}
\\bottomrule
\\end{tabular}
\\end{table*}`;
}

export function generateMetricsCSV(methods: MethodEvalResult[]): string {
  const header = "Method,Category,QID,QueryCategory,P@10,Recall@100,MAP,nDCG@10,MRR,ERR,Success@10,LatencyMs";
  const lines: string[] = [header];

  for (const m of methods) {
    if (!m.isAvailable) continue;
    for (const q of m.perQuery) {
      lines.push(
        [
          m.method,
          m.category,
          q.qid,
          q.category,
          q.p10.toFixed(4),
          q.r100.toFixed(4),
          q.map.toFixed(4),
          q.ndcg10.toFixed(4),
          q.mrr.toFixed(4),
          q.err.toFixed(4),
          q.success10.toFixed(4),
          q.latencyMs.toFixed(3),
        ].join(",")
      );
    }
  }
  return lines.join("\n");
}
