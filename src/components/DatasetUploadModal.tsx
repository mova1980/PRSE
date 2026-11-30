import React, { useState } from "react";
import { X, Upload, FileText } from "lucide-react";
import { BenchmarkDataset, Language } from "../types/prse";

interface DatasetUploadModalProps {
  open: boolean;
  lang: Language;
  onClose: () => void;
  onImport: (dataset: BenchmarkDataset) => void;
}

const SAMPLE_JSON_TEMPLATE = `{
  "name": "Custom IR Evaluation Set",
  "documents": [
    { "id": "D1", "title": "Solar Thermal Desalination", "domain": "Energy", "text": "Concentrated solar collectors power multi-effect distillation units for coastal freshwater generation." },
    { "id": "D2", "title": "Reverse Osmosis Membrane Efficiency", "domain": "Water", "text": "High-pressure polyamide membranes separate dissolved salts from seawater with energy recovery." }
  ],
  "queries": [
    { "qid": "Q1", "text": "sun powered seawater purification", "category": "standard" }
  ],
  "qrels": {
    "Q1": { "D1": 2, "D2": 1 }
  }
}`;

export const DatasetUploadModal: React.FC<DatasetUploadModalProps> = ({
  open,
  lang,
  onClose,
  onImport,
}) => {
  const [rawText, setRawText] = useState(SAMPLE_JSON_TEMPLATE);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRawText(reader.result);
        setError(null);
      }
    };
    reader.readAsText(file);
  };

  const handleParseAndImport = () => {
    try {
      setError(null);
      const trimmed = rawText.trim();
      if (trimmed.startsWith("{")) {
        const parsed = JSON.parse(trimmed);
        if (!Array.isArray(parsed.documents) || parsed.documents.length === 0) {
          throw new Error(
            lang === "fa"
              ? "فیلد documents باید آرایه‌ای غیرخالی از اسناد باشد."
              : "JSON must include a non-empty 'documents' array."
          );
        }
        const queries = Array.isArray(parsed.queries) && parsed.queries.length > 0
          ? parsed.queries
          : [{ qid: "Q1", text: "sample query", category: "standard" }];

        const ds: BenchmarkDataset = {
          id: `custom-${Date.now()}`,
          nameEn: parsed.name || "Custom Uploaded Dataset",
          nameFa: parsed.name || "مجموعه‌داده سفارشی کاربر",
          descriptionEn: `User-imported dataset (${parsed.documents.length} docs, ${queries.length} queries)`,
          descriptionFa: `مجموعه‌داده بارگذاری‌شده (${parsed.documents.length} سند، ${queries.length} پرس‌وجو)`,
          sourceLabel: "Custom Import",
          documents: parsed.documents.map((d: Record<string, unknown>, i: number) => ({
            id: String(d.id ?? `D${i + 1}`),
            title: String(d.title ?? `Document ${i + 1}`),
            text: String(d.text ?? ""),
            domain: String(d.domain ?? "Custom"),
          })),
          queries: queries.map((q: Record<string, unknown>, i: number) => ({
            qid: String(q.qid ?? `Q${i + 1}`),
            text: String(q.text ?? ""),
            category:
              q.category === "short" ||
              q.category === "ambiguous" ||
              q.category === "polysemous"
                ? q.category
                : "standard",
          })),
          qrels: parsed.qrels && typeof parsed.qrels === "object" ? parsed.qrels : {},
        };
        onImport(ds);
        onClose();
      } else {
        // Parse CSV: id,title,domain,text
        const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length < 2) {
          throw new Error(
            lang === "fa"
              ? "فایل CSV باید حداقل یک سرستون و یک ردیف سند داشته باشد."
              : "CSV needs at least a header row and one document row."
          );
        }
        const docs = lines.slice(1).map((line, i) => {
          const cols = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
          return {
            id: cols[0] || `D${i + 1}`,
            title: cols[1] || `Doc ${i + 1}`,
            domain: cols[2] || "Custom CSV",
            text: cols.slice(3).join(", ") || cols[1] || "",
          };
        });
        onImport({
          id: `custom-csv-${Date.now()}`,
          nameEn: `Custom CSV Corpus (${docs.length} Docs)`,
          nameFa: `پیکره CSV سفارشی (${docs.length} سند)`,
          descriptionEn: "Imported CSV document collection",
          descriptionFa: "مجموعه‌اسناد واردشده با فرمت CSV",
          sourceLabel: "CSV Import",
          documents: docs,
          queries: [{ qid: "Q1", text: docs[0].title, category: "standard" }],
          qrels: { Q1: { [docs[0].id]: 2 } },
        });
        onClose();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Invalid format");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl glass-panel rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/70 dark:border-slate-700/60">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {lang === "fa"
                ? "بارگذاری مجموعه‌داده سفارشی (JSON / CSV)"
                : "Import Custom Benchmark Corpus (JSON / CSV)"}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {lang === "fa"
                ? "ساختار JSON (شامل documents، queries، qrels) یا فایل CSV با ستون‌های id,title,domain,text را وارد کنید."
                : "Paste JSON (documents, queries, qrels) or upload a CSV file with columns id,title,domain,text."}
            </p>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">
              <Upload className="w-3.5 h-3.5" />
              {lang === "fa" ? "انتخاب فایل" : "Choose File"}
              <input
                type="file"
                accept=".json,.csv,.txt"
                className="hidden"
                onChange={handleFileChange}
              />
            </label>
          </div>

          <textarea
            dir="ltr"
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={12}
            className="w-full font-mono text-xs p-3 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />

          {error && (
            <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-md px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
            >
              {lang === "fa" ? "انصراف" : "Cancel"}
            </button>
            <button
              onClick={handleParseAndImport}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md"
            >
              {lang === "fa" ? "ساخت شاخص معکوس و بارگذاری" : "Build Index & Load Dataset"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
