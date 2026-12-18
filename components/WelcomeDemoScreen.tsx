"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GitCompare,
  Loader2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";

const DEMO_HIGHLIGHTS = [
  {
    icon: FileText,
    title: "Structured Brief Analysis",
    detail: "Extract confirmed requirements, unclear gaps, risks & client questions with source quotes.",
  },
  {
    icon: GitCompare,
    title: "Scope Change Detection",
    detail: "Compare original vs. revised client requests for budget, quantity & timeline shifts.",
  },
  {
    icon: Calculator,
    title: "Estimates, Proposals & Approvals",
    detail: "Generate editable proposals, export multi-page PDFs & preview client sign-off links.",
  },
];

export function WelcomeDemoScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [enteringDemo, setEnteringDemo] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);
  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const searchKey = searchParams.toString();

  useEffect(() => {
    router.prefetch("/dashboard?demo=1");

    const resetEntryState = () => {
      if (navTimerRef.current) {
        clearTimeout(navTimerRef.current);
        navTimerRef.current = null;
      }
      setEnteringDemo(false);
    };

    resetEntryState();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        resetEntryState();
      }
    };

    window.addEventListener("pageshow", resetEntryState);
    window.addEventListener("popstate", resetEntryState);
    window.addEventListener("focus", resetEntryState);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (navTimerRef.current) {
        clearTimeout(navTimerRef.current);
        navTimerRef.current = null;
      }
      window.removeEventListener("pageshow", resetEntryState);
      window.removeEventListener("popstate", resetEntryState);
      window.removeEventListener("focus", resetEntryState);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [pathname, searchKey, router]);

  function handleExploreWorkspace() {
    if (enteringDemo) return;
    setEntryError(null);
    setEnteringDemo(true);

    if (navTimerRef.current) {
      clearTimeout(navTimerRef.current);
    }
    // Fail-safe recovery if client navigation stalls or is interrupted
    navTimerRef.current = setTimeout(() => {
      navTimerRef.current = null;
      setEnteringDemo(false);
      setEntryError(
        "Workspace navigation took longer than expected. Please click Explore BriefReady to try again."
      );
    }, 6000);

    try {
      router.push("/dashboard?demo=1");
    } catch {
      if (navTimerRef.current) {
        clearTimeout(navTimerRef.current);
        navTimerRef.current = null;
      }
      setEnteringDemo(false);
      setEntryError(
        "Unable to open the workspace right now. Please try again."
      );
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#f4f7fb] text-[#0b1f3a] dark:bg-[#090e1a] dark:text-slate-100">
      {/* Subtle decorative gradient aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-teal-500/10 via-sky-500/5 to-transparent dark:from-teal-500/10 dark:via-sky-500/5"
      />

      <header className="relative z-10 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-[#0d1424]/90">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0b1f3a] via-[#133863] to-teal-700 text-teal-200 shadow-sm dark:from-teal-700 dark:to-sky-800 dark:text-white">
              <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-base font-bold tracking-tight text-[#0b1f3a] dark:text-white">
                BriefReady
              </span>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Project Scoping &amp; Client Approval Workspace
              </span>
            </div>
          </div>

          <ThemeToggle compact />
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-10 sm:px-6 sm:py-14">
        <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Welcome Intro */}
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/90 px-3.5 py-1 text-xs font-semibold text-teal-800 dark:border-teal-800/80 dark:bg-teal-950/50 dark:text-teal-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Freelancer Scoping &amp; Client Alignment Platform
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-bold tracking-tight text-[#0b1f3a] dark:text-white sm:text-4xl lg:text-[2.6rem] lg:leading-[1.15]">
                Welcome to BriefReady
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
                Your workspace for structured project briefs, scope analysis, freelancer proposals and client approvals.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              {DEMO_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-white/80 p-3.5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]/85"
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-600/10 text-teal-700 dark:bg-teal-500/15 dark:text-teal-400">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
                        {item.title}
                      </h2>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Prominent Card: Quick Access for Judges */}
          <aside
            aria-labelledby="judges-demo-heading"
            className="rounded-3xl border border-teal-200/90 bg-gradient-to-br from-white via-teal-50/40 to-sky-50/60 p-6 shadow-lg shadow-slate-200/60 dark:border-teal-800/70 dark:from-[#111a2e] dark:via-[#111a2e] dark:to-teal-950/30 dark:shadow-none sm:p-7 lg:col-span-5"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0b1f3a] to-teal-700 text-white shadow-sm dark:from-teal-600 dark:to-sky-700">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="judges-demo-heading"
                  className="text-lg font-bold tracking-tight text-[#0b1f3a] dark:text-white"
                >
                  Quick Access for Judges
                </h2>
                <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                  Instant Sample Workspace
                </span>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Jump straight into BriefReady with curated sample client briefs, scope comparisons, estimates, and proposals. No sign-up, password, or registration required.
            </p>

            <div className="mt-5 space-y-2 rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-xs dark:border-slate-800 dark:bg-slate-900/70">
              <p className="font-semibold text-[#0b1f3a] dark:text-slate-100">
                Included in the demo environment:
              </p>
              <ul className="space-y-1.5 text-slate-600 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  <span>3 pre-scoped sample projects (E-Commerce, Mobile, Portfolio)</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  <span>Live brief analyzer, scope diff, estimation &amp; PDF exports</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  <span>Interactive client review portal preview</span>
                </li>
              </ul>
            </div>

            {entryError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                <span>{entryError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleExploreWorkspace}
              disabled={enteringDemo}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0b1f3a] via-[#133863] to-teal-700 px-5 py-3.5 text-sm font-semibold text-white shadow-md shadow-teal-900/10 transition-all hover:-translate-y-0.5 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-75 dark:from-teal-600 dark:via-teal-600 dark:to-sky-700"
            >
              {enteringDemo ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Opening BriefReady...
                </>
              ) : (
                <>
                  Explore BriefReady
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>

            <div className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" aria-hidden="true" />
              <span>
                Opens an isolated demo session in your browser. Private user accounts remain protected and separate from demo data.
              </span>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
