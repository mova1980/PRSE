import React from "react";
import { BookOpen, Layers, BarChart3, AlertTriangle, Code2, Bot, Terminal } from "lucide-react";
import { Language } from "../types/prse";

interface UserGuideViewProps {
  lang: Language;
  onNavigate: (tab: "lab" | "benchmark" | "error" | "export") => void;
}

export const UserGuideView: React.FC<UserGuideViewProps> = ({ lang, onNavigate }) => {
  const isFa = lang === "fa";

  const sections = isFa
    ? [
        {
          icon: Layers,
          title: "۱. آزمایشگاه پایپلاین (ردیابی Q0 تا RQ)",
          body: "در این بخش می‌توانید پرس‌وجوی خام (Q0) را تایپ کنید یا یکی از پرس‌وجوهای نمونه را از منوی کناری انتخاب کنید. با زدن دکمه «اجرا و ردیابی»، نرم‌افزار هر ۵ مرحله PRSELayer را اجرا کرده و خروجی Q1 (تحلیل)، Q2 (تکمیل معنایی بدون تغییر متن اصلی)، Q3 (حذف نویز و Query Drift)، Q4 (وزن‌دهی) و RQ (بازیابی با BM25/RM3/Rocchio) را همراه با شبکه مفاهیم و رتبه اسناد نمایش می‌دهد.",
          actionLabel: "رفتن به آزمایشگاه پایپلاین",
          target: "lab" as const,
        },
        {
          icon: BarChart3,
          title: "۲. داشبورد ارزیابی، Ablation و آزمون آماری",
          body: "این بخش کل مجموعه پرس‌وجوها را به صورت خودکار روی روش‌های کلاسیک (BM25، RM3، Rocchio)، روش‌های پیشنهادی (PRSE+BM25، PRSE+RM3) و در صورت تمایل روش‌های LLM (Query2Doc، HyDE، ThinkQE) ارزیابی می‌کند. معیارهای P@10، Recall@100، MAP، nDCG@10، MRR، ERR و Success@10 همراه با نمودار تاخیر، مطالعه Ablation و آزمون‌های Paired t-test و Wilcoxon محاسبه می‌شوند.",
          actionLabel: "رفتن به ارزیابی و آمار",
          target: "benchmark" as const,
        },
        {
          icon: AlertTriangle,
          title: "۳. تحلیل کیفی و خطاشناسی پرس‌وجوها",
          body: "برای دفاع از مقاله، بررسی نقاط ضعف ضروری است. در این بخش پرس‌وجوها به دسته‌های «بسیار کوتاه»، «مبهم» و «چندمعنایی» تفکیک شده‌اند تا ببینید Semantic Selection چه واژه‌هایی را به عنوان نویز حذف کرده و چه زمانی ابهام باعث افت یا رشد nDCG@10 شده است.",
          actionLabel: "رفتن به تحلیل خطا",
          target: "error" as const,
        },
        {
          icon: Code2,
          title: "۴. خروجی کد ماژولار پایتون، LaTeX و CSV",
          body: "تنظیمات اسلایدرها (مثل Top-K، آستانه ارتباط، λ و پارامترهای BM25/RM3) مستقیماً در کد پایتون تولیدشده اعمال می‌شوند. می‌توانید فایل‌های prse_layer.py، آداپتور PyTerrier و Pyserini، جدول آماده LaTeX مقاله و ماتریس CSV معیارها را با یک کلیک کپی یا دانلود کنید.",
          actionLabel: "رفتن به کد پایتون و خروجی",
          target: "export" as const,
        },
      ]
    : [
        {
          icon: Layers,
          title: "1. Pipeline Lab (Q0 to RQ Step-by-Step Inspector)",
          body: "Enter a raw query (Q0) or select a benchmark topic from the left sidebar. Click Execute & Trace to run all 5 PRSELayer stages: Q1 (Query Analysis), Q2 (Semantic Completion without direct string append), Q3 (Semantic Selection & Query Drift pruning), Q4 (Weighted Query Construction), and RQ (BM25/RM3/Rocchio retrieval) alongside the interactive Concept Network.",
          actionLabel: "Open Pipeline Lab",
          target: "lab" as const,
        },
        {
          icon: BarChart3,
          title: "2. Empirical Evaluation, Ablation & Statistical Significance",
          body: "Automatically benchmarks BM25, BM25+RM3, BM25+Rocchio, PRSE+BM25, PRSE+RM3, and optional live LLM baselines (Query2Doc, HyDE, ThinkQE). Computes P@10, Recall@100, MAP, nDCG@10, MRR, ERR, and Success@10, plus latency/memory charts, Ablation deltas, Paired t-test, and Wilcoxon Signed-Rank significance tests.",
          actionLabel: "Open Eval & Statistics",
          target: "benchmark" as const,
        },
        {
          icon: AlertTriangle,
          title: "3. Qualitative & Error Analysis",
          body: "Filters queries into Very Short, Ambiguous, and Polysemous classes to diagnose semantic noise, compare Full PRSE against Completion-Only (no selection), and jump directly into the Pipeline Lab for deep inspection.",
          actionLabel: "Open Error Analysis",
          target: "error" as const,
        },
        {
          icon: Code2,
          title: "4. Modular Python, LaTeX & CSV Export",
          body: "Generates clean, VS Code-ready Python modules (PRSELayer, PyTerrier, Pyserini) synced to your active slider values, plus publication-ready LaTeX tables and per-query CSV exports.",
          actionLabel: "Open Python & Export",
          target: "export" as const,
        },
      ];

  return (
    <div className="space-y-6">
      {/* Intro Card */}
      <section className="glass-panel rounded-xl p-5 space-y-2">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {isFa
              ? "راهنمای جامع و سریع استفاده از نرم‌افزار PRSE"
              : "Comprehensive Quickstart & Source Guide"}
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {isFa
            ? "این راهنما به زبان ساده تمام بخش‌های نرم‌افزار، نحوه کار در محیط لوکال (VS Code) و نحوه اتصال دستیار هوش مصنوعی به مدل دلخواه شما از طریق فایل .env را توضیح می‌دهد."
            : "This guide explains every module in plain language, how to run the source code locally in VS Code, and how to connect any AI provider via the .env file."}
        </p>
      </section>

      {/* 4 Core Module Walkthrough Cards */}
      <div className="grid md:grid-cols-2 gap-4">
        {sections.map((sec) => {
          const Icon = sec.icon;
          return (
            <div
              key={sec.title}
              className="glass-panel rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Icon className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {sec.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {sec.body}
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate(sec.target)}
                  className="px-3.5 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 glass-subtle hover:border-blue-500 rounded-lg transition-colors cursor-pointer"
                >
                  {sec.actionLabel}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* AI Assistant & .env Multi-Provider Configuration */}
      <section className="glass-panel rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Bot className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {isFa
              ? "۵. تنظیم دستیار هوش مصنوعی و اتصال به هر مدل از طریق فایل .env"
              : "5. Connecting Any AI Model via .env (Gemini, OpenAI, OpenRouter, Ollama)"}
          </h3>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {isFa
            ? "آیکون دایره‌ای آبی در پایین سمت چپ صفحه، دستیار علمی هوشمند است که وضعیت فعلی آزمایش شما را می‌بیند. برای امنیت کامل، کلیدهای API هرگز در مرورگر وارد نمی‌شوند و فقط در فایل .env در ریشه پروژه تنظیم می‌گردند:"
            : "The circular AI button at the bottom-left opens a scientific conversational assistant aware of your live trace and benchmark results. API keys stay strictly server-side in .env:"}
        </p>

        <div className="grid lg:grid-cols-2 gap-4 text-xs">
          <div className="glass-subtle rounded-lg p-3.5 space-y-2">
            <div className="font-semibold text-slate-900 dark:text-white">
              {isFa ? "حالت اول: اتصال به Google Gemini (پیش‌فرض)" : "Option A: Google Gemini (Default)"}
            </div>
            <pre dir="ltr" className="font-mono text-[11px] bg-slate-950 text-slate-100 p-3 rounded-md overflow-x-auto">
{`AI_PROVIDER="gemini"
GEMINI_API_KEY="your-gemini-key"
GEMINI_MODEL="gemini-4-hydrogen"`}
            </pre>
          </div>

          <div className="glass-subtle rounded-lg p-3.5 space-y-2">
            <div className="font-semibold text-slate-900 dark:text-white">
              {isFa
                ? "حالت دوم: اتصال به OpenAI، OpenRouter، DeepSeek یا Ollama محلی"
                : "Option B: OpenAI, OpenRouter, DeepSeek, or Local Ollama"}
            </div>
            <pre dir="ltr" className="font-mono text-[11px] bg-slate-950 text-slate-100 p-3 rounded-md overflow-x-auto">
{`AI_PROVIDER="openai_compatible"
OPENAI_API_KEY="sk-your-key"
OPENAI_BASE_URL="https://api.openai.com/v1"
AI_MODEL="gpt-4o-mini"`}
            </pre>
          </div>
        </div>
      </section>

      {/* Local Execution Commands */}
      <section className="glass-panel rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {isFa
              ? "۶. راهنمای اجرای سورس نرم‌افزار در محیط لوکال (VS Code)"
              : "6. Running the Source Code Locally (VS Code)"}
          </h3>
        </div>
        <pre dir="ltr" className="font-mono text-xs bg-slate-950 text-slate-100 p-4 rounded-lg overflow-x-auto leading-relaxed">
{`# 1. Install dependencies (Node.js 20+ recommended)
npm install

# 2. Copy .env.example to .env and add your API key
cp .env.example .env

# 3. Start full-stack server (Express + Vite on http://localhost:3000)
npm run dev

# 4. Run type-check and production build
npm run lint && npm run build`}
        </pre>
      </section>
    </div>
  );
};
