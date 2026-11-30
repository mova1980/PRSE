import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  Languages,
  Sun,
  Moon,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  Layers,
  BarChart3,
  Code2,
} from "lucide-react";
import { Language, Theme } from "../types/prse";

interface LandingLoginViewProps {
  lang: Language;
  theme: Theme;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onAuthenticated: (token: string, username: string) => void;
}

export const LandingLoginView: React.FC<LandingLoginViewProps> = ({
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
  onAuthenticated,
}) => {
  const isFa = lang === "fa";
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/status")
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setNeedsSetup(Boolean(data.needsInitialSetup));
        if (typeof data.configuredUsername === "string" && data.configuredUsername) {
          setUsername(data.configuredUsername);
        }
      })
      .catch(() => {
        // Fallback smoothly
      })
      .finally(() => {
        if (active) setCheckingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError(
        isFa
          ? "لطفاً نام کاربری و کلمه عبور را وارد کنید."
          : "Please enter username and password."
      );
      return;
    }

    if (needsSetup && password !== confirmPassword) {
      setError(
        isFa
          ? "کلمه عبور و تکرار آن یکسان نیستند."
          : "Passwords do not match."
      );
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = needsSetup ? "/api/auth/setup" : "/api/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
          lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            (isFa ? "خطا در احراز هویت." : "Authentication failed.")
        );
      }
      onAuthenticated(String(data.token), String(data.username || username.trim()));
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : isFa
          ? "ورود ناموفق بود."
          : "Login failed."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const pipelineBadges = isFa
    ? [
        "Q0 → Q1 تحلیل پرس‌وجو",
        "Q2 تکمیل معنایی",
        "Q3 پالایش انحراف (Drift)",
        "Q4 ساخت پرس‌وجوی وزن‌دار",
        "RQ بازیابی BM25 / RM3",
      ]
    : [
        "Q0 → Q1 Query Analysis",
        "Q2 Semantic Completion",
        "Q3 Drift & Noise Pruning",
        "Q4 Weighted Construction",
        "RQ BM25 / RM3 Retrieval",
      ];

  const highlights = isFa
    ? [
        {
          icon: Layers,
          title: "معماری ۵ مرحله‌ای مستقل از مدل",
          desc: "ردیابی کامل Q0 تا RQ با گراف تعاملی مفاهیم و کنترل دقیق آستانه Query Drift.",
        },
        {
          icon: BarChart3,
          title: "ارزیابی واقعی و آزمون آماری",
          desc: "مقایسه BM25، RM3، Rocchio و مدل‌های LLM همراه با Paired t-test و Wilcoxon.",
        },
        {
          icon: Code2,
          title: "خروجی ماژولار پایتون و LaTeX",
          desc: "تولید کد آماده PyTerrier، Pyserini، تست واحد و جدول آماده مقاله.",
        },
      ]
    : [
        {
          icon: Layers,
          title: "5-Stage Model-Agnostic Architecture",
          desc: "Inspect Q0 to RQ live with an interactive concept network and Query Drift pruning.",
        },
        {
          icon: BarChart3,
          title: "Empirical & Statistical Benchmark",
          desc: "Evaluate BM25, RM3, Rocchio, and live LLM baselines with Paired t-test & Wilcoxon.",
        },
        {
          icon: Code2,
          title: "Modular Python & LaTeX Export",
          desc: "Generate PyTerrier, Pyserini, unit tests, and publication-ready LaTeX tables.",
        },
      ];

  return (
    <div
      className="min-h-screen flex flex-col lab-canvas text-slate-900 dark:text-slate-100"
      dir={isFa ? "rtl" : "ltr"}
    >
      {/* Top Glass Header */}
      <header className="glass-nav px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shadow-sm shadow-blue-600/30">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
            {isFa ? "آزمایشگاه پژوهشی PRSE" : "PRSE Research Workbench"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300/80 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/70 rounded-lg hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
          >
            <Languages className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            {isFa ? "EN" : "FA"}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300/80 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/70 rounded-lg hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
          >
            {theme === "light" ? (
              <>
                <Moon className="w-3.5 h-3.5" />
                {isFa ? "حالت تیره" : "Dark"}
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5" />
                {isFa ? "حالت روشن" : "Light"}
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Split Landing Hero + Admin Login Card */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 lg:py-16 grid lg:grid-cols-12 gap-8 items-center">
        {/* Hero Column */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-7 space-y-6"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg glass-subtle text-xs font-semibold text-blue-700 dark:text-blue-300">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {isFa
                ? "چارچوب سبک و مستقل از مدل برای غنی‌سازی معنایی پیش از بازیابی"
                : "Lightweight Model-Agnostic Pre-Retrieval Semantic Enrichment"}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold leading-tight text-slate-900 dark:text-white">
            {isFa
              ? "پلتفرم پژوهشی و عملیاتی بازیابی اطلاعات PRSE"
              : "PRSE Information Retrieval Research Platform"}
          </h1>

          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
            {isFa
              ? "پیش از اجرای گسترش پرس‌وجو (RM3 و Rocchio) و موتورهای بازیابی (BM25، PyTerrier و Pyserini)، نیت معنایی کاربر را در ۵ مرحله ساختاریافته پالایش کنید، انحراف پرس‌وجو را مهار نمایید و خروجی‌های آماری و کد پایتون ماژولار دریافت کنید."
              : "Refine user search intent across five structured stages prior to query expansion and retrieval, eliminate Query Drift, benchmark against classical and LLM baselines, and export modular Python pipelines."}
          </p>

          {/* 5-Stage Glass Flow Strip */}
          <div className="flex flex-wrap gap-2">
            {pipelineBadges.map((step, idx) => (
              <div
                key={step}
                className="px-3 py-1.5 rounded-lg glass-subtle text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
              >
                <span className="w-4 h-4 rounded bg-blue-600/15 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 font-mono text-[10px] font-bold flex items-center justify-center">
                  {idx + 1}
                </span>
                <span>{step}</span>
              </div>
            ))}
          </div>

          {/* Feature Highlights */}
          <div className="grid sm:grid-cols-3 gap-3 pt-2">
            {highlights.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="glass-panel rounded-xl p-4 space-y-1.5">
                  <Icon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </motion.section>

        {/* Login Card Column */}
        <motion.section
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.38, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-5"
        >
          <div className="glass-panel rounded-2xl p-6 sm:p-7 space-y-5">
            <div className="space-y-1.5">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shadow-md shadow-blue-600/25 mb-3">
                <Lock className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {needsSetup
                  ? isFa
                    ? "تنظیم اولیه رمز ورود ادمین"
                    : "Initial Admin Password Setup"
                  : isFa
                  ? "ورود مدیر سیستم (Admin)"
                  : "Admin Workspace Sign-In"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {needsSetup
                  ? isFa
                    ? "برای ایمن‌سازی ورود در اجرای اول، رمز عبور ادمین را تعیین کنید تا روی سرور رمزنگاری شود."
                    : "Set the administrator password once to secure workspace access on this server."
                  : isFa
                  ? "برای دسترسی به آزمایشگاه پایپلاین، ارزیابی آماری و دستیار PRSE Ai وارد شوید."
                  : "Sign in to access the Pipeline Lab, Empirical Benchmark, and PRSE Ai Assistant."}
              </p>
            </div>

            {checkingStatus ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {isFa ? "در حال بررسی وضعیت احراز هویت..." : "Checking authentication status..."}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="admin-username"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    {isFa ? "نام کاربری" : "Username"}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      id="admin-username"
                      type="text"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      dir="ltr"
                      className="w-full ps-9 pe-3 py-2.5 text-sm rounded-xl glass-subtle text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      placeholder="admin"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-password"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    {isFa ? "کلمه عبور" : "Password"}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      id="admin-password"
                      type={showPass ? "text" : "password"}
                      autoComplete={needsSetup ? "new-password" : "current-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      dir="ltr"
                      className="w-full ps-9 pe-10 py-2.5 text-sm rounded-xl glass-subtle text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((s) => !s)}
                      aria-label={showPass ? "Hide password" : "Show password"}
                      className="absolute top-1/2 -translate-y-1/2 end-2.5 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {needsSetup && (
                  <div>
                    <label
                      htmlFor="admin-confirm-password"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {isFa ? "تکرار کلمه عبور" : "Confirm Password"}
                    </label>
                    <input
                      id="admin-confirm-password"
                      type={showPass ? "text" : "password"}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      dir="ltr"
                      className="w-full px-3 py-2.5 text-sm rounded-xl glass-subtle text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      placeholder="••••••••"
                    />
                  </div>
                )}

                {error && (
                  <div className="flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50/90 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-xl p-3">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <motion.button
                  type="submit"
                  disabled={submitting}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white text-sm font-semibold shadow-md shadow-blue-600/25 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer transition-all"
                >
                  <span>
                    {submitting
                      ? isFa
                        ? "در حال بررسی..."
                        : "Authenticating..."
                      : needsSetup
                      ? isFa
                        ? "ثبت رمز و ورود به آزمایشگاه"
                        : "Save Password & Enter"
                      : isFa
                      ? "ورود به آزمایشگاه PRSE"
                      : "Enter PRSE Workbench"}
                  </span>
                  {isFa ? (
                    <ArrowLeft className="w-4 h-4" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                </motion.button>
              </form>
            )}
          </div>
        </motion.section>
      </main>
    </div>
  );
};
