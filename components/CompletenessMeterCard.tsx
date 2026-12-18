"use client";

import { AlertCircle, ArrowUpRight, Gauge, Maximize2 } from "lucide-react";
import type { CompletenessAssessment } from "@/types/brief";

interface CompletenessMeterCardProps {
  completeness: CompletenessAssessment;
  onOpenDetails: () => void;
}

export function CompletenessMeterCard({
  completeness,
  onOpenDetails,
}: CompletenessMeterCardProps) {
  const score = Math.max(0, Math.min(100, completeness.score));
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  const palette =
    completeness.statusLabel === "Ready for review"
      ? {
          ring: "text-emerald-600 dark:text-emerald-400",
          bar: "bg-gradient-to-r from-teal-600 to-emerald-500",
          badge:
            "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
          panelBg:
            "from-emerald-50/40 via-white to-teal-50/30 dark:from-emerald-950/25 dark:via-[#111a2e] dark:to-teal-950/25",
        }
      : completeness.statusLabel === "Almost ready"
        ? {
            ring: "text-sky-600 dark:text-sky-400",
            bar: "bg-gradient-to-r from-sky-600 to-teal-500",
            badge:
              "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
            panelBg:
              "from-sky-50/40 via-white to-teal-50/30 dark:from-sky-950/25 dark:via-[#111a2e] dark:to-teal-950/25",
          }
        : {
            ring: "text-amber-500 dark:text-amber-400",
            bar: "bg-gradient-to-r from-amber-500 to-orange-500",
            badge:
              "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
            panelBg:
              "from-amber-50/40 via-white to-orange-50/20 dark:from-amber-950/25 dark:via-[#111a2e] dark:to-orange-950/20",
          };

  return (
    <section
      id="completeness-meter"
      aria-labelledby="completeness-heading"
      onClick={onOpenDetails}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenDetails();
        }
      }}
      className={`group scroll-mt-24 cursor-pointer rounded-2xl border border-slate-200/90 bg-gradient-to-br ${palette.panelBg} p-5 shadow-sm transition-all duration-150 hover:border-teal-400/70 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-teal-500/30 dark:border-slate-800 dark:hover:border-teal-600/70 sm:p-6`}
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
        {/* Large Circular Progress Indicator */}
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center lg:w-[360px] lg:shrink-0">
          <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
            <svg className="h-36 w-36 -rotate-90" viewBox="0 0 140 140" aria-hidden="true">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="10"
                className="text-slate-200/70 dark:text-slate-800"
              />
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className={`${palette.ring} transition-all duration-700 ease-out`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-3xl font-extrabold tracking-tight text-[#0b1f3a] dark:text-white">
                {score}%
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Indicative
              </span>
            </div>
          </div>

          <div className="text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Gauge className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
              Completeness Meter
            </div>
            <h3 id="completeness-heading" className="mt-1 text-lg font-bold text-[#0b1f3a] dark:text-white">
              Indicative Completeness Score
            </h3>
            <span
              className={`mt-2 inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${palette.badge}`}
            >
              {completeness.statusLabel}
            </span>
          </div>
        </div>

        {/* Right: Horizontal bar + Why not higher + How to improve */}
        <div className="flex-1 space-y-4">
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {completeness.summary}
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-teal-700 group-hover:underline dark:text-teal-300">
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                Inspect full breakdown ({score}/100)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-700 ease-out ${palette.bar}`}
                style={{ width: `${score}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-[#0b1f3a] dark:text-slate-100">
                <AlertCircle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                Why the score is not higher
              </h4>
              <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                {completeness.whyNotHigher.map((reason) => (
                  <li key={reason} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-[#0b1f3a] dark:text-slate-100">
                <ArrowUpRight className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                Clarify to raise this score
              </h4>
              {completeness.toImprove.length === 0 ? (
                <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">
                  All baseline readiness items are confirmed. Review assumptions and risks before sending.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {completeness.toImprove.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
