"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Gauge,
  HelpCircle,
} from "lucide-react";
import { AutoResizeTextarea } from "@/components/AutoResizeTextarea";
import type { ProjectBrief } from "@/types/brief";

interface BriefOverviewCardProps {
  brief: ProjectBrief;
  onUpdateTitle: (title: string) => void;
  onUpdateSummary: (summary: string) => void;
  onUpdateObjective: (objective: string) => void;
  onUpdateAudience: (audience: string) => void;
  onOpenCompletenessModal: () => void;
}

export function BriefOverviewCard({
  brief,
  onUpdateTitle,
  onUpdateSummary,
  onUpdateObjective,
  onUpdateAudience,
  onOpenCompletenessModal,
}: BriefOverviewCardProps) {
  const highRisks = brief.scopeRisks.filter((r) => r.severity === "High").length;

  return (
    <section
      id="overview"
      aria-labelledby="overview-heading"
      className="scroll-mt-24 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111a2e] sm:p-6"
    >
      <div className="flex flex-col gap-5">
        <div className="border-b border-slate-100 pb-5 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
              {brief.projectCategory}
            </span>
            <span
              title={brief.sourceNote}
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                brief.sourceMode === "ai"
                  ? "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                  : "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {brief.sourceMode === "ai"
                ? `AI Analysis · ${brief.analysisProvider.providerName}`
                : "Rule-Based Preview (Non-AI)"}
            </span>
            {brief.validationClassification === "incomplete_valid_project_idea" && (
              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                Needs Discovery
              </span>
            )}
          </div>

          <input
            id="overview-heading"
            type="text"
            value={brief.briefTitle}
            onChange={(e) => onUpdateTitle(e.target.value)}
            aria-label="Brief title"
            className="mt-2.5 w-full rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-xl font-bold tracking-tight text-[#0b1f3a] transition-colors hover:bg-slate-50 focus:border-teal-500/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/15 dark:text-white dark:hover:bg-slate-800/60 dark:focus:bg-slate-900 sm:text-2xl"
          />

          <AutoResizeTextarea
            value={brief.executiveSummary}
            onChange={(e) => onUpdateSummary(e.target.value)}
            aria-label="Brief short summary"
            className="mt-1.5 w-full rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-sm leading-relaxed text-slate-600 transition-colors hover:bg-slate-50 focus:border-teal-500/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/15 dark:text-slate-300 dark:hover:bg-slate-800/60 dark:focus:bg-slate-900"
          />

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Project Objective
              </span>
              <AutoResizeTextarea
                value={brief.projectObjective}
                onChange={(e) => onUpdateObjective(e.target.value)}
                aria-label="Project objective"
                className="mt-1 w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-xs font-medium leading-relaxed text-[#0b1f3a] focus:border-teal-500/40 focus:bg-white focus:outline-none dark:text-slate-200 dark:focus:bg-slate-900"
              />
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Target Audience
              </span>
              <AutoResizeTextarea
                value={brief.targetAudience}
                onChange={(e) => onUpdateAudience(e.target.value)}
                aria-label="Target audience"
                className="mt-1 w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-xs font-medium leading-relaxed text-[#0b1f3a] focus:border-teal-500/40 focus:bg-white focus:outline-none dark:text-slate-200 dark:focus:bg-slate-900"
              />
            </div>
          </div>

          {brief.contradictionsDetected.length > 0 && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200"
            >
              <p className="font-bold text-rose-900 dark:text-rose-100">
                Contradictory Requirements Flagged
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-4">
                {brief.contradictionsDetected.map((c) => (
                  <li key={c.id}>{c.text}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* 5 Statistic Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <button
            type="button"
            onClick={onOpenCompletenessModal}
            className="group rounded-xl border border-teal-200/80 bg-gradient-to-br from-teal-50/80 to-white p-3.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-xs dark:border-teal-800/70 dark:from-teal-950/40 dark:to-slate-900"
          >
            <div className="flex items-center justify-between text-xs font-medium text-teal-800 dark:text-teal-300">
              <span>Completeness</span>
              <Gauge className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#0b1f3a] dark:text-white">
              {brief.completeness.score}%
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-teal-700 dark:text-teal-400">
              {brief.completeness.statusLabel}
            </p>
          </button>

          <a
            href="#confirmed-requirements"
            className="group rounded-xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/70 to-white p-3.5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-xs dark:border-emerald-800/70 dark:from-emerald-950/40 dark:to-slate-900"
          >
            <div className="flex items-center justify-between text-xs font-medium text-emerald-800 dark:text-emerald-300">
              <span>Confirmed</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#0b1f3a] dark:text-white">
              {brief.confirmedRequirements.length}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Requirements
            </p>
          </a>

          <a
            href="#unclear-information"
            className="group rounded-xl border border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-white p-3.5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-xs dark:border-amber-800/70 dark:from-amber-950/40 dark:to-slate-900"
          >
            <div className="flex items-center justify-between text-xs font-medium text-amber-800 dark:text-amber-300">
              <span>Unclear</span>
              <HelpCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#0b1f3a] dark:text-white">
              {brief.unclearInformation.length}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Unclear items
            </p>
          </a>

          <a
            href="#missing-decisions"
            className="group rounded-xl border border-orange-200/80 bg-gradient-to-br from-orange-50/70 to-white p-3.5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-xs dark:border-orange-800/70 dark:from-orange-950/40 dark:to-slate-900"
          >
            <div className="flex items-center justify-between text-xs font-medium text-orange-800 dark:text-orange-300">
              <span>Missing</span>
              <Compass className="h-4 w-4 text-orange-600 dark:text-orange-400" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#0b1f3a] dark:text-white">
              {brief.missingDecisions.length}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Decisions
            </p>
          </a>

          <a
            href="#scope-risks"
            className="col-span-2 group rounded-xl border border-rose-200/80 bg-gradient-to-br from-rose-50/70 to-white p-3.5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-xs dark:border-rose-800/70 dark:from-rose-950/40 dark:to-slate-900 sm:col-span-1"
          >
            <div className="flex items-center justify-between text-xs font-medium text-rose-800 dark:text-rose-300">
              <span>Risks</span>
              <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#0b1f3a] dark:text-white">
              {brief.scopeRisks.length}
              {highRisks > 0 && (
                <span className="ml-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  ({highRisks} High)
                </span>
              )}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Detected risks
            </p>
          </a>
        </div>
      </div>
    </section>
  );
}
