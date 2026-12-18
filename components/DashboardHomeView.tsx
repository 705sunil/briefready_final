"use client";

import {
  ArrowRight,
  FolderKanban,
  Gauge,
  MessageSquare,
  PlusCircle,
} from "lucide-react";
import type { AppSectionView, SavedProject } from "@/types/workspace";

interface DashboardHomeViewProps {
  projects: SavedProject[];
  onNavigate: (view: AppSectionView) => void;
  onOpenProject: (projectId: string) => void;
}

export function DashboardHomeView({
  projects,
  onNavigate,
  onOpenProject,
}: DashboardHomeViewProps) {
  const avgCompleteness =
    projects.length > 0
      ? Math.round(
          projects.reduce((sum, p) => sum + p.brief.completeness.score, 0) /
            projects.length
        )
      : 0;

  const openQuestionsCount = projects.reduce(
    (sum, p) =>
      sum +
      p.brief.questionsForClient.filter(
        (q) => q.status === "Pending" || q.status === "Sent"
      ).length,
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111a2e] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0b1f3a] dark:text-white">
            Freelancer Scoping Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Manage client project briefs, track scope changes, send clarification questions, and export reports.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("new-analysis")}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0b1f3a] to-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md dark:from-teal-600 dark:to-sky-700"
        >
          <PlusCircle className="h-4 w-4 text-teal-300 dark:text-white" aria-hidden="true" />
          New Analysis
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Saved Projects</span>
            <FolderKanban className="h-4 w-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold text-[#0b1f3a] dark:text-white">
            {projects.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Active client briefs in workspace
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Average Indicative Completeness</span>
            <Gauge className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold text-[#0b1f3a] dark:text-white">
            {projects.length > 0 ? `${avgCompleteness}%` : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Across saved project briefs
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Open Client Questions</span>
            <MessageSquare className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold text-[#0b1f3a] dark:text-white">
            {openQuestionsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Pending or sent across projects
          </p>
        </div>
      </div>

      {/* Recent Projects */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111a2e] sm:p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3.5 dark:border-slate-800">
          <h2 className="text-base font-bold text-[#0b1f3a] dark:text-white">
            Recent Projects
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("projects")}
            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
          >
            View all projects
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {projects.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No saved projects yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Run an analysis in New Analysis and click Save to My Projects to track versions, scope changes, and proposals.
            </p>
            <button
              type="button"
              onClick={() => onNavigate("new-analysis")}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0b1f3a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#143460] dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              Start Your First Analysis
            </button>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {projects.slice(0, 4).map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => onOpenProject(project.id)}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-left transition-all hover:border-teal-300 hover:bg-teal-50/30 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-teal-700 dark:hover:bg-teal-950/20"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {project.status}
                    </span>
                    <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                      {project.brief.completeness.score}% indicative
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-sm font-bold text-[#0b1f3a] dark:text-white">
                    {project.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                    {project.brief.executiveSummary}
                  </p>
                </div>
                <p className="mt-3 text-[11px] text-slate-400 dark:text-slate-500">
                  Updated {new Date(project.updatedAt).toLocaleString()}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
