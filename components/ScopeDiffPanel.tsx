"use client";

import { useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Columns2,
  Copy,
  Download,
  Edit3,
  GitCompare,
  HelpCircle,
  Loader2,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { AutoResizeTextarea } from "@/components/AutoResizeTextarea";
import { verifyExactQuote } from "@/lib/ai/verify-evidence";
import { copyTextToClipboard } from "@/lib/clipboard";
import { downloadScopeDiffAsPdf } from "@/lib/export-pdf";
import {
  formatBaselineFromBrief,
  formatScopeDiffForCopy,
  normalizeScopeDiffReport,
} from "@/lib/scope-diff-engine";
import type { AnalysisModePreference } from "@/types/brief";
import type {
  SavedProject,
  ScopeBaselineSource,
  ScopeDiffReport,
  ScopeParameterCategory,
} from "@/types/workspace";

interface ScopeDiffPanelProps {
  project: SavedProject;
  modePreference: AnalysisModePreference;
  onAddScopeDiff: (projectId: string, diff: ScopeDiffReport) => void;
  onUpdateScopeDiff: (projectId: string, diff: ScopeDiffReport) => void;
  onDeleteScopeDiff: (projectId: string, diffId: string) => void;
}

interface DiffApiErrorState {
  headline?: string;
  message: string;
  suggestion?: string;
}

const PARAM_CATEGORIES: ScopeParameterCategory[] = [
  "Quantity",
  "Price / Budget",
  "Deadline / Timeline",
  "Scale / Limit",
];

function normalizeCompareText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function QuoteVerificationBadge({
  quote,
  sourceText,
  sourceLabel,
}: {
  quote: string | null;
  sourceText: string;
  sourceLabel: string;
}) {
  if (!quote) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
        No verbatim quote
      </span>
    );
  }

  const isExact = Boolean(verifyExactQuote(sourceText, quote));
  return isExact ? (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
      Verified in {sourceLabel}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
      Unverified in {sourceLabel}
    </span>
  );
}

export function ScopeDiffPanel({
  project,
  modePreference,
  onAddScopeDiff,
  onUpdateScopeDiff,
  onDeleteScopeDiff,
}: ScopeDiffPanelProps) {
  const [baselineSource, setBaselineSource] =
    useState<ScopeBaselineSource>("original-request");
  const [revisedText, setRevisedText] = useState("");
  const [showBaselinePreview, setShowBaselinePreview] = useState(false);
  const [diffLoading, setDiffLoading] = useState(false);
  const [diffError, setDiffError] = useState<DiffApiErrorState | null>(null);

  const [editingDiffId, setEditingDiffId] = useState<string | null>(null);
  const [expandedTextDiffId, setExpandedTextDiffId] = useState<string | null>(null);
  const [copiedDiffId, setCopiedDiffId] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const approvedBriefBaseline = formatBaselineFromBrief(project.brief);
  const activeBaselineText =
    baselineSource === "approved-brief"
      ? approvedBriefBaseline
      : project.originalRequestText;

  async function handleRunScopeDiff() {
    const trimmedRevised = revisedText.trim();
    if (trimmedRevised.length < 5) {
      setDiffError({
        headline: "Revised request is too short",
        message: "Paste a revised client request (at least 5 characters) to compare.",
      });
      return;
    }

    // Detect repeated identical submission for the same baseline
    const alreadySubmitted = project.scopeDiffs.find(
      (existing) =>
        (existing.baselineSource ?? "original-request") === baselineSource &&
        normalizeCompareText(existing.revisedRequestText) ===
          normalizeCompareText(trimmedRevised)
    );
    if (alreadySubmitted) {
      setDiffError({
        headline: "Duplicate scope comparison skipped",
        message:
          "This exact revised request was already compared against the selected baseline. Modify the revised text to run a new comparison or inspect the existing card below.",
      });
      return;
    }

    setDiffLoading(true);
    setDiffError(null);
    try {
      const res = await fetch("/api/scope-diff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalRequestText: activeBaselineText,
          revisedRequestText: trimmedRevised,
          baselineSource,
          mode: modePreference,
        }),
      });
      const data = (await res.json()) as {
        diff?: ScopeDiffReport;
        error?: string;
        headline?: string;
        suggestion?: string;
      };
      if (!res.ok || !data.diff) {
        setDiffError({
          headline: data.headline,
          message: data.error || "Scope comparison failed.",
          suggestion: data.suggestion,
        });
        return;
      }
      onAddScopeDiff(project.id, data.diff);
      setRevisedText("");
    } catch (err) {
      setDiffError({
        message: err instanceof Error ? err.message : "Failed to compare scope.",
      });
    } finally {
      setDiffLoading(false);
    }
  }

  async function handleCopyDiff(diff: ScopeDiffReport) {
    setExportError(null);
    const text = formatScopeDiffForCopy(
      project.name,
      diff,
      project.originalRequestText
    );
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedDiffId(diff.id);
      setTimeout(() => setCopiedDiffId(null), 1800);
    } else {
      setExportError("Clipboard permission unavailable.");
    }
  }

  async function handleExportDiffPdf(diff: ScopeDiffReport) {
    setExportError(null);
    try {
      await downloadScopeDiffAsPdf(
        project.name,
        diff,
        project.originalRequestText
      );
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "Failed to export scope comparison PDF."
      );
    }
  }

  function commitNormalizedUpdate(
    rawDiff: ScopeDiffReport,
    updater: (
      normalized: ReturnType<typeof normalizeScopeDiffReport>
    ) => ScopeDiffReport
  ) {
    const normalized = normalizeScopeDiffReport(
      rawDiff,
      project.originalRequestText
    );
    const updated = updater(normalized);
    // Keep legacy summary arrays in sync with rich structured arrays
    const addedList = updated.addedItems?.map((a) => a.description) ?? updated.addedRequirements;
    const removedList =
      updated.removedItems?.map((r) => r.description) ?? updated.removedRequirements;
    const modList = [
      ...(updated.parameterChanges?.map(
        (p) => `${p.parameter}: "${p.originalValue}" -> "${p.revisedValue}"`
      ) ?? []),
      ...(updated.modifiedItems?.map(
        (m) => `${m.aspect}: "${m.originalValue}" -> "${m.revisedValue}"`
      ) ?? []),
    ];
    onUpdateScopeDiff(project.id, {
      ...updated,
      addedRequirements: addedList,
      removedRequirements: removedList,
      modifiedRequirements: modList,
    });
  }

  return (
    <div className="space-y-4">
      {/* Input Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
              Intelligent Scope Change Detection
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Compare your original request or approved brief against a revised client message. Factual diffs are verified against source text and separated from indicative impact notes.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowBaselinePreview((v) => !v)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
            {showBaselinePreview ? "Hide Baseline" : "Inspect Baseline"}
          </button>
        </div>

        {/* Baseline Selector */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Baseline:
          </span>
          {(
            [
              { id: "original-request", label: "Original Client Request" },
              { id: "approved-brief", label: "Approved / Edited Brief Scope" },
            ] as const
          ).map((opt) => {
            const active = baselineSource === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setBaselineSource(opt.id);
                  setDiffError(null);
                }}
                className={`rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? "border-teal-600 bg-teal-50 text-teal-900 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div
          className={`mt-3 grid grid-cols-1 gap-3 ${
            showBaselinePreview ? "lg:grid-cols-2" : ""
          }`}
        >
          {showBaselinePreview && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/70">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Active Baseline (
                {baselineSource === "approved-brief"
                  ? "Approved Brief Scope"
                  : "Original Request"}
                )
              </p>
              <pre className="mt-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {activeBaselineText}
              </pre>
            </div>
          )}

          <div>
            <label htmlFor="revised-scope-textarea" className="sr-only">
              Revised client request
            </label>
            <textarea
              id="revised-scope-textarea"
              value={revisedText}
              onChange={(e) => {
                setRevisedText(e.target.value);
                if (diffError) setDiffError(null);
              }}
              rows={5}
              placeholder="Paste the client's updated or revised request here (e.g., expanded product count, changed budget or deadline, added checkout/payment features, or removed scope)..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed text-[#0b1f3a] focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {diffError && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200"
          >
            {diffError.headline && (
              <p className="font-bold text-rose-900 dark:text-rose-100">
                {diffError.headline}
              </p>
            )}
            <p className={diffError.headline ? "mt-0.5" : ""}>{diffError.message}</p>
            {diffError.suggestion && (
              <p className="mt-1 text-rose-700 dark:text-rose-300">
                <strong>Suggestion:</strong> {diffError.suggestion}
              </p>
            )}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">
            {revisedText.trim().length.toLocaleString()} / 15,000 chars
          </span>

          <div className="flex items-center gap-2">
            {revisedText.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setRevisedText("");
                  setDiffError(null);
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Clear
              </button>
            )}

            <button
              type="button"
              onClick={handleRunScopeDiff}
              disabled={diffLoading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b1f3a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#143460] disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {diffLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Detect Scope Changes
            </button>
          </div>
        </div>
      </div>

      {exportError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
        >
          {exportError}
        </div>
      )}

      {/* Saved Comparisons */}
      {project.scopeDiffs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-[#111a2e]/70 dark:text-slate-400">
          No scope comparisons yet. Paste a revised client message above to detect additions, removals, quantity/budget/deadline shifts, scope creep risks, and indicative impact.
        </div>
      ) : (
        project.scopeDiffs.map((rawDiff) => {
          const diff = normalizeScopeDiffReport(
            rawDiff,
            project.originalRequestText
          );
          const isEditing = editingDiffId === diff.id;
          const showTexts = expandedTextDiffId === diff.id;

          return (
            <div
              key={diff.id}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]"
            >
              {/* Card Header & Actions */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#0b1f3a] dark:text-white">
                      Scope Comparison
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        diff.sourceMode === "ai"
                          ? "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                          : "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {diff.sourceMode === "ai"
                        ? `AI Analysis${diff.providerName ? ` · ${diff.providerName}` : ""}`
                        : "Rule-Based Preview"}
                    </span>
                    <span className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                      Baseline:{" "}
                      {diff.baselineSource === "approved-brief"
                        ? "Approved Brief"
                        : "Original Request"}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        diff.hasMeaningfulChanges
                          ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                          : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                      }`}
                    >
                      {diff.hasMeaningfulChanges
                        ? "Changes Detected"
                        : "No Meaningful Changes"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Analyzed {new Date(diff.analyzedAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedTextDiffId(showTexts ? null : diff.id)
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Columns2 className="h-3 w-3" aria-hidden="true" />
                    {showTexts ? "Hide Texts" : "Side-by-Side Texts"}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setEditingDiffId(isEditing ? null : diff.id)
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                      isEditing
                        ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/60 dark:text-teal-200"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    <Edit3 className="h-3 w-3" aria-hidden="true" />
                    {isEditing ? "Done Editing" : "Edit"}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyDiff(diff)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {copiedDiffId === diff.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportDiffPdf(diff)}
                    className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-900 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200 dark:hover:bg-teal-900/50"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    PDF
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteScopeDiff(project.id, diff.id)}
                    aria-label="Delete scope comparison"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Change Summary */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/60">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Detected Factual Summary
                </span>
                {isEditing ? (
                  <AutoResizeTextarea
                    value={diff.changeSummary}
                    onChange={(e) =>
                      commitNormalizedUpdate(diff, (cur) => ({
                        ...cur,
                        changeSummary: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#0b1f3a] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                ) : (
                  <p className="mt-1 font-medium text-[#0b1f3a] dark:text-slate-100">
                    {diff.changeSummary}
                  </p>
                )}
              </div>

              {/* Side-by-Side Source Texts */}
              {showTexts && (
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/40 md:grid-cols-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Original Baseline
                    </p>
                    <pre className="mt-1.5 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-2.5 font-sans text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                      {diff.baselineText}
                    </pre>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                      Revised Request
                    </p>
                    <pre className="mt-1.5 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-teal-200 bg-white p-2.5 font-sans text-xs leading-relaxed text-slate-700 dark:border-teal-900 dark:bg-slate-900 dark:text-slate-300">
                      {diff.revisedRequestText}
                    </pre>
                  </div>
                </div>
              )}

              {/* FACTUAL SECTION 1: Parameter Changes (Side-by-Side Original vs Revised) */}
              <div className="rounded-xl border border-slate-200/90 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ArrowLeftRight className="h-4 w-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                    <h4 className="text-xs font-bold text-[#0b1f3a] dark:text-white">
                      Quantity, Price, Budget &amp; Deadline Changes ({diff.parameterChanges.length})
                    </h4>
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      Detected Fact
                    </span>
                  </div>

                  {isEditing && (
                    <button
                      type="button"
                      onClick={() =>
                        commitNormalizedUpdate(diff, (cur) => ({
                          ...cur,
                          parameterChanges: [
                            ...cur.parameterChanges,
                            {
                              id: `param-manual-${Date.now()}`,
                              category: "Quantity",
                              parameter: "Updated parameter",
                              originalValue: "",
                              revisedValue: "",
                              originalQuote: null,
                              revisedQuote: null,
                              originalVerified: false,
                              revisedVerified: false,
                              directionNote: "Manually added",
                            },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-teal-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-teal-300"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      Add Shift
                    </button>
                  )}
                </div>

                {diff.parameterChanges.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    No quantity, budget, price, or deadline shifts detected.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {diff.parameterChanges.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/70"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {isEditing ? (
                              <>
                                <select
                                  value={p.category}
                                  onChange={(e) =>
                                    commitNormalizedUpdate(diff, (cur) => ({
                                      ...cur,
                                      parameterChanges: cur.parameterChanges.map((row) =>
                                        row.id === p.id
                                          ? {
                                              ...row,
                                              category: e.target.value as ScopeParameterCategory,
                                            }
                                          : row
                                      ),
                                    }))
                                  }
                                  className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-800"
                                >
                                  {PARAM_CATEGORIES.map((c) => (
                                    <option key={c} value={c}>
                                      {c}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  value={p.parameter}
                                  onChange={(e) =>
                                    commitNormalizedUpdate(diff, (cur) => ({
                                      ...cur,
                                      parameterChanges: cur.parameterChanges.map((row) =>
                                        row.id === p.id
                                          ? { ...row, parameter: e.target.value }
                                          : row
                                      ),
                                    }))
                                  }
                                  className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
                                />
                              </>
                            ) : (
                              <>
                                <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                                  {p.category}
                                </span>
                                <span className="font-bold text-[#0b1f3a] dark:text-white">
                                  {p.parameter}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                              {p.directionNote}
                            </span>
                            {isEditing && (
                              <button
                                type="button"
                                onClick={() =>
                                  commitNormalizedUpdate(diff, (cur) => ({
                                    ...cur,
                                    parameterChanges: cur.parameterChanges.filter(
                                      (row) => row.id !== p.id
                                    ),
                                  }))
                                }
                                aria-label="Remove parameter shift"
                                className="rounded p-0.5 text-slate-400 hover:text-rose-600"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Side-by-Side Original vs Revised Values */}
                        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950/50">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Original Value
                              </span>
                              <QuoteVerificationBadge
                                quote={p.originalQuote}
                                sourceText={diff.baselineText}
                                sourceLabel="Original"
                              />
                            </div>
                            {isEditing ? (
                              <input
                                type="text"
                                value={p.originalValue}
                                onChange={(e) =>
                                  commitNormalizedUpdate(diff, (cur) => ({
                                    ...cur,
                                    parameterChanges: cur.parameterChanges.map((row) =>
                                      row.id === p.id
                                        ? { ...row, originalValue: e.target.value }
                                        : row
                                    ),
                                  }))
                                }
                                className="mt-1 w-full rounded border border-slate-200 px-2 py-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
                              />
                            ) : (
                              <p className="mt-1 font-semibold text-slate-700 dark:text-slate-200">
                                {p.originalValue}
                              </p>
                            )}
                            {p.originalQuote && (
                              <p className="mt-1 italic text-[11px] text-slate-500">
                                &ldquo;{p.originalQuote}&rdquo;
                              </p>
                            )}
                          </div>

                          <div className="rounded-lg border border-teal-200/80 bg-teal-50/30 p-2.5 dark:border-teal-900/60 dark:bg-teal-950/20">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                                Revised Value
                              </span>
                              <QuoteVerificationBadge
                                quote={p.revisedQuote}
                                sourceText={diff.revisedRequestText}
                                sourceLabel="Revised"
                              />
                            </div>
                            {isEditing ? (
                              <input
                                type="text"
                                value={p.revisedValue}
                                onChange={(e) =>
                                  commitNormalizedUpdate(diff, (cur) => ({
                                    ...cur,
                                    parameterChanges: cur.parameterChanges.map((row) =>
                                      row.id === p.id
                                        ? { ...row, revisedValue: e.target.value }
                                        : row
                                    ),
                                  }))
                                }
                                className="mt-1 w-full rounded border border-slate-200 px-2 py-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
                              />
                            ) : (
                              <p className="mt-1 font-semibold text-[#0b1f3a] dark:text-white">
                                {p.revisedValue}
                              </p>
                            )}
                            {p.revisedQuote && (
                              <p className="mt-1 italic text-[11px] text-slate-500">
                                &ldquo;{p.revisedQuote}&rdquo;
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* FACTUAL SECTION 2: Added & Removed Requirements */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {/* Added */}
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 text-xs dark:border-emerald-900/60 dark:bg-emerald-950/20">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-emerald-900 dark:text-emerald-300">
                      Newly Added Requirements ({diff.addedItems.length})
                    </p>
                    {isEditing && (
                      <button
                        type="button"
                        onClick={() =>
                          commitNormalizedUpdate(diff, (cur) => ({
                            ...cur,
                            addedItems: [
                              ...cur.addedItems,
                              {
                                id: `add-manual-${Date.now()}`,
                                description: "New requirement",
                                sourceQuote: null,
                                verified: false,
                              },
                            ],
                          }))
                        }
                        className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-800 hover:underline dark:text-emerald-300"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        Add
                      </button>
                    )}
                  </div>
                  <div className="mt-2 space-y-2">
                    {diff.addedItems.length === 0 ? (
                      <p className="text-slate-500 dark:text-slate-400">None detected</p>
                    ) : (
                      diff.addedItems.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-lg border border-emerald-200/70 bg-white/80 p-2.5 dark:border-emerald-900/50 dark:bg-slate-900/60"
                        >
                          <div className="flex items-start justify-between gap-2">
                            {isEditing ? (
                              <input
                                type="text"
                                value={item.description}
                                onChange={(e) =>
                                  commitNormalizedUpdate(diff, (cur) => ({
                                    ...cur,
                                    addedItems: cur.addedItems.map((a) =>
                                      a.id === item.id
                                        ? { ...a, description: e.target.value }
                                        : a
                                    ),
                                  }))
                                }
                                className="w-full rounded border border-slate-200 px-2 py-0.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                              />
                            ) : (
                              <p className="font-semibold text-[#0b1f3a] dark:text-slate-100">
                                {item.description}
                              </p>
                            )}
                            {isEditing && (
                              <button
                                type="button"
                                onClick={() =>
                                  commitNormalizedUpdate(diff, (cur) => ({
                                    ...cur,
                                    addedItems: cur.addedItems.filter(
                                      (a) => a.id !== item.id
                                    ),
                                  }))
                                }
                                aria-label="Remove added item"
                                className="text-slate-400 hover:text-rose-600"
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <QuoteVerificationBadge
                              quote={item.sourceQuote}
                              sourceText={diff.revisedRequestText}
                              sourceLabel="Revised"
                            />
                            {item.sourceQuote && (
                              <span className="italic text-[11px] text-slate-500">
                                &ldquo;{item.sourceQuote}&rdquo;
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Removed */}
                <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3.5 text-xs dark:border-rose-900/60 dark:bg-rose-950/20">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-rose-900 dark:text-rose-300">
                      Removed / Omitted Requirements ({diff.removedItems.length})
                    </p>
                    {isEditing && (
                      <button
                        type="button"
                        onClick={() =>
                          commitNormalizedUpdate(diff, (cur) => ({
                            ...cur,
                            removedItems: [
                              ...cur.removedItems,
                              {
                                id: `rem-manual-${Date.now()}`,
                                description: "Removed requirement",
                                sourceQuote: null,
                                verified: false,
                              },
                            ],
                          }))
                        }
                        className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-rose-800 hover:underline dark:text-rose-300"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        Add
                      </button>
                    )}
                  </div>
                  <div className="mt-2 space-y-2">
                    {diff.removedItems.length === 0 ? (
                      <p className="text-slate-500 dark:text-slate-400">None detected</p>
                    ) : (
                      diff.removedItems.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-lg border border-rose-200/70 bg-white/80 p-2.5 dark:border-rose-900/50 dark:bg-slate-900/60"
                        >
                          <div className="flex items-start justify-between gap-2">
                            {isEditing ? (
                              <input
                                type="text"
                                value={item.description}
                                onChange={(e) =>
                                  commitNormalizedUpdate(diff, (cur) => ({
                                    ...cur,
                                    removedItems: cur.removedItems.map((r) =>
                                      r.id === item.id
                                        ? { ...r, description: e.target.value }
                                        : r
                                    ),
                                  }))
                                }
                                className="w-full rounded border border-slate-200 px-2 py-0.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                              />
                            ) : (
                              <p className="font-semibold text-[#0b1f3a] dark:text-slate-100">
                                {item.description}
                              </p>
                            )}
                            {isEditing && (
                              <button
                                type="button"
                                onClick={() =>
                                  commitNormalizedUpdate(diff, (cur) => ({
                                    ...cur,
                                    removedItems: cur.removedItems.filter(
                                      (r) => r.id !== item.id
                                    ),
                                  }))
                                }
                                aria-label="Remove omitted item"
                                className="text-slate-400 hover:text-rose-600"
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <QuoteVerificationBadge
                              quote={item.sourceQuote}
                              sourceText={diff.baselineText}
                              sourceLabel="Original"
                            />
                            {item.sourceQuote && (
                              <span className="italic text-[11px] text-slate-500">
                                &ldquo;{item.sourceQuote}&rdquo;
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* FACTUAL SECTION 3: Modified Requirements Side-by-Side */}
              {diff.modifiedItems.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/35 p-3.5 text-xs dark:border-amber-900/60 dark:bg-amber-950/20">
                  <p className="font-bold text-amber-900 dark:text-amber-300">
                    Modified Requirements — Side-by-Side ({diff.modifiedItems.length})
                  </p>
                  <div className="mt-2 space-y-2">
                    {diff.modifiedItems.map((m) => (
                      <div
                        key={m.id}
                        className="grid grid-cols-1 gap-2 rounded-lg border border-amber-200/70 bg-white/80 p-2.5 dark:border-amber-900/50 dark:bg-slate-900/60 sm:grid-cols-2"
                      >
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Original ({m.aspect})
                          </span>
                          {isEditing ? (
                            <AutoResizeTextarea
                              value={m.originalValue}
                              onChange={(e) =>
                                commitNormalizedUpdate(diff, (cur) => ({
                                  ...cur,
                                  modifiedItems: cur.modifiedItems.map((row) =>
                                    row.id === m.id
                                      ? { ...row, originalValue: e.target.value }
                                      : row
                                  ),
                                }))
                              }
                              className="mt-1 w-full rounded border border-slate-200 p-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                            />
                          ) : (
                            <p className="mt-1 text-slate-700 dark:text-slate-300">
                              {m.originalValue}
                            </p>
                          )}
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                            Revised
                          </span>
                          {isEditing ? (
                            <AutoResizeTextarea
                              value={m.revisedValue}
                              onChange={(e) =>
                                commitNormalizedUpdate(diff, (cur) => ({
                                  ...cur,
                                  modifiedItems: cur.modifiedItems.map((row) =>
                                    row.id === m.id
                                      ? { ...row, revisedValue: e.target.value }
                                      : row
                                  ),
                                }))
                              }
                              className="mt-1 w-full rounded border border-slate-200 p-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                            />
                          ) : (
                            <p className="mt-1 font-medium text-[#0b1f3a] dark:text-white">
                              {m.revisedValue}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ESTIMATED / INDICATIVE SECTION: Impact & Scope Creep */}
              <div className="rounded-xl border border-violet-200 bg-violet-50/35 p-4 text-xs dark:border-violet-900/60 dark:bg-violet-950/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertOctagon className="h-4 w-4 text-violet-700 dark:text-violet-400" aria-hidden="true" />
                    <h4 className="font-bold text-[#0b1f3a] dark:text-white">
                      Impact on Workload, Cost &amp; Timeline + Scope Creep
                    </h4>
                  </div>
                  <span className="rounded-full border border-violet-200 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-violet-800 dark:border-violet-800 dark:bg-violet-950/70 dark:text-violet-300">
                    Indicative Assessment — Not Client-Approved
                  </span>
                </div>

                <p className="mt-1.5 text-[11px] text-violet-900/80 dark:text-violet-200/80">
                  {diff.impactAssessment.disclaimer}
                </p>

                <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-3">
                  {(
                    [
                      { key: "workloadImpact", label: "Workload Impact" },
                      { key: "costImpact", label: "Cost Impact" },
                      { key: "timelineImpact", label: "Timeline Impact" },
                    ] as const
                  ).map((field) => (
                    <div
                      key={field.key}
                      className="rounded-lg border border-violet-200/80 bg-white/90 p-2.5 dark:border-violet-900/50 dark:bg-slate-900/70"
                    >
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {field.label}
                      </span>
                      {isEditing ? (
                        <AutoResizeTextarea
                          value={diff.impactAssessment[field.key]}
                          onChange={(e) =>
                            commitNormalizedUpdate(diff, (cur) => ({
                              ...cur,
                              impactAssessment: {
                                ...cur.impactAssessment,
                                [field.key]: e.target.value,
                              },
                            }))
                          }
                          className="mt-1 w-full rounded border border-slate-200 p-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      ) : (
                        <p className="mt-1 leading-relaxed text-slate-700 dark:text-slate-300">
                          {diff.impactAssessment[field.key]}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {(diff.conflictingRequirements.length > 0 ||
                  diff.potentialScopeExpansion.length > 0) && (
                  <div className="mt-3 space-y-1.5 rounded-lg border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900/60 dark:bg-amber-950/30">
                    <p className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      Potential Scope Creep &amp; Contradictions
                    </p>
                    <ul className="list-disc space-y-1 pl-4 text-slate-700 dark:text-slate-200">
                      {diff.conflictingRequirements.map((c, idx) => (
                        <li key={`conf-${idx}`} className="font-semibold text-rose-700 dark:text-rose-300">
                          {c}
                        </li>
                      ))}
                      {diff.potentialScopeExpansion.map((s, idx) => (
                        <li key={`exp-${idx}`}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* CLARIFICATION QUESTIONS */}
              <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-3.5 text-xs dark:border-sky-900/60 dark:bg-sky-950/20">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 font-bold text-sky-900 dark:text-sky-300">
                    <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Clarification Questions Before Approving Scope ({diff.approvalQuestions.length})
                  </p>
                  {isEditing && (
                    <button
                      type="button"
                      onClick={() =>
                        commitNormalizedUpdate(diff, (cur) => ({
                          ...cur,
                          approvalQuestions: [
                            ...cur.approvalQuestions,
                            "New clarification question",
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-sky-800 hover:underline dark:text-sky-300"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      Add Question
                    </button>
                  )}
                </div>

                <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-slate-700 dark:text-slate-300">
                  {diff.approvalQuestions.map((q, idx) => (
                    <li key={idx}>
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={q}
                            onChange={(e) =>
                              commitNormalizedUpdate(diff, (cur) => ({
                                ...cur,
                                approvalQuestions: cur.approvalQuestions.map(
                                  (val, i) => (i === idx ? e.target.value : val)
                                ),
                              }))
                            }
                            className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              commitNormalizedUpdate(diff, (cur) => ({
                                ...cur,
                                approvalQuestions: cur.approvalQuestions.filter(
                                  (_, i) => i !== idx
                                ),
                              }))
                            }
                            aria-label="Remove question"
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        q
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
