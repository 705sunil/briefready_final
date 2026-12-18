"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Calculator,
  Clock,
  FileCheck2,
  Loader2,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { AutoResizeTextarea } from "@/components/AutoResizeTextarea";
import {
  DEFAULT_PRICING_PREFERENCES,
  normalizeEstimationDraft,
  recalculateEstimationDraft,
  syncProposalWithEstimation,
} from "@/lib/estimation-proposal-engine";
import type { AnalysisModePreference, SeverityLevel } from "@/types/brief";
import type {
  EffortDisplayUnit,
  EstimationDraft,
  EstimationTask,
  PricingMode,
  ProposalDocument,
  SavedProject,
  SupportedCurrency,
} from "@/types/workspace";

interface EstimationWorkspacePanelProps {
  project: SavedProject;
  modePreference: AnalysisModePreference;
  onSaveEstimation: (projectId: string, estimate: EstimationDraft) => void;
  onSaveEstimateAndProposal: (
    projectId: string,
    estimate: EstimationDraft,
    proposal: ProposalDocument
  ) => void;
  onSwitchToProposal: () => void;
}

const CURRENCIES: Array<{ id: SupportedCurrency; label: string }> = [
  { id: "INR", label: "INR (₹)" },
  { id: "USD", label: "USD ($)" },
  { id: "EUR", label: "EUR (€)" },
  { id: "GBP", label: "GBP (£)" },
];

export function EstimationWorkspacePanel({
  project,
  modePreference,
  onSaveEstimation,
  onSaveEstimateAndProposal,
  onSwitchToProposal,
}: EstimationWorkspacePanelProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const estimate = project.estimation
    ? normalizeEstimationDraft(project.estimation)
    : null;

  const currentCurrency: SupportedCurrency =
    estimate?.currency ?? DEFAULT_PRICING_PREFERENCES.currency;
  const currentPricingMode: PricingMode =
    estimate?.pricingMode ?? DEFAULT_PRICING_PREFERENCES.pricingMode;
  const currentRate = estimate?.rateAmount ?? null;
  const currentContingency =
    estimate?.contingencyPercent ?? DEFAULT_PRICING_PREFERENCES.contingencyPercent;
  const currentUnit: EffortDisplayUnit =
    estimate?.effortUnit ?? DEFAULT_PRICING_PREFERENCES.effortUnit;
  const currentHoursPerDay =
    estimate?.hoursPerDay ?? DEFAULT_PRICING_PREFERENCES.hoursPerDay;

  async function runGeneration(isRegenerate: boolean) {
    if (isLoading) return;
    setIsLoading(true);
    setErrorMsg(null);
    setConfirmResetOpen(false);
    try {
      const res = await fetch("/api/estimate-proposal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brief: project.brief,
          mode: modePreference,
          pricing: isRegenerate
            ? {
                currency: currentCurrency,
                pricingMode: currentPricingMode,
                rateAmount: currentRate,
                contingencyPercent: currentContingency,
                effortUnit: currentUnit,
                hoursPerDay: currentHoursPerDay,
              }
            : DEFAULT_PRICING_PREFERENCES,
        }),
      });
      const data = (await res.json()) as {
        estimation?: EstimationDraft;
        proposal?: ProposalDocument;
        error?: string;
      };
      if (!res.ok || !data.estimation || !data.proposal) {
        throw new Error(data.error || "Failed to generate task estimate.");
      }
      onSaveEstimateAndProposal(project.id, data.estimation, data.proposal);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to generate estimate."
      );
    } finally {
      setIsLoading(false);
    }
  }

  function commitEstimate(nextDraft: EstimationDraft) {
    const recalculated = recalculateEstimationDraft(nextDraft);
    if (project.proposal) {
      const syncedProposal = syncProposalWithEstimation(
        project.proposal,
        recalculated
      );
      onSaveEstimateAndProposal(project.id, recalculated, syncedProposal);
    } else {
      onSaveEstimation(project.id, recalculated);
    }
  }

  function handleRateInputChange(raw: string) {
    if (!estimate) return;
    if (raw.trim() === "") {
      commitEstimate({ ...estimate, rateAmount: null });
      return;
    }
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) return;
    commitEstimate({ ...estimate, rateAmount: num });
  }

  function handleAddTask() {
    if (!estimate) return;
    const newTask: EstimationTask = {
      id: `task-manual-${Date.now()}`,
      name: "New Custom Task",
      description: "Describe concrete deliverable scope...",
      priority: "Medium",
      dependencies: [],
      minHours: 2,
      maxHours: 4,
      isCriticalPath: false,
      phaseLabel: "2. Core Build",
      sourceRequirement: null,
      uncertaintyNote: "Manually added task",
    };
    commitEstimate({
      ...estimate,
      tasks: [...(estimate.tasks ?? []), newTask],
    });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
                Estimation Assistant
              </h3>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                Indicative Estimate — Not a Client Commitment
              </span>
              {estimate?.sourceMode && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    estimate.sourceMode === "ai"
                      ? "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                      : "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {estimate.sourceMode === "ai"
                    ? `AI Analysis · ${estimate.providerName ?? "AI"}`
                    : "Rule-Based Preview"}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Builds a task breakdown strictly from confirmed requirements. Rates are never invented—enter yours below to compute base cost and separate contingency.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {estimate && (
              <button
                type="button"
                onClick={onSwitchToProposal}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1f3a] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <FileCheck2 className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                View Linked Proposal
              </button>
            )}

            {estimate && confirmResetOpen ? (
              <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] dark:border-amber-800 dark:bg-amber-950/40">
                <span className="font-medium text-amber-900 dark:text-amber-200">
                  Overwrite edits?
                </span>
                <button
                  type="button"
                  onClick={() => runGeneration(true)}
                  disabled={isLoading}
                  className="rounded bg-amber-700 px-2 py-0.5 font-semibold text-white"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(false)}
                  className="rounded px-1.5 py-0.5 text-slate-600 dark:text-slate-300"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isLoading}
                onClick={() =>
                  estimate ? setConfirmResetOpen(true) : runGeneration(false)
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                {isLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {estimate ? "Recalculate Draft" : "Generate Indicative Estimate"}
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => runGeneration(Boolean(estimate))}
              className="rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white"
            >
              Retry
            </button>
          </div>
        )}

        {!estimate ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Click <strong>Generate Indicative Estimate</strong> to create a confirmed-scope task breakdown, timeline schedule, and editable cost calculator.
          </div>
        ) : (
          <div className="mt-4 space-y-5 text-xs">
            {/* Commercial & Unit Calculator Bar */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60 sm:grid-cols-2 lg:grid-cols-6">
              <div>
                <label className="block text-[11px] font-bold text-[#0b1f3a] dark:text-slate-200">
                  Currency
                </label>
                <select
                  value={currentCurrency}
                  onChange={(e) =>
                    commitEstimate({
                      ...estimate,
                      currency: e.target.value as SupportedCurrency,
                    })
                  }
                  aria-label="Pricing currency"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0b1f3a] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0b1f3a] dark:text-slate-200">
                  Pricing Model
                </label>
                <select
                  value={currentPricingMode}
                  onChange={(e) =>
                    commitEstimate({
                      ...estimate,
                      pricingMode: e.target.value as PricingMode,
                    })
                  }
                  aria-label="Pricing model"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0b1f3a] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="hourly">Hourly Rate</option>
                  <option value="fixed">Fixed Project Rate</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0b1f3a] dark:text-slate-200">
                  {currentPricingMode === "hourly"
                    ? `Rate / Hour (${currentCurrency})`
                    : `Fixed Fee (${currentCurrency})`}
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={currentRate === null ? "" : currentRate}
                  onChange={(e) => handleRateInputChange(e.target.value)}
                  placeholder="Enter your rate..."
                  aria-label="Freelancer rate amount"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0b1f3a] placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0b1f3a] dark:text-slate-200">
                  Optional Contingency %
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={currentContingency}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 0 && v <= 100) {
                      commitEstimate({ ...estimate, contingencyPercent: v });
                    }
                  }}
                  aria-label="Optional contingency percentage"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0b1f3a] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0b1f3a] dark:text-slate-200">
                  Effort Display
                </label>
                <select
                  value={currentUnit}
                  onChange={(e) =>
                    commitEstimate({
                      ...estimate,
                      effortUnit: e.target.value as EffortDisplayUnit,
                    })
                  }
                  aria-label="Effort unit"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0b1f3a] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="hours">Hours</option>
                  <option value="days">Working Days</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#0b1f3a] dark:text-slate-200">
                  Complexity
                </label>
                <select
                  value={estimate.complexity}
                  onChange={(e) =>
                    commitEstimate({
                      ...estimate,
                      complexity: e.target.value as EstimationDraft["complexity"],
                    })
                  }
                  aria-label="Project complexity"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0b1f3a] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Very High">Very High</option>
                </select>
              </div>
            </div>

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-teal-200/80 bg-teal-50/40 p-3.5 dark:border-teal-900/60 dark:bg-teal-950/20">
                <span className="text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                  Total Indicative Effort
                </span>
                <p className="mt-1 text-base font-bold text-[#0b1f3a] dark:text-white">
                  {estimate.effortRange}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Sum of min–max across {(estimate.tasks ?? []).length} tasks
                </p>
              </div>

              <div className="rounded-xl border border-sky-200/80 bg-sky-50/40 p-3.5 dark:border-sky-900/60 dark:bg-sky-950/20">
                <span className="text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                  Estimated Start-to-Finish
                </span>
                <p className="mt-1 text-base font-bold text-[#0b1f3a] dark:text-white">
                  {estimate.durationRange}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Not a guaranteed calendar date
                </p>
              </div>

              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/20">
                <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                  Base Estimated Cost
                </span>
                <p className="mt-1 text-sm font-bold text-[#0b1f3a] dark:text-white">
                  {estimate.baseCostSummary}
                </p>
              </div>

              <div className="rounded-xl border border-violet-200/80 bg-violet-50/40 p-3.5 dark:border-violet-900/60 dark:bg-violet-950/20">
                <span className="text-[11px] font-semibold text-violet-800 dark:text-violet-300">
                  Optional Contingency (Separate)
                </span>
                <p className="mt-1 text-sm font-bold text-[#0b1f3a] dark:text-white">
                  {estimate.contingencyCostSummary}
                </p>
              </div>
            </div>

            {/* Missing Inputs & Excluded Unclear Requirements */}
            {(estimate.missingForAccurateEstimate.length > 0 ||
              (estimate.unclearExcludedScope?.length ?? 0) > 0) && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/20">
                  <p className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    Missing Inputs Needed Before Final Quote
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700 dark:text-slate-300">
                    {estimate.missingForAccurateEstimate.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3.5 dark:border-rose-900/60 dark:bg-rose-950/20">
                  <p className="flex items-center gap-1.5 font-bold text-rose-900 dark:text-rose-300">
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    Unclear Items Excluded Until Clarified
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700 dark:text-slate-300">
                    {(estimate.unclearExcludedScope?.length ?? 0) > 0 ? (
                      estimate.unclearExcludedScope!.map((u, i) => (
                        <li key={i}>{u}</li>
                      ))
                    ) : (
                      <li>No unclear or conflicting items excluded.</li>
                    )}
                  </ul>
                </div>
              </div>
            )}

            {/* Task Breakdown Editor */}
            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                <div>
                  <h4 className="text-xs font-bold text-[#0b1f3a] dark:text-white">
                    Confirmed-Scope Task Breakdown ({(estimate.tasks ?? []).length})
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Edit hours, priorities, dependencies, or critical-path flags—all effort, timeline, and cost totals recalculate automatically.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleAddTask}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-teal-300"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Task
                </button>
              </div>

              <div className="space-y-2.5">
                {(estimate.tasks ?? []).map((task) => (
                  <div
                    key={task.id}
                    className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={task.name}
                            onChange={(e) =>
                              commitEstimate({
                                ...estimate,
                                tasks: (estimate.tasks ?? []).map((t) =>
                                  t.id === task.id ? { ...t, name: e.target.value } : t
                                ),
                              })
                            }
                            aria-label="Task name"
                            className="min-w-[200px] flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-[#0b1f3a] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          />

                          <select
                            value={task.priority}
                            onChange={(e) =>
                              commitEstimate({
                                ...estimate,
                                tasks: (estimate.tasks ?? []).map((t) =>
                                  t.id === task.id
                                    ? { ...t, priority: e.target.value as SeverityLevel }
                                    : t
                                ),
                              })
                            }
                            aria-label="Task priority"
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-900"
                          >
                            <option value="High">High</option>
                            <option value="Medium">Medium</option>
                            <option value="Low">Low</option>
                          </select>

                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                            <input
                              type="checkbox"
                              checked={task.isCriticalPath}
                              onChange={(e) =>
                                commitEstimate({
                                  ...estimate,
                                  tasks: (estimate.tasks ?? []).map((t) =>
                                    t.id === task.id
                                      ? { ...t, isCriticalPath: e.target.checked }
                                      : t
                                  ),
                                })
                              }
                            />
                            Critical Path
                          </label>
                        </div>

                        <AutoResizeTextarea
                          value={task.description}
                          onChange={(e) =>
                            commitEstimate({
                              ...estimate,
                              tasks: (estimate.tasks ?? []).map((t) =>
                                t.id === task.id
                                  ? { ...t, description: e.target.value }
                                  : t
                              ),
                            })
                          }
                          aria-label="Task description"
                          className="w-full rounded-md border border-slate-200/80 bg-white px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        />

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                          <div>
                            <span className="text-[10px] font-bold uppercase text-slate-400">
                              Min Hrs
                            </span>
                            <input
                              type="number"
                              min={0}
                              step="0.5"
                              value={task.minHours}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                if (!Number.isFinite(val) || val < 0) return;
                                commitEstimate({
                                  ...estimate,
                                  tasks: (estimate.tasks ?? []).map((t) =>
                                    t.id === task.id
                                      ? {
                                          ...t,
                                          minHours: val,
                                          maxHours: Math.max(val, t.maxHours),
                                        }
                                      : t
                                  ),
                                });
                              }}
                              aria-label="Minimum hours"
                              className="mt-0.5 w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
                            />
                          </div>

                          <div>
                            <span className="text-[10px] font-bold uppercase text-slate-400">
                              Max Hrs
                            </span>
                            <input
                              type="number"
                              min={0}
                              step="0.5"
                              value={task.maxHours}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                if (!Number.isFinite(val) || val < 0) return;
                                commitEstimate({
                                  ...estimate,
                                  tasks: (estimate.tasks ?? []).map((t) =>
                                    t.id === task.id ? { ...t, maxHours: val } : t
                                  ),
                                });
                              }}
                              aria-label="Maximum hours"
                              className="mt-0.5 w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <span className="text-[10px] font-bold uppercase text-slate-400">
                              Dependencies (comma-separated)
                            </span>
                            <input
                              type="text"
                              value={task.dependencies.join(", ")}
                              onChange={(e) =>
                                commitEstimate({
                                  ...estimate,
                                  tasks: (estimate.tasks ?? []).map((t) =>
                                    t.id === task.id
                                      ? {
                                          ...t,
                                          dependencies: e.target.value
                                            .split(",")
                                            .map((s) => s.trim())
                                            .filter(Boolean),
                                        }
                                      : t
                                  ),
                                })
                              }
                              aria-label="Task dependencies"
                              className="mt-0.5 w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                            />
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          commitEstimate({
                            ...estimate,
                            tasks: (estimate.tasks ?? []).filter(
                              (t) => t.id !== task.id
                            ),
                          })
                        }
                        aria-label="Remove task"
                        className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Task-Wise Indicative Timeline Schedule */}
            {(estimate.timelineSchedule?.length ?? 0) > 0 && (
              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                    <h4 className="text-xs font-bold text-[#0b1f3a] dark:text-white">
                      Task-Wise Indicative Timeline &amp; Critical Path
                    </h4>
                  </div>
                  <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                    {estimate.durationRange}
                  </span>
                </div>

                <div className="space-y-2">
                  {estimate.timelineSchedule!.map((phase) => (
                    <div
                      key={phase.id}
                      className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60 sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[#0b1f3a] dark:text-white">
                            {phase.phase}
                          </span>
                          {phase.hasCriticalTask && (
                            <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                              Critical Path
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                          Tasks: {phase.tasks.join(" · ")}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Depends on: {phase.dependsOn}
                        </p>
                      </div>

                      <span className="shrink-0 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-900 dark:border-sky-800 dark:bg-slate-800 dark:text-sky-200">
                        {phase.durationRange}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                  {estimate.timelineDisclaimer}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
