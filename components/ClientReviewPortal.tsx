"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  HelpCircle,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  computeClientScopeFingerprint,
  recordApprovedVersionOnProject,
} from "@/lib/approval-workflow";
import {
  loadDemoProjects,
  upsertDemoProject,
} from "@/lib/storage/projects-store";
import type {
  ClientSubmissionRecord,
  ClientSuggestedChange,
  SavedProject,
  ShareLinkClientMetadata,
  SharedBriefClientSnapshot,
} from "@/types/workspace";

interface PortalPayload {
  metadata: ShareLinkClientMetadata;
  snapshot: SharedBriefClientSnapshot;
  submissions: ClientSubmissionRecord[];
}

const CHANGE_AREAS: ClientSuggestedChange["targetArea"][] = [
  "Requirements",
  "Deliverables",
  "Timeline",
  "Budget / Cost",
  "Assumptions & Exclusions",
  "General",
];

export function ClientReviewPortal() {
  const params = useParams<{ token: string }>();
  const searchParams = useSearchParams();
  const token = typeof params?.token === "string" ? params.token : "";
  const isDemoPreview = token === "demo-preview";
  const demoProjectIdParam = searchParams.get("projectId") ?? "";

  const [portal, setPortal] = useState<PortalPayload | null>(null);
  const [demoTargetProjectId, setDemoTargetProjectId] = useState<string | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{
    code?: string;
    message: string;
  } | null>(null);

  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [answersByQId, setAnswersByQId] = useState<Record<string, string>>({});
  const [clarificationComment, setClarificationComment] = useState("");

  const [draftChanges, setDraftChanges] = useState<
    Array<{
      id: string;
      targetArea: ClientSuggestedChange["targetArea"];
      description: string;
      reason: string;
    }>
  >([]);
  const [newChangeArea, setNewChangeArea] =
    useState<ClientSuggestedChange["targetArea"]>("Requirements");
  const [newChangeDesc, setNewChangeDesc] = useState("");
  const [newChangeReason, setNewChangeReason] = useState("");
  const [changeComment, setChangeComment] = useState("");

  const [confirmedApproval, setConfirmedApproval] = useState(false);
  const [submittingAction, setSubmittingAction] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      if (!token) {
        if (active) {
          setLoadError({ message: "No review token provided in URL." });
          setLoading(false);
        }
        return;
      }

      if (isDemoPreview) {
        const list = loadDemoProjects();
        const target =
          (demoProjectIdParam
            ? list.find((p) => p.id === demoProjectIdParam)
            : null) ?? list[0];
        if (!target) {
          if (active) {
            setLoadError({ message: "No sample demo project found to preview." });
            setLoading(false);
          }
          return;
        }
        const versionId =
          target.versions[0]?.versionId ?? "ver-demo-preview";
        const digest = computeClientScopeFingerprint(
          target.brief,
          target.proposal,
          target.estimation
        );
        const expiresAt = new Date(
          Date.now() + 14 * 24 * 60 * 60 * 1000
        ).toISOString();
        const metadata: ShareLinkClientMetadata = {
          shareId: `demo-share-${target.id}`,
          projectName: target.name,
          versionId,
          scopeDigest: digest,
          status: target.status,
          createdAt: target.createdAt,
          updatedAt: target.updatedAt,
          expiresAt,
          revokedAt: null,
          approvedAt: target.activeApproval?.approvedAt ?? null,
          approvedBy: target.activeApproval?.approvedBy ?? null,
          approvedVersionId: target.activeApproval?.versionId ?? null,
          approvedScopeDigest: target.activeApproval?.scopeDigest ?? null,
        };
        const snapshot: SharedBriefClientSnapshot = {
          projectName: target.name,
          brief: target.brief,
          proposal: target.proposal,
          estimationSummary: target.estimation
            ? {
                isIndicativeOnly: true,
                complexity: target.estimation.complexity,
                effortRange: target.estimation.effortRange,
                durationRange: target.estimation.durationRange,
                costRange: target.estimation.costRange,
              }
            : null,
        };
        if (active) {
          setDemoTargetProjectId(target.id);
          setPortal({
            metadata,
            snapshot,
            submissions: target.clientSubmissions ?? [],
          });
          setLoading(false);
        }
        return;
      }

      try {
        const res = await fetch(`/api/review/${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as PortalPayload & {
          code?: string;
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !data.metadata || !data.snapshot) {
          setLoadError({
            code: data.code,
            message: data.error || "Unable to load this project review link.",
          });
          setPortal(null);
          return;
        }
        setPortal({
          metadata: data.metadata,
          snapshot: data.snapshot,
          submissions: data.submissions ?? [],
        });
      } catch {
        if (!active) return;
        setLoadError({
          message: "Network error while loading client review portal.",
        });
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [demoProjectIdParam, isDemoPreview, token]);

  async function submitAction(
    action: "clarification" | "change_request" | "approve"
  ) {
    if (!portal || submittingAction) return;
    setActionMessage(null);

    if (clientName.trim().length < 2) {
      setActionMessage({
        tone: "error",
        text: "Please enter your full name at the top of the review form first.",
      });
      return;
    }

    const clarificationAnswers = portal.snapshot.brief.questionsForClient
      .map((q) => ({
        questionId: q.id,
        question: q.question,
        answer: (answersByQId[q.id] ?? "").trim(),
      }))
      .filter((a) => a.answer.length > 0);

    if (
      action === "clarification" &&
      clarificationAnswers.length === 0 &&
      clarificationComment.trim().length < 3
    ) {
      setActionMessage({
        tone: "error",
        text: "Answer at least one clarification question or enter a comment.",
      });
      return;
    }

    const pendingSuggestions = [...draftChanges];
    if (action === "change_request" && newChangeDesc.trim().length >= 3) {
      pendingSuggestions.push({
        id: `pending-${Date.now()}`,
        targetArea: newChangeArea,
        description: newChangeDesc.trim(),
        reason: newChangeReason.trim(),
      });
    }

    if (
      action === "change_request" &&
      pendingSuggestions.length === 0 &&
      changeComment.trim().length < 5
    ) {
      setActionMessage({
        tone: "error",
        text: "Add at least one suggested change or detailed feedback note.",
      });
      return;
    }

    if (action === "approve" && !confirmedApproval) {
      setActionMessage({
        tone: "error",
        text: "Please check the explicit confirmation box before approving this version.",
      });
      return;
    }

    setSubmittingAction(action);
    try {
      if (isDemoPreview) {
        const list = loadDemoProjects();
        const existing = list.find(
          (p) =>
            p.id ===
            (demoTargetProjectId ||
              portal.metadata.shareId.replace(/^demo-share-/, ""))
        );
        if (!existing) {
          throw new Error("Demo project could not be located in browser storage.");
        }

        if (
          action === "approve" &&
          existing.status === "Approved" &&
          existing.activeApproval?.scopeDigest === portal.metadata.scopeDigest
        ) {
          throw new Error("This version and scope have already been explicitly approved.");
        }

        const now = new Date().toISOString();
        const submissionKind: ClientSubmissionRecord["kind"] =
          action === "approve" ? "approval" : action;
        const submission: ClientSubmissionRecord = {
          id: `sub-demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          shareId: portal.metadata.shareId,
          versionId: portal.metadata.versionId,
          scopeDigest: portal.metadata.scopeDigest,
          kind: submissionKind,
          clientName: clientName.trim(),
          clientEmail: clientEmail.trim() || null,
          comment:
            action === "clarification"
              ? clarificationComment.trim()
              : action === "change_request"
                ? changeComment.trim()
                : `Approved version ${portal.metadata.versionId}.`,
          clarificationAnswers:
            action === "clarification" ? clarificationAnswers : [],
          suggestedChanges:
            action === "change_request"
              ? pendingSuggestions.map((s) => ({
                  id: `chg-demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  targetArea: s.targetArea,
                  description: s.description,
                  reason: s.reason,
                  decisionStatus: "Pending",
                  freelancerNote: "",
                  decidedAt: null,
                }))
              : [],
          createdAt: now,
        };

        let nextProject: SavedProject = {
          ...existing,
          updatedAt: now,
          clientSubmissions: [submission, ...(existing.clientSubmissions ?? [])],
        };

        let nextMetadata: ShareLinkClientMetadata = { ...portal.metadata };
        if (action === "approve") {
          nextProject = recordApprovedVersionOnProject(nextProject, {
            approvedBy: clientName.trim(),
            approvedAt: now,
            versionId: portal.metadata.versionId,
          });
          nextMetadata = {
            ...nextMetadata,
            status: "Approved",
            approvedAt: now,
            approvedBy: clientName.trim(),
            approvedVersionId: portal.metadata.versionId,
            approvedScopeDigest: portal.metadata.scopeDigest,
          };
        } else if (action === "change_request") {
          nextProject.status = "Changes Requested";
          nextMetadata.status = "Changes Requested";
        } else if (nextProject.status !== "Approved") {
          nextProject.status = "Under Review";
          nextMetadata.status = "Under Review";
        }

        upsertDemoProject(nextProject);
        setPortal((prev) =>
          prev
            ? {
                ...prev,
                metadata: nextMetadata,
                submissions: [submission, ...prev.submissions],
              }
            : prev
        );

        if (action === "clarification") {
          setClarificationComment("");
          setAnswersByQId({});
          setActionMessage({
            tone: "success",
            text: "Your clarification answers have been recorded in the workspace.",
          });
        } else if (action === "change_request") {
          setDraftChanges([]);
          setNewChangeDesc("");
          setNewChangeReason("");
          setChangeComment("");
          setActionMessage({
            tone: "success",
            text: "Your change request has been logged for freelancer review.",
          });
        } else {
          setConfirmedApproval(false);
          setActionMessage({
            tone: "success",
            text: `Version ${nextMetadata.versionId} explicitly approved. Return to the workspace to inspect the preserved snapshot.`,
          });
        }
        return;
      }

      const res = await fetch(`/api/review/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          clientName: clientName.trim(),
          clientEmail: clientEmail.trim() || null,
          comment:
            action === "clarification"
              ? clarificationComment.trim()
              : action === "change_request"
                ? changeComment.trim()
                : undefined,
          clarificationAnswers:
            action === "clarification" ? clarificationAnswers : [],
          suggestedChanges:
            action === "change_request"
              ? pendingSuggestions.map((s) => ({
                  targetArea: s.targetArea,
                  description: s.description,
                  reason: s.reason,
                }))
              : [],
          confirmedApproval: action === "approve" ? true : undefined,
        }),
      });

      const data = (await res.json()) as {
        metadata?: ShareLinkClientMetadata;
        submission?: ClientSubmissionRecord;
        error?: string;
      };
      if (!res.ok || !data.metadata || !data.submission) {
        throw new Error(data.error || "Could not submit review response.");
      }

      setPortal((prev) =>
        prev
          ? {
              ...prev,
              metadata: data.metadata!,
              submissions: [data.submission!, ...prev.submissions],
            }
          : prev
      );

      if (action === "clarification") {
        setClarificationComment("");
        setAnswersByQId({});
        setActionMessage({
          tone: "success",
          text: "Your clarification answers have been recorded.",
        });
      } else if (action === "change_request") {
        setDraftChanges([]);
        setNewChangeDesc("");
        setNewChangeReason("");
        setChangeComment("");
        setActionMessage({
          tone: "success",
          text: "Your change request has been logged for freelancer review.",
        });
      } else {
        setConfirmedApproval(false);
        setActionMessage({
          tone: "success",
          text: `Version ${data.metadata.versionId} explicitly approved. Thank you!`,
        });
      }
    } catch (err) {
      setActionMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Submission failed.",
      });
    } finally {
      setSubmittingAction(null);
    }
  }

  function handleAddDraftChange() {
    if (newChangeDesc.trim().length < 3) return;
    setDraftChanges((prev) => [
      ...prev,
      {
        id: `chg-draft-${Date.now()}`,
        targetArea: newChangeArea,
        description: newChangeDesc.trim(),
        reason: newChangeReason.trim(),
      },
    ]);
    setNewChangeDesc("");
    setNewChangeReason("");
  }

  const alreadyApprovedCurrentVersion =
    portal?.metadata.status === "Approved" &&
    portal.metadata.approvedVersionId === portal.metadata.versionId &&
    portal.metadata.approvedScopeDigest === portal.metadata.scopeDigest;

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-[#0b1f3a] dark:bg-[#090e1a] dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-[#0d1424]/90">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0b1f3a] to-teal-700 text-teal-200">
              <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-sm font-bold tracking-tight text-[#0b1f3a] dark:text-white">
                BriefReady · Client Review Portal
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Read-only scope inspection &amp; explicit sign-off
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {isDemoPreview && (
              <span className="hidden rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300 sm:inline-flex">
                Interactive Preview
              </span>
            )}
            <Link
              href={isDemoPreview ? "/dashboard?demo=1" : "/"}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              {isDemoPreview ? "Back to Workspace" : "BriefReady Home"}
            </Link>
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-12 dark:border-slate-800 dark:bg-[#111a2e]">
            <Loader2 className="h-7 w-7 animate-spin text-teal-700 dark:text-teal-400" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Verifying secure review link...
            </p>
          </div>
        ) : loadError || !portal ? (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-white p-8 shadow-sm dark:border-rose-900/70 dark:bg-[#111a2e]"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-rose-600 dark:text-rose-400" />
              <div className="space-y-2">
                <h1 className="text-lg font-bold text-[#0b1f3a] dark:text-white">
                  {loadError?.code === "SHARE_STORAGE_UNAVAILABLE"
                    ? "Client Review Link Unavailable"
                    : loadError?.code === "LINK_REVOKED"
                      ? "Review Link Revoked"
                      : loadError?.code === "LINK_EXPIRED"
                        ? "Review Link Expired"
                        : "Review Link Unavailable"}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {loadError?.code === "SHARE_STORAGE_UNAVAILABLE"
                    ? "External client share links are currently unavailable. Open a project from the workspace to launch an interactive client review preview."
                    : loadError?.message}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Metadata & Status Header */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111a2e]">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                      {portal.snapshot.brief.projectCategory}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        portal.metadata.status === "Approved"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : portal.metadata.status === "Changes Requested"
                            ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                            : "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                      }`}
                    >
                      Status: {portal.metadata.status}
                    </span>
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      Version: {portal.metadata.versionId}
                    </span>
                  </div>
                  <h1 className="mt-2.5 text-2xl font-bold text-[#0b1f3a] dark:text-white">
                    {portal.snapshot.projectName}
                  </h1>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {portal.snapshot.brief.executiveSummary}
                  </p>
                </div>

                <div className="shrink-0 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/60">
                  <p className="flex items-center gap-1.5 font-semibold text-[#0b1f3a] dark:text-slate-200">
                    <Clock className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                    Link expires
                  </p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-400">
                    {new Date(portal.metadata.expiresAt).toLocaleString()}
                  </p>
                </div>
              </div>

              {alreadyApprovedCurrentVersion && (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs font-medium text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    Explicitly approved by{" "}
                    <strong>{portal.metadata.approvedBy}</strong> on{" "}
                    {portal.metadata.approvedAt
                      ? new Date(portal.metadata.approvedAt).toLocaleString()
                      : ""}
                    . Duplicate approval for this version is locked.
                  </span>
                </div>
              )}

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Project Objective
                  </span>
                  <p className="mt-1 text-slate-700 dark:text-slate-200">
                    {portal.snapshot.brief.projectObjective}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/60">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Target Audience
                  </span>
                  <p className="mt-1 text-slate-700 dark:text-slate-200">
                    {portal.snapshot.brief.targetAudience}
                  </p>
                </div>
              </div>
            </section>

            {/* Requirements & Deliverables */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#0b1f3a] dark:text-white">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Confirmed Requirements (
                  {portal.snapshot.brief.confirmedRequirements.length})
                </h2>
                <ul className="mt-3 space-y-2 text-xs">
                  {portal.snapshot.brief.confirmedRequirements.map((req) => (
                    <li
                      key={req.id}
                      className="rounded-xl border border-emerald-200/70 bg-emerald-50/30 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20"
                    >
                      <p className="font-medium text-[#0b1f3a] dark:text-slate-100">
                        {req.text}
                      </p>
                      {req.evidenceStatus === "verified" && req.sourceQuote && (
                        <p className="mt-1 italic text-[11px] text-slate-500 dark:text-slate-400">
                          Verified source: &ldquo;{req.sourceQuote}&rdquo;
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#0b1f3a] dark:text-white">
                  <FileCheck2 className="h-4 w-4 text-teal-600" />
                  Included Deliverables (
                  {portal.snapshot.brief.deliverablesChecklist.length})
                </h2>
                <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs text-slate-700 dark:text-slate-300">
                  {portal.snapshot.brief.deliverablesChecklist.map((d) => (
                    <li key={d.id}>{d.text}</li>
                  ))}
                </ul>

                {(portal.snapshot.brief.unclearInformation.length > 0 ||
                  portal.snapshot.brief.missingDecisions.length > 0) && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs dark:border-amber-900/60 dark:bg-amber-950/20">
                    <p className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Open / Unclarified Items (Not Committed Scope)
                    </p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700 dark:text-slate-300">
                      {portal.snapshot.brief.unclearInformation.map((u) => (
                        <li key={u.id}>{u.text}</li>
                      ))}
                      {portal.snapshot.brief.missingDecisions.map((m) => (
                        <li key={m.id}>{m.text}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            </div>

            {/* Proposal, Timeline, Cost & Terms */}
            {(portal.snapshot.proposal || portal.snapshot.estimationSummary) && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
                <h2 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
                  Proposal, Timeline &amp; Indicative Commercial Overview
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
                  {portal.snapshot.proposal?.proposedSolution && (
                    <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800 md:col-span-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400">
                        Proposed Approach
                      </span>
                      <p className="mt-1 text-slate-700 dark:text-slate-200">
                        {portal.snapshot.proposal.proposedSolution}
                      </p>
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400">
                      Timeline (Indicative Only)
                    </span>
                    <p className="mt-1 text-slate-700 dark:text-slate-200">
                      {portal.snapshot.proposal?.timelineNote ??
                        portal.snapshot.estimationSummary?.durationRange ??
                        "To be confirmed after open questions."}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400">
                      Estimated Cost / Budget Terms
                    </span>
                    <p className="mt-1 text-slate-700 dark:text-slate-200">
                      {portal.snapshot.proposal?.budgetNote ??
                        portal.snapshot.estimationSummary?.costRange ??
                        "To be confirmed."}
                    </p>
                  </div>

                  {portal.snapshot.proposal?.revisionPolicy && (
                    <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                      <span className="text-[10px] font-bold uppercase text-slate-400">
                        Revision Policy
                      </span>
                      <p className="mt-1 text-slate-700 dark:text-slate-200">
                        {portal.snapshot.proposal.revisionPolicy}
                      </p>
                    </div>
                  )}

                  {(portal.snapshot.proposal?.paymentMilestones?.length ?? 0) >
                    0 && (
                    <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                      <span className="text-[10px] font-bold uppercase text-slate-400">
                        Payment Milestones
                      </span>
                      <ul className="mt-1 space-y-1 text-slate-700 dark:text-slate-200">
                        {portal.snapshot.proposal!.paymentMilestones!.map((m) => (
                          <li key={m.id}>
                            <strong>{m.title}:</strong> {m.amountLabel} —{" "}
                            {m.dueTrigger}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Assumptions & Exclusions */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
                <h2 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
                  Assumptions &amp; Client Responsibilities
                </h2>
                <ul className="mt-2.5 list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
                  {portal.snapshot.brief.assumptionsToConfirm.map((a) => (
                    <li key={a.id}>
                      <strong>{a.feature}:</strong> {a.statusLabel}
                    </li>
                  ))}
                  {portal.snapshot.proposal?.clientResponsibilities.map((c, idx) => (
                    <li key={`resp-${idx}`}>{c}</li>
                  ))}
                </ul>
              </section>

              <section className="rounded-2xl border border-violet-200 bg-white p-5 shadow-2xs dark:border-violet-900/60 dark:bg-[#111a2e]">
                <h2 className="text-sm font-bold text-violet-900 dark:text-violet-300">
                  Explicit Exclusions (Outside Phase 1 Unless Agreed)
                </h2>
                <ul className="mt-2.5 list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
                  {(portal.snapshot.proposal?.exclusions ?? []).length > 0 ? (
                    portal.snapshot.proposal!.exclusions.map((e, idx) => (
                      <li key={idx}>{e}</li>
                    ))
                  ) : (
                    <li>
                      Any feature or integration not listed under Confirmed Requirements.
                    </li>
                  )}
                </ul>
              </section>
            </div>

            {/* Client Response & Approval Form */}
            <section className="space-y-5 rounded-2xl border border-teal-200/80 bg-white p-6 shadow-sm dark:border-teal-900/60 dark:bg-[#111a2e]">
              <div>
                <h2 className="text-base font-bold text-[#0b1f3a] dark:text-white">
                  Your Review Response, Clarifications &amp; Approval
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Identify yourself below, answer open questions, suggest requested revisions separately from confirmed scope, or explicitly approve this version.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#0b1f3a] dark:text-slate-200">
                    Your Full Name *
                  </label>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-[#0b1f3a] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0b1f3a] dark:text-slate-200">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-[#0b1f3a] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {actionMessage && (
                <div
                  role="alert"
                  className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium ${
                    actionMessage.tone === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                      : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
                  }`}
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{actionMessage.text}</span>
                </div>
              )}

              {/* A. Clarification Answers */}
              <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-[#0b1f3a] dark:text-white">
                  <HelpCircle className="h-4 w-4 text-sky-700 dark:text-sky-400" />
                  1. Submit Clarification Answers
                </h3>

                {portal.snapshot.brief.questionsForClient.map((q, idx) => (
                  <div key={q.id} className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Q{idx + 1}: {q.question}
                    </label>
                    <input
                      type="text"
                      value={answersByQId[q.id] ?? ""}
                      onChange={(e) =>
                        setAnswersByQId((prev) => ({
                          ...prev,
                          [q.id]: e.target.value,
                        }))
                      }
                      placeholder="Write your answer..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                ))}

                <textarea
                  value={clarificationComment}
                  onChange={(e) => setClarificationComment(e.target.value)}
                  rows={2}
                  placeholder="Optional clarification notes..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={submittingAction !== null}
                    onClick={() => submitAction("clarification")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b1f3a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#143460] disabled:opacity-60 dark:bg-sky-700"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Submit Clarification Answers
                  </button>
                </div>
              </div>

              {/* B. Suggest Changes / Request Revisions */}
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/25 p-4 dark:border-amber-900/60 dark:bg-amber-950/15">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-[#0b1f3a] dark:text-white">
                  <MessageSquare className="h-4 w-4 text-amber-600" />
                  2. Suggest Changes or Request Revisions
                </h3>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <select
                    value={newChangeArea}
                    onChange={(e) =>
                      setNewChangeArea(
                        e.target.value as ClientSuggestedChange["targetArea"]
                      )
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold sm:col-span-3 dark:border-slate-700 dark:bg-slate-900"
                  >
                    {CHANGE_AREAS.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newChangeDesc}
                    onChange={(e) => setNewChangeDesc(e.target.value)}
                    placeholder="Requested change description..."
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-5 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    value={newChangeReason}
                    onChange={(e) => setNewChangeReason(e.target.value)}
                    placeholder="Reason (optional)"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-3 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleAddDraftChange}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-50 sm:col-span-1 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>

                {draftChanges.length > 0 && (
                  <ul className="space-y-1.5 text-xs">
                    {draftChanges.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2 dark:border-amber-900 dark:bg-slate-900"
                      >
                        <span>
                          <strong>[{item.targetArea}]</strong>{" "}
                          {item.description}
                          {item.reason ? ` — ${item.reason}` : ""}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftChanges((prev) =>
                              prev.filter((d) => d.id !== item.id)
                            )
                          }
                          aria-label="Remove change item"
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <textarea
                  value={changeComment}
                  onChange={(e) => setChangeComment(e.target.value)}
                  rows={2}
                  placeholder="Additional revision notes..."
                  className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={submittingAction !== null}
                    onClick={() => submitAction("change_request")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                  >
                    Submit Revision / Change Request
                  </button>
                </div>
              </div>

              {/* C. Explicit Approval */}
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  3. Explicit Scope &amp; Proposal Approval
                </h3>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={confirmedApproval}
                    disabled={alreadyApprovedCurrentVersion}
                    onChange={(e) => setConfirmedApproval(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I explicitly confirm and approve version{" "}
                    <strong>{portal.metadata.versionId}</strong> (confirmed requirements, deliverables, assumptions, exclusions, and commercial summary).
                  </span>
                </label>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={
                      alreadyApprovedCurrentVersion ||
                      !confirmedApproval ||
                      submittingAction !== null
                    }
                    onClick={() => submitAction("approve")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {alreadyApprovedCurrentVersion
                      ? "Version Already Approved"
                      : "Approve Current Version"}
                  </button>
                </div>
              </div>
            </section>

            {/* Recorded Submissions & Freelancer Decisions */}
            {portal.submissions.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
                <h2 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
                  Submitted Feedback &amp; Approval Log ({portal.submissions.length})
                </h2>
                <div className="mt-3 space-y-2.5 text-xs">
                  {portal.submissions.map((sub) => (
                    <div
                      key={sub.id}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#0b1f3a] dark:text-white">
                          {sub.clientName} ·{" "}
                          <span className="uppercase text-teal-700 dark:text-teal-300">
                            {sub.kind.replace("_", " ")}
                          </span>
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(sub.createdAt).toLocaleString()}
                        </span>
                      </div>
                      {sub.comment && (
                        <p className="mt-1 text-slate-600 dark:text-slate-300">
                          {sub.comment}
                        </p>
                      )}
                      {sub.suggestedChanges.length > 0 && (
                        <ul className="mt-2 space-y-1">
                          {sub.suggestedChanges.map((chg) => (
                            <li
                              key={chg.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                            >
                              <span>
                                <strong>[{chg.targetArea}]</strong>{" "}
                                {chg.description}
                              </span>
                              <span className="rounded-full border border-slate-200 px-2 py-0.5 text-[10px] font-semibold dark:border-slate-700">
                                {chg.decisionStatus}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
