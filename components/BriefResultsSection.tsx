"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Compass,
  Copy,
  Download,
  Eye,
  FileSearch,
  HelpCircle,
  Link2,
  Loader2,
  Mail,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Undo2,
} from "lucide-react";
import { AssumptionsDetectorCard } from "@/components/AssumptionsDetectorCard";
import { BriefOverviewCard } from "@/components/BriefOverviewCard";
import { ClientCommunicationCard } from "@/components/ClientCommunicationCard";
import { ClientQuestionsCard } from "@/components/ClientQuestionsCard";
import { CompletenessMeterCard } from "@/components/CompletenessMeterCard";
import { CompletenessModal } from "@/components/CompletenessModal";
import { DeliverablesChecklistCard } from "@/components/DeliverablesChecklistCard";
import { EditableTextListCard } from "@/components/EditableTextListCard";
import { OriginalEvidenceCard } from "@/components/OriginalEvidenceCard";
import { PdfPreviewModal } from "@/components/PdfPreviewModal";
import { PriorityActionCenterCard } from "@/components/PriorityActionCenterCard";
import { ProjectReadinessCard } from "@/components/ProjectReadinessCard";
import { RequirementsSectionCard } from "@/components/RequirementsSectionCard";
import { ScopeRiskRadarCard } from "@/components/ScopeRiskRadarCard";
import type { AiServiceError } from "@/lib/brief-generator";
import { copyTextToClipboard } from "@/lib/clipboard";
import { downloadBriefAsPdf } from "@/lib/export-pdf";
import {
  DASHBOARD_SECTION_NAV,
  formatAssumptionsSection,
  formatBriefForCopy,
  formatClientQuestionsSection,
  formatConfirmedRequirementsSection,
  formatDeliverablesSection,
  formatEvidenceSection,
  formatScopeRisksSection,
  formatSimpleListSection,
} from "@/lib/format-brief";
import type {
  AssumptionItem,
  ClientQuestionItem,
  EvidenceItem,
  PriorityActionItem,
  ProjectBrief,
  ReadinessKey,
  ScopeRiskItem,
} from "@/types/brief";

interface BriefResultsSectionProps {
  brief: ProjectBrief | null;
  isLoading: boolean;
  generationError: AiServiceError | null;
  hasEdits: boolean;
  isSavedProject: boolean;
  onRetry: () => void;
  onDismissError: () => void;
  onLoadDefaultSample: () => void;
  onSaveProject: () => void;
  onResetAnalysis: () => void;
  onRevertEdits: () => void;
  onUpdateTitle: (title: string) => void;
  onUpdateSummary: (summary: string) => void;
  onUpdateObjective: (objective: string) => void;
  onUpdateAudience: (audience: string) => void;
  onUpdatePriorityAction: (
    itemId: string,
    patch: Partial<
      Pick<PriorityActionItem, "title" | "priority" | "whyItMatters" | "suggestedAction">
    >
  ) => void;
  onToggleReadiness: (key: ReadinessKey) => void;
  onUpdateRequirement: (itemId: string, text: string) => void;
  onAddRequirement: () => string;
  onRemoveRequirement: (itemId: string) => void;
  onUpdateSimpleItem: (
    section:
      | "unclearInformation"
      | "missingDecisions"
      | "dependencies"
      | "projectConstraints"
      | "recommendedNextSteps",
    itemId: string,
    text: string
  ) => void;
  onAddSimpleItem: (
    section:
      | "unclearInformation"
      | "missingDecisions"
      | "dependencies"
      | "projectConstraints"
      | "recommendedNextSteps"
  ) => string;
  onRemoveSimpleItem: (
    section:
      | "unclearInformation"
      | "missingDecisions"
      | "dependencies"
      | "projectConstraints"
      | "recommendedNextSteps",
    itemId: string
  ) => void;
  onUpdateRisk: (
    itemId: string,
    patch: Partial<Pick<ScopeRiskItem, "title" | "severity" | "whyItMatters">>
  ) => void;
  onAddRisk: () => string;
  onRemoveRisk: (itemId: string) => void;
  onUpdateAssumption: (
    itemId: string,
    patch: Partial<Pick<AssumptionItem, "feature" | "rationale">>
  ) => void;
  onAddAssumption: () => string;
  onRemoveAssumption: (itemId: string) => void;
  onUpdateDeliverableText: (itemId: string, text: string) => void;
  onToggleDeliverable: (itemId: string) => void;
  onAddDeliverable: () => string;
  onRemoveDeliverable: (itemId: string) => void;
  onUpdateQuestion: (
    itemId: string,
    patch: Partial<
      Pick<ClientQuestionItem, "question" | "priority" | "reason" | "status" | "answerNotes">
    >
  ) => void;
  onAddQuestion: () => string;
  onRemoveQuestion: (itemId: string) => void;
  onUpdateEvidence: (
    itemId: string,
    patch: Partial<Pick<EvidenceItem, "label" | "quote">>
  ) => void;
  onAddEvidence: () => string;
  onRemoveEvidence: (itemId: string) => void;
  onUpdateClientMessage: (message: string) => void;
  onRegenerateClientMessage: () => void;
}

export function BriefResultsSection({
  brief,
  isLoading,
  generationError,
  hasEdits,
  isSavedProject,
  onRetry,
  onDismissError,
  onLoadDefaultSample,
  onSaveProject,
  onResetAnalysis,
  onRevertEdits,
  onUpdateTitle,
  onUpdateSummary,
  onUpdateObjective,
  onUpdateAudience,
  onUpdatePriorityAction,
  onToggleReadiness,
  onUpdateRequirement,
  onAddRequirement,
  onRemoveRequirement,
  onUpdateSimpleItem,
  onAddSimpleItem,
  onRemoveSimpleItem,
  onUpdateRisk,
  onAddRisk,
  onRemoveRisk,
  onUpdateAssumption,
  onAddAssumption,
  onRemoveAssumption,
  onUpdateDeliverableText,
  onToggleDeliverable,
  onAddDeliverable,
  onRemoveDeliverable,
  onUpdateQuestion,
  onAddQuestion,
  onRemoveQuestion,
  onUpdateEvidence,
  onAddEvidence,
  onRemoveEvidence,
  onUpdateClientMessage,
  onRegenerateClientMessage,
}: BriefResultsSectionProps) {
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);
  const [completenessModalOpen, setCompletenessModalOpen] = useState(false);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 2600);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (!copiedKey) return;
    const timer = setTimeout(() => setCopiedKey(null), 2000);
    return () => clearTimeout(timer);
  }, [copiedKey]);

  function showToast(msg: string) {
    setToastMessage(msg);
  }

  async function handleToolbarCopy(
    key: "brief" | "questions" | "message",
    content: string,
    toastLabel: string
  ) {
    const ok = await copyTextToClipboard(content);
    if (ok) {
      setCopiedKey(key);
      showToast(toastLabel);
    } else {
      showToast("Clipboard permission unavailable");
    }
  }

  async function handleDownloadPdf() {
    if (!brief) return;
    try {
      await downloadBriefAsPdf(brief);
      showToast("Downloaded multi-page PDF report");
    } catch (err) {
      showToast(
        err instanceof Error ? `PDF export failed: ${err.message}` : "PDF export failed"
      );
    }
  }

  // 1. Loading State
  if (isLoading) {
    return (
      <section
        id="brief-results"
        aria-label="Generating brief"
        aria-busy="true"
        className="scroll-mt-24 space-y-5"
      >
        <div className="flex items-center gap-3 rounded-2xl border border-teal-200/80 bg-white px-5 py-4 shadow-sm dark:border-teal-900/60 dark:bg-[#111a2e]">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
              Analyzing client request...
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Extracting requirements, checking verbatim evidence, identifying scope risks, and preparing client questions.
            </p>
          </div>
        </div>

        <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111a2e]" />
        <div className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111a2e]" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3.5 dark:border-slate-800">
                <div className="space-y-2">
                  <div className="h-4 w-44 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3 w-60 animate-pulse rounded bg-slate-100 dark:bg-slate-800/60" />
                </div>
                <div className="h-5 w-14 animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
              </div>
              <div className="mt-4 space-y-2.5">
                <div className="h-3.5 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800/60" />
                <div className="h-3.5 w-11/12 animate-pulse rounded bg-slate-100 dark:bg-slate-800/60" />
                <div className="h-3.5 w-4/5 animate-pulse rounded bg-slate-100 dark:bg-slate-800/60" />
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // 2. Error State
  if (generationError) {
    return (
      <section
        id="brief-results"
        role="alert"
        aria-label="Brief generation error"
        className="scroll-mt-24 rounded-2xl border border-rose-200 bg-white p-6 shadow-sm dark:border-rose-900/70 dark:bg-[#111a2e]"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
                Could not complete analysis
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {generationError.message}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <button
              type="button"
              onClick={onDismissError}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-xl bg-[#0b1f3a] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#143460] dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              Retry
            </button>
          </div>
        </div>
      </section>
    );
  }

  // 3. Empty State
  if (!brief) {
    return (
      <section
        id="brief-results"
        aria-label="Brief results placeholder"
        className="scroll-mt-24 rounded-2xl border border-dashed border-slate-300/90 bg-white/85 p-6 dark:border-slate-700 dark:bg-[#111a2e]/70 sm:p-10"
      >
        <div className="mx-auto max-w-3xl text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-teal-200/80 bg-gradient-to-br from-teal-50 to-sky-50 text-teal-700 shadow-2xs dark:border-teal-800 dark:from-teal-950/60 dark:to-sky-950/60 dark:text-teal-300">
            <FileSearch className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#0b1f3a] dark:text-white">
            Your structured project analysis dashboard will appear here
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Pick an example from <strong className="font-semibold text-[#0b1f3a] dark:text-white">Explore Sample Requests</strong> above or paste any client inquiry and click{" "}
            <strong className="font-semibold text-[#0b1f3a] dark:text-white">Generate Brief</strong>.
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {DASHBOARD_SECTION_NAV.map((item) => (
              <span
                key={item.id}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
              >
                {item.label}
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={onLoadDefaultSample}
            className="mt-6 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#0b1f3a] shadow-2xs transition-all hover:-translate-y-0.5 hover:border-teal-500/40 hover:bg-teal-50/40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-teal-500/50 dark:hover:bg-slate-700"
          >
            <Sparkles className="h-3.5 w-3.5 text-teal-700 dark:text-teal-300" aria-hidden="true" />
            Populate Sample Request
          </button>
        </div>
      </section>
    );
  }

  // 4. Generated & Editable Results Dashboard
  return (
    <section
      id="brief-results"
      aria-labelledby="brief-actions-heading"
      className="animate-fade-up scroll-mt-20 space-y-6"
    >
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="animate-fade-up fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-xl border border-emerald-200 bg-[#0b1f3a] px-4 py-2.5 text-xs font-semibold text-white shadow-xl dark:border-emerald-800 dark:bg-slate-900"
        >
          <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}

      <PdfPreviewModal
        isOpen={pdfPreviewOpen}
        brief={brief}
        onClose={() => setPdfPreviewOpen(false)}
        onDownloaded={showToast}
      />

      <CompletenessModal
        isOpen={completenessModalOpen}
        brief={brief}
        onClose={() => setCompletenessModalOpen(false)}
      />

      {/* Brief Actions Bar */}
      <div className="rounded-2xl border border-slate-200/90 bg-white px-5 py-4 shadow-sm dark:border-slate-800 dark:bg-[#111a2e] sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="brief-actions-heading"
                className="text-sm font-bold uppercase tracking-wider text-[#0b1f3a] dark:text-white"
              >
                Brief Actions
              </h2>
              <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                Fully Editable
              </span>
              {hasEdits && (
                <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                  Edited
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Save to My Projects, copy any section, or preview &amp; export the latest edited multi-page PDF report.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSaveProject();
                showToast(
                  isSavedProject ? "Saved edits & version snapshot" : "Saved to My Projects"
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {isSavedProject ? (
                <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isSavedProject ? "Update Saved Project" : "Save to My Projects"}
            </button>

            <button
              type="button"
              onClick={() =>
                handleToolbarCopy(
                  "brief",
                  formatBriefForCopy(brief),
                  "Complete edited brief copied"
                )
              }
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-all active:scale-[0.98] ${
                copiedKey === "brief"
                  ? "bg-emerald-700"
                  : "bg-[#0b1f3a] hover:bg-[#143460] dark:bg-slate-800 dark:hover:bg-slate-700"
              }`}
            >
              {copiedKey === "brief" ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copiedKey === "brief" ? "Copied Brief" : "Copy Complete Brief"}
            </button>

            <button
              type="button"
              onClick={() =>
                handleToolbarCopy(
                  "questions",
                  formatClientQuestionsSection(brief),
                  "Client questions copied"
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0b1f3a] transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <MessageSquare className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              Copy Questions
            </button>

            <button
              type="button"
              onClick={() =>
                handleToolbarCopy(
                  "message",
                  brief.clientMessageDraft,
                  "Client message copied"
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0b1f3a] transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <Mail className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
              Copy Message
            </button>

            <button
              type="button"
              onClick={() => setPdfPreviewOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0b1f3a] transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <Eye className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              Preview Report
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50/80 px-3.5 py-2 text-xs font-semibold text-teal-900 transition-colors hover:bg-teal-100/70 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-900/60"
            >
              <Download className="h-3.5 w-3.5 text-teal-700 dark:text-teal-300" aria-hidden="true" />
              Download PDF
            </button>

            {hasEdits && (
              <button
                type="button"
                onClick={onRevertEdits}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-[#0b1f3a] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                Revert Edits
              </button>
            )}

            <button
              type="button"
              onClick={onResetAnalysis}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-rose-800 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>

        {/* Section Quick-Jump Nav */}
        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
          {DASHBOARD_SECTION_NAV.map((nav) => (
            <a
              key={nav.id}
              href={`#${nav.id}`}
              className="rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-teal-300 hover:bg-teal-50/50 hover:text-[#0b1f3a] dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-teal-600 dark:hover:bg-teal-950/40 dark:hover:text-white"
            >
              {nav.label}
            </a>
          ))}
        </div>
      </div>

      {/* Overview + Stat Cards */}
      <BriefOverviewCard
        brief={brief}
        onUpdateTitle={onUpdateTitle}
        onUpdateSummary={onUpdateSummary}
        onUpdateObjective={onUpdateObjective}
        onUpdateAudience={onUpdateAudience}
        onOpenCompletenessModal={() => setCompletenessModalOpen(true)}
      />

      {/* Dedicated Large Clickable Completeness Meter */}
      <CompletenessMeterCard
        completeness={brief.completeness}
        onOpenDetails={() => setCompletenessModalOpen(true)}
      />

      {/* Priority Action Center */}
      <PriorityActionCenterCard
        items={brief.priorityActions}
        onUpdateAction={onUpdatePriorityAction}
      />

      {/* Project Readiness Checklist */}
      <ProjectReadinessCard
        items={brief.readinessChecklist}
        onToggleItem={onToggleReadiness}
      />

      {/* Core Analysis Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <RequirementsSectionCard
          items={brief.confirmedRequirements}
          onUpdateText={onUpdateRequirement}
          onAddItem={onAddRequirement}
          onRemoveItem={onRemoveRequirement}
          getCopyText={() => formatConfirmedRequirementsSection(brief)}
          onNotifyCopied={showToast}
        />

        <DeliverablesChecklistCard
          items={brief.deliverablesChecklist}
          onUpdateText={onUpdateDeliverableText}
          onToggleCompleted={onToggleDeliverable}
          onAddDeliverable={onAddDeliverable}
          onRemoveDeliverable={onRemoveDeliverable}
          getCopyText={() => formatDeliverablesSection(brief)}
          onNotifyCopied={showToast}
        />

        <EditableTextListCard
          id="unclear-information"
          title="Unclear Information"
          badgeText="Needs clarification"
          description="Subjective phrasing or loose bounds that need concrete targets."
          icon={HelpCircle}
          accentTone="amber"
          addButtonLabel="Add unclear item"
          emptyText="No unclear details listed."
          items={brief.unclearInformation}
          onUpdateItem={(id, text) => onUpdateSimpleItem("unclearInformation", id, text)}
          onAddItem={() => onAddSimpleItem("unclearInformation")}
          onRemoveItem={(id) => onRemoveSimpleItem("unclearInformation", id)}
          getCopyText={() =>
            formatSimpleListSection("Unclear Information", brief.unclearInformation)
          }
          onNotifyCopied={showToast}
        />

        <EditableTextListCard
          id="missing-decisions"
          title="Missing Decisions"
          badgeText="Missing decision"
          description="Unchosen platforms, ownership, or commercial boundaries."
          icon={Compass}
          accentTone="orange"
          addButtonLabel="Add missing decision"
          emptyText="No missing decisions listed."
          items={brief.missingDecisions}
          onUpdateItem={(id, text) => onUpdateSimpleItem("missingDecisions", id, text)}
          onAddItem={() => onAddSimpleItem("missingDecisions")}
          onRemoveItem={(id) => onRemoveSimpleItem("missingDecisions", id)}
          getCopyText={() =>
            formatSimpleListSection("Missing Decisions", brief.missingDecisions)
          }
          onNotifyCopied={showToast}
        />

        <ScopeRiskRadarCard
          items={brief.scopeRisks}
          onUpdateRisk={onUpdateRisk}
          onAddRisk={onAddRisk}
          onRemoveRisk={onRemoveRisk}
          getCopyText={() => formatScopeRisksSection(brief)}
          onNotifyCopied={showToast}
        />

        <AssumptionsDetectorCard
          items={brief.assumptionsToConfirm}
          onUpdateAssumption={onUpdateAssumption}
          onAddAssumption={onAddAssumption}
          onRemoveAssumption={onRemoveAssumption}
          getCopyText={() => formatAssumptionsSection(brief)}
          onNotifyCopied={showToast}
        />

        <EditableTextListCard
          id="dependencies"
          title="Dependencies"
          badgeText="Dependencies"
          description="External inputs, credentials, assets, and prerequisites required from the client."
          icon={Link2}
          accentTone="amber"
          addButtonLabel="Add dependency"
          emptyText="No dependencies listed."
          items={brief.dependencies}
          onUpdateItem={(id, text) => onUpdateSimpleItem("dependencies", id, text)}
          onAddItem={() => onAddSimpleItem("dependencies")}
          onRemoveItem={(id) => onRemoveSimpleItem("dependencies", id)}
          getCopyText={() =>
            formatSimpleListSection("Dependencies", brief.dependencies)
          }
          onNotifyCopied={showToast}
        />

        <EditableTextListCard
          id="project-constraints"
          title="Project Constraints"
          badgeText="Constraints"
          description="Technical, budget, schedule, compliance, or operational boundaries."
          icon={Compass}
          accentTone="orange"
          addButtonLabel="Add constraint"
          emptyText="No constraints listed."
          items={brief.projectConstraints}
          onUpdateItem={(id, text) => onUpdateSimpleItem("projectConstraints", id, text)}
          onAddItem={() => onAddSimpleItem("projectConstraints")}
          onRemoveItem={(id) => onRemoveSimpleItem("projectConstraints", id)}
          getCopyText={() =>
            formatSimpleListSection("Project Constraints", brief.projectConstraints)
          }
          onNotifyCopied={showToast}
        />

        <EditableTextListCard
          id="recommended-next-steps"
          title="Recommended Next Steps"
          badgeText="Next steps"
          description="Actionable sequence to move from discovery to project kickoff."
          icon={Sparkles}
          accentTone="orange"
          addButtonLabel="Add next step"
          emptyText="No next steps listed."
          items={brief.recommendedNextSteps}
          onUpdateItem={(id, text) => onUpdateSimpleItem("recommendedNextSteps", id, text)}
          onAddItem={() => onAddSimpleItem("recommendedNextSteps")}
          onRemoveItem={(id) => onRemoveSimpleItem("recommendedNextSteps", id)}
          getCopyText={() =>
            formatSimpleListSection("Recommended Next Steps", brief.recommendedNextSteps)
          }
          onNotifyCopied={showToast}
        />
      </div>

      {/* Questions for the Client & Question Tracker */}
      <ClientQuestionsCard
        items={brief.questionsForClient}
        onUpdateQuestion={onUpdateQuestion}
        onAddQuestion={onAddQuestion}
        onRemoveQuestion={onRemoveQuestion}
        getCopyText={() => formatClientQuestionsSection(brief)}
        onNotifyCopied={showToast}
      />

      {/* Client Communication Assistant */}
      <ClientCommunicationCard
        message={brief.clientMessageDraft}
        onUpdateMessage={onUpdateClientMessage}
        onRegenerateFromBrief={onRegenerateClientMessage}
        onNotifyCopied={showToast}
      />

      {/* Original Request Evidence */}
      <OriginalEvidenceCard
        originalRequestText={brief.originalRequestText}
        items={brief.originalRequestEvidence}
        onUpdateEvidence={onUpdateEvidence}
        onAddEvidence={onAddEvidence}
        onRemoveEvidence={onRemoveEvidence}
        getCopyText={() => formatEvidenceSection(brief)}
        onNotifyCopied={showToast}
      />
    </section>
  );
}
