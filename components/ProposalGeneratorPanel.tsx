"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Calculator,
  Check,
  Copy,
  Download,
  FileCheck2,
  Loader2,
  Plus,
  X,
} from "lucide-react";
import { AutoResizeTextarea } from "@/components/AutoResizeTextarea";
import { copyTextToClipboard } from "@/lib/clipboard";
import {
  DEFAULT_PRICING_PREFERENCES,
  formatProposalForCopy,
  normalizeEstimationDraft,
  normalizeProposalDocument,
} from "@/lib/estimation-proposal-engine";
import { downloadProposalAsPdf } from "@/lib/export-pdf";
import type { AnalysisModePreference } from "@/types/brief";
import type {
  EstimationDraft,
  ProposalDocument,
  SavedProject,
} from "@/types/workspace";

interface ProposalGeneratorPanelProps {
  project: SavedProject;
  modePreference: AnalysisModePreference;
  onSaveProposal: (projectId: string, proposal: ProposalDocument) => void;
  onSaveEstimateAndProposal: (
    projectId: string,
    estimate: EstimationDraft,
    proposal: ProposalDocument
  ) => void;
  onSwitchToEstimation: () => void;
}

function EditableStringListBox({
  title,
  items,
  tone = "slate",
  addLabel,
  onChange,
}: {
  title: string;
  items: string[];
  tone?: "slate" | "violet" | "emerald";
  addLabel: string;
  onChange: (next: string[]) => void;
}) {
  const containerTone =
    tone === "violet"
      ? "border-violet-200 bg-violet-50/30 dark:border-violet-900/60 dark:bg-violet-950/20"
      : tone === "emerald"
        ? "border-emerald-200 bg-emerald-50/30 dark:border-emerald-900/60 dark:bg-emerald-950/20"
        : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/50";

  return (
    <div className={`rounded-xl border p-3.5 ${containerTone}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-bold text-[#0b1f3a] dark:text-white">
          {title} ({items.length})
        </p>
        <button
          type="button"
          onClick={() => onChange([...items, "New item"])}
          className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-teal-700 hover:underline dark:text-teal-300"
        >
          <Plus className="h-3 w-3" aria-hidden="true" />
          {addLabel}
        </button>
      </div>
      <div className="mt-2 space-y-1.5">
        {items.length === 0 ? (
          <p className="text-slate-400">None listed.</p>
        ) : (
          items.map((item, idx) => (
            <div key={idx} className="flex items-start gap-1.5">
              <AutoResizeTextarea
                value={item}
                onChange={(e) =>
                  onChange(items.map((v, i) => (i === idx ? e.target.value : v)))
                }
                aria-label={`${title} item ${idx + 1}`}
                className="w-full rounded-lg border border-slate-200/90 bg-white/90 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                aria-label={`Remove ${title} item ${idx + 1}`}
                className="mt-1 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function ProposalGeneratorPanel({
  project,
  modePreference,
  onSaveProposal,
  onSaveEstimateAndProposal,
  onSwitchToEstimation,
}: ProposalGeneratorPanelProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const normalizedEstimate = project.estimation
    ? normalizeEstimationDraft(project.estimation)
    : null;

  const proposal = project.proposal
    ? normalizeProposalDocument(
        project.proposal,
        project.brief,
        normalizedEstimate
      )
    : null;

  async function handleGenerateProposal() {
    if (isLoading) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/estimate-proposal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brief: project.brief,
          mode: modePreference,
          pricing: normalizedEstimate
            ? {
                currency:
                  normalizedEstimate.currency ??
                  DEFAULT_PRICING_PREFERENCES.currency,
                pricingMode:
                  normalizedEstimate.pricingMode ??
                  DEFAULT_PRICING_PREFERENCES.pricingMode,
                rateAmount: normalizedEstimate.rateAmount ?? null,
                contingencyPercent:
                  normalizedEstimate.contingencyPercent ??
                  DEFAULT_PRICING_PREFERENCES.contingencyPercent,
                effortUnit:
                  normalizedEstimate.effortUnit ??
                  DEFAULT_PRICING_PREFERENCES.effortUnit,
                hoursPerDay:
                  normalizedEstimate.hoursPerDay ??
                  DEFAULT_PRICING_PREFERENCES.hoursPerDay,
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
        throw new Error(data.error || "Proposal generation failed.");
      }
      onSaveEstimateAndProposal(project.id, data.estimation, data.proposal);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to generate proposal."
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCopy() {
    if (!proposal) return;
    setExportError(null);
    const text = formatProposalForCopy(
      project.name,
      proposal,
      normalizedEstimate
    );
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } else {
      setExportError("Clipboard permission unavailable.");
    }
  }

  async function handleDownloadPdf() {
    if (!proposal) return;
    setExportError(null);
    try {
      await downloadProposalAsPdf(
        project.name,
        project.brief,
        proposal,
        normalizedEstimate
      );
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "Failed to export proposal PDF."
      );
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
              Client Proposal Generator (12 Sections)
            </h3>
            {proposal?.sourceMode && (
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  proposal.sourceMode === "ai"
                    ? "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                    : "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {proposal.sourceMode === "ai"
                  ? `AI Analysis · ${proposal.providerName ?? "AI"} (Indicative)`
                  : "Rule-Based Preview (Indicative)"}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Converts confirmed brief requirements &amp; linked effort/cost estimates into an editable client proposal. Unclear items remain excluded until clarified.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSwitchToEstimation}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1f3a] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <Calculator className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            Edit Rates &amp; Tasks
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={handleGenerateProposal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            {isLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {proposal ? "Regenerate Proposal" : "Generate Proposal"}
          </button>

          {proposal && (
            <>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1f3a] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {copied ? "Copied" : "Copy Proposal"}
              </button>

              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export Proposal PDF
              </button>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={handleGenerateProposal}
            className="rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white"
          >
            Retry
          </button>
        </div>
      )}

      {exportError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
        >
          {exportError}
        </div>
      )}

      {!proposal ? (
        <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          Click <strong>Generate Proposal</strong> to convert your analyzed brief and task estimate into a complete 12-section editable proposal.
        </p>
      ) : (
        <div className="space-y-4 text-xs">
          {(proposal.missingInputs?.length ?? 0) > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 dark:border-amber-900/60 dark:bg-amber-950/20">
              <p className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Open Inputs Flagged Before Sending Proposal
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-700 dark:text-slate-300">
                {proposal.missingInputs!.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}

          {/* 1. Project Overview & 3. Proposed Solution */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <span className="font-bold uppercase tracking-wider text-slate-400">
                1. Project Overview
              </span>
              <AutoResizeTextarea
                value={proposal.projectOverview}
                onChange={(e) =>
                  onSaveProposal(project.id, {
                    ...proposal,
                    projectOverview: e.target.value,
                  })
                }
                aria-label="Project overview"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs text-[#0b1f3a] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <span className="font-bold uppercase tracking-wider text-slate-400">
                3. Proposed Solution
              </span>
              <AutoResizeTextarea
                value={proposal.proposedSolution ?? ""}
                onChange={(e) =>
                  onSaveProposal(project.id, {
                    ...proposal,
                    proposedSolution: e.target.value,
                  })
                }
                aria-label="Proposed solution"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs text-[#0b1f3a] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* 2. Client Requirements & 4. Deliverables */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <EditableStringListBox
              title="2. Client Requirements (Confirmed Scope)"
              items={proposal.scopeOfWork}
              addLabel="Add Requirement"
              onChange={(scopeOfWork) =>
                onSaveProposal(project.id, { ...proposal, scopeOfWork })
              }
            />
            <EditableStringListBox
              title="4. Deliverables"
              items={proposal.deliverables}
              addLabel="Add Deliverable"
              onChange={(deliverables) =>
                onSaveProposal(project.id, { ...proposal, deliverables })
              }
            />
          </div>

          {/* 5. Timeline & 6. Estimated Cost */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <span className="font-bold text-[#0b1f3a] dark:text-white">
                5. Timeline (Indicative)
              </span>
              <AutoResizeTextarea
                value={proposal.timelineNote}
                onChange={(e) =>
                  onSaveProposal(project.id, {
                    ...proposal,
                    timelineNote: e.target.value,
                  })
                }
                aria-label="Proposal timeline note"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50/70 p-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
              {(proposal.timelineSchedule?.length ?? 0) > 0 && (
                <ul className="mt-2 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                  {proposal.timelineSchedule!.map((p) => (
                    <li key={p.id}>
                      <strong>{p.phase}:</strong> {p.durationRange}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <span className="font-bold text-[#0b1f3a] dark:text-white">
                6. Estimated Cost
              </span>
              <AutoResizeTextarea
                value={proposal.budgetNote}
                onChange={(e) =>
                  onSaveProposal(project.id, {
                    ...proposal,
                    budgetNote: e.target.value,
                  })
                }
                aria-label="Proposal cost note"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50/70 p-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
              {normalizedEstimate && (
                <div className="mt-2 space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                  <p>
                    <strong>Base:</strong> {normalizedEstimate.baseCostSummary}
                  </p>
                  <p>
                    <strong>Contingency:</strong>{" "}
                    {normalizedEstimate.contingencyCostSummary}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 7. Assumptions & 8. Exclusions */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <EditableStringListBox
              title="7. Assumptions"
              items={proposal.assumptions ?? []}
              addLabel="Add Assumption"
              onChange={(assumptions) =>
                onSaveProposal(project.id, { ...proposal, assumptions })
              }
            />
            <EditableStringListBox
              title="8. Exclusions (Not Included Without Change Order)"
              items={proposal.exclusions}
              tone="violet"
              addLabel="Add Exclusion"
              onChange={(exclusions) =>
                onSaveProposal(project.id, { ...proposal, exclusions })
              }
            />
          </div>

          {/* 9. Revision Policy & 10. Payment Milestones */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <span className="font-bold text-[#0b1f3a] dark:text-white">
                9. Revision Policy
              </span>
              <AutoResizeTextarea
                value={proposal.revisionPolicy ?? ""}
                onChange={(e) =>
                  onSaveProposal(project.id, {
                    ...proposal,
                    revisionPolicy: e.target.value,
                  })
                }
                aria-label="Revision policy"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50/70 p-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <span className="font-bold text-[#0b1f3a] dark:text-white">
                10. Payment Milestones
              </span>
              <div className="mt-1.5 space-y-2">
                {(proposal.paymentMilestones ?? []).map((ms) => (
                  <div
                    key={ms.id}
                    className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={ms.title}
                        onChange={(e) =>
                          onSaveProposal(project.id, {
                            ...proposal,
                            paymentMilestones: proposal.paymentMilestones?.map(
                              (m) =>
                                m.id === ms.id ? { ...m, title: e.target.value } : m
                            ),
                          })
                        }
                        className="min-w-0 flex-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
                      />
                      <span className="shrink-0 font-bold text-teal-700 dark:text-teal-300">
                        {ms.amountLabel}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={ms.dueTrigger}
                      onChange={(e) =>
                        onSaveProposal(project.id, {
                          ...proposal,
                          paymentMilestones: proposal.paymentMilestones?.map(
                            (m) =>
                              m.id === ms.id
                                ? { ...m, dueTrigger: e.target.value }
                                : m
                          ),
                        })
                      }
                      className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 11. Client Responsibilities & 12. Next Steps */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <EditableStringListBox
              title="11. Client Responsibilities"
              items={proposal.clientResponsibilities}
              addLabel="Add Responsibility"
              onChange={(clientResponsibilities) =>
                onSaveProposal(project.id, {
                  ...proposal,
                  clientResponsibilities,
                })
              }
            />
            <EditableStringListBox
              title="12. Next Steps"
              items={proposal.nextSteps ?? []}
              tone="emerald"
              addLabel="Add Step"
              onChange={(nextSteps) =>
                onSaveProposal(project.id, { ...proposal, nextSteps })
              }
            />
          </div>

          {/* Approval Sign-off */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/20">
            <span className="font-bold text-emerald-900 dark:text-emerald-300">
              Client Approval &amp; Sign-Off Clause
            </span>
            <AutoResizeTextarea
              value={proposal.approvalSection}
              onChange={(e) =>
                onSaveProposal(project.id, {
                  ...proposal,
                  approvalSection: e.target.value,
                })
              }
              aria-label="Client approval clause"
              className="mt-1.5 w-full rounded-lg border border-emerald-200 bg-white/90 p-2 text-xs text-slate-700 dark:border-emerald-800 dark:bg-slate-900 dark:text-slate-200"
            />
          </div>
        </div>
      )}
    </div>
  );
}
