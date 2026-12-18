"use client";

import { useEffect } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Compass,
  Gauge,
  HelpCircle,
  X,
} from "lucide-react";
import type { ProjectBrief } from "@/types/brief";

interface CompletenessModalProps {
  isOpen: boolean;
  brief: ProjectBrief;
  onClose: () => void;
}

export function CompletenessModal({
  isOpen,
  brief,
  onClose,
}: CompletenessModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const { completeness, readinessChecklist } = brief;
  const score = Math.max(0, Math.min(100, completeness.score));
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  const confirmedReadiness = readinessChecklist.filter((r) => r.completed).length;
  const totalReadiness = readinessChecklist.length || 8;
  const basePercent = Math.round((confirmedReadiness / totalReadiness) * 100);
  const highRisks = brief.scopeRisks.filter((r) => r.severity === "High").length;
  const riskPenalty = highRisks * 4;
  const unclearPenalty = Math.max(0, brief.unclearInformation.length - 1) * 2;
  const totalPenalty = Math.min(18, riskPenalty + unclearPenalty);

  const ringClass =
    completeness.statusLabel === "Ready for review"
      ? "text-emerald-600 dark:text-emerald-400"
      : completeness.statusLabel === "Almost ready"
        ? "text-sky-600 dark:text-sky-400"
        : "text-amber-500 dark:text-amber-400";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="completeness-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-xs sm:p-6"
    >
      <div className="animate-fade-up flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700/80 dark:bg-[#0f172a]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
              <Gauge className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="completeness-modal-title"
                className="text-base font-bold text-[#0b1f3a] dark:text-slate-100"
              >
                Completeness Score Breakdown
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Indicative score calculated directly from confirmed readiness, risks, and unclear details.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close completeness breakdown"
            className="rounded-xl p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#0b1f3a] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5 sm:p-6">
          {/* Score Visualization & Formula Breakdown */}
          <div className="grid grid-cols-1 gap-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-900/60 lg:grid-cols-12 lg:items-center">
            <div className="flex flex-col items-center gap-3 sm:flex-row lg:col-span-5">
              <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
                <svg className="h-36 w-36 -rotate-90" viewBox="0 0 140 140" aria-hidden="true">
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="10"
                    className="text-slate-200 dark:text-slate-800"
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
                    className={`${ringClass} transition-all duration-700 ease-out`}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-extrabold text-[#0b1f3a] dark:text-white">
                    {score}%
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Indicative
                  </span>
                </div>
              </div>

              <div>
                <span className="inline-flex rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                  {completeness.statusLabel}
                </span>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {completeness.summary}
                </p>
              </div>
            </div>

            {/* Calculation Breakdown */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/60 lg:col-span-7">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Score Calculation Breakdown
              </h3>
              <div className="mt-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">
                    Confirmed Readiness Factors ({confirmedReadiness}/{totalReadiness} dimensions)
                  </span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    +{basePercent}%
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">
                    High-Severity Scope Risk Adjustment ({highRisks} high risks)
                  </span>
                  <span className="font-bold text-rose-600 dark:text-rose-400">
                    -{Math.min(18, riskPenalty)}%
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">
                    Ambiguity Adjustment ({brief.unclearInformation.length} unclear items)
                  </span>
                  <span className="font-bold text-amber-600 dark:text-amber-400">
                    -{Math.max(0, totalPenalty - Math.min(18, riskPenalty))}%
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
                  <span className="font-bold text-[#0b1f3a] dark:text-white">
                    Resulting Indicative Score
                  </span>
                  <span className="text-sm font-extrabold text-teal-700 dark:text-teal-300">
                    {score}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Reasons & Actions */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4 dark:border-amber-900/60 dark:bg-amber-950/20">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-[#0b1f3a] dark:text-amber-200">
                <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                Specific Reasons Affecting Score
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                {completeness.whyNotHigher.length > 0 ? (
                  completeness.whyNotHigher.map((r, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                      <span>{r}</span>
                    </li>
                  ))
                ) : (
                  <li>All baseline scoping criteria are present.</li>
                )}
              </ul>
            </div>

            <div className="rounded-xl border border-teal-200/80 bg-teal-50/40 p-4 dark:border-teal-900/60 dark:bg-teal-950/20">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-[#0b1f3a] dark:text-teal-200">
                <ArrowUpRight className="h-4 w-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                Actions to Improve Project Readiness
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                {completeness.toImprove.length > 0 ? (
                  completeness.toImprove.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
                      <span>{item}</span>
                    </li>
                  ))
                ) : (
                  <li>Confirm assumptions and send final scope sign-off.</li>
                )}
              </ul>
            </div>
          </div>

          {/* 4-Panel Analysis Summary: Confirmed, Missing, Unclear, Risks */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/50">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Confirmed Requirements ({brief.confirmedRequirements.length})
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                {brief.confirmedRequirements.length > 0 ? (
                  brief.confirmedRequirements.map((r) => (
                    <li key={r.id} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                      <span>{r.text}</span>
                    </li>
                  ))
                ) : (
                  <li>None recorded.</li>
                )}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/50">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-orange-800 dark:text-orange-300">
                <Compass className="h-4 w-4" aria-hidden="true" />
                Missing Decisions ({brief.missingDecisions.length})
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                {brief.missingDecisions.length > 0 ? (
                  brief.missingDecisions.map((m) => (
                    <li key={m.id} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-orange-500" />
                      <span>{m.text}</span>
                    </li>
                  ))
                ) : (
                  <li>None flagged.</li>
                )}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/50">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                <HelpCircle className="h-4 w-4" aria-hidden="true" />
                Unclear Information ({brief.unclearInformation.length})
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                {brief.unclearInformation.length > 0 ? (
                  brief.unclearInformation.map((u) => (
                    <li key={u.id} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                      <span>{u.text}</span>
                    </li>
                  ))
                ) : (
                  <li>None flagged.</li>
                )}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/50">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-rose-800 dark:text-rose-300">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                Risk Factors ({brief.scopeRisks.length})
              </h3>
              <ul className="mt-2.5 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                {brief.scopeRisks.length > 0 ? (
                  brief.scopeRisks.map((risk) => (
                    <li key={risk.id} className="flex items-start gap-2">
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          risk.severity === "High"
                            ? "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300"
                            : risk.severity === "Medium"
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                              : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                        }`}
                      >
                        {risk.severity}
                      </span>
                      <span>{risk.title}</span>
                    </li>
                  ))
                ) : (
                  <li>No risk factors flagged.</li>
                )}
              </ul>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-slate-200 px-5 py-3.5 dark:border-slate-800 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#0b1f3a] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#143460] dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            Close Breakdown
          </button>
        </div>
      </div>
    </div>
  );
}
