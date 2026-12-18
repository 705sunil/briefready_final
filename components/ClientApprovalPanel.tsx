"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  History,
  Link2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  applyClientSuggestionDecisionToProject,
  recordApprovedVersionOnProject,
} from "@/lib/approval-workflow";
import { copyTextToClipboard } from "@/lib/clipboard";
import { loadDemoProjects } from "@/lib/storage/projects-store";
import type {
  ClientSubmissionRecord,
  FeedbackDecisionStatus,
  SavedProject,
  ShareLinkClientMetadata,
  SystemHealthStatus,
} from "@/types/workspace";

interface ClientApprovalPanelProps {
  project: SavedProject;
  health: SystemHealthStatus;
  isDemoMode?: boolean;
  onUpdateProject: (updatedProject: SavedProject) => void;
}

const EXPIRY_OPTIONS = [
  { label: "24 hours", hours: 24 },
  { label: "7 days", hours: 24 * 7 },
  { label: "14 days", hours: 24 * 14 },
  { label: "30 days", hours: 24 * 30 },
];

export function ClientApprovalPanel({
  project,
  health,
  isDemoMode = false,
  onUpdateProject,
}: ClientApprovalPanelProps) {
  const [expiresInHours, setExpiresInHours] = useState(24 * 14);
  const [creatingShare, setCreatingShare] = useState(false);
  const [syncingShare, setSyncingShare] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [appendAcceptedToBrief, setAppendAcceptedToBrief] = useState(true);
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [offlineApprover, setOfflineApprover] = useState("");
  const [offlineConfirm, setOfflineConfirm] = useState(false);

  const shareAvailable = Boolean(health.shareStorageConfigured);
  const activeShare = project.shareRef ?? null;
  const approvedHistory = project.approvedVersions ?? [];
  const submissions = project.clientSubmissions ?? [];

  async function handleCreateShareLink() {
    if (!shareAvailable || creatingShare) return;
    setCreatingShare(true);
    setShareError(null);
    try {
      const versionId =
        project.versions[0]?.versionId ?? `ver-${Date.now()}`;
      const res = await fetch("/api/shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          projectName: project.name,
          versionId,
          brief: project.brief,
          proposal: project.proposal,
          estimation: project.estimation,
          expiresInHours,
        }),
      });
      const data = (await res.json()) as {
        metadata?: ShareLinkClientMetadata;
        sharePath?: string;
        ownerToken?: string;
        error?: string;
      };
      if (!res.ok || !data.metadata || !data.sharePath || !data.ownerToken) {
        throw new Error(data.error || "Unable to create secure share link.");
      }

      const fullUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}${data.sharePath}`
          : data.sharePath;

      onUpdateProject({
        ...project,
        status: "Shared",
        updatedAt: new Date().toISOString(),
        shareRef: {
          shareId: data.metadata.shareId,
          ownerToken: data.ownerToken,
          shareUrl: fullUrl,
          versionId: data.metadata.versionId,
          scopeDigest: data.metadata.scopeDigest,
          expiresAt: data.metadata.expiresAt,
          createdAt: data.metadata.createdAt,
        },
      });
    } catch (err) {
      setShareError(
        err instanceof Error ? err.message : "Share link creation failed."
      );
    } finally {
      setCreatingShare(false);
    }
  }

  async function handleSyncFromPortal() {
    if (!activeShare || syncingShare) return;
    setSyncingShare(true);
    setShareError(null);
    try {
      const res = await fetch(
        `/api/shares/${encodeURIComponent(activeShare.shareId)}`,
        {
          headers: {
            "x-briefready-owner-token": activeShare.ownerToken,
          },
          cache: "no-store",
        }
      );
      const data = (await res.json()) as {
        metadata?: ShareLinkClientMetadata;
        submissions?: ClientSubmissionRecord[];
        error?: string;
      };
      if (!res.ok || !data.metadata) {
        throw new Error(data.error || "Failed to sync client feedback.");
      }

      let nextProject: SavedProject = {
        ...project,
        status: data.metadata.status,
        updatedAt: new Date().toISOString(),
        clientSubmissions: data.submissions ?? project.clientSubmissions,
        shareRef: {
          ...activeShare,
          expiresAt: data.metadata.expiresAt,
          versionId: data.metadata.versionId,
          scopeDigest: data.metadata.scopeDigest,
        },
      };

      if (
        data.metadata.status === "Approved" &&
        data.metadata.approvedBy &&
        data.metadata.approvedAt
      ) {
        nextProject = recordApprovedVersionOnProject(nextProject, {
          approvedBy: data.metadata.approvedBy,
          approvedAt: data.metadata.approvedAt,
          versionId: data.metadata.approvedVersionId ?? data.metadata.versionId,
        });
      }

      onUpdateProject(nextProject);
    } catch (err) {
      setShareError(
        err instanceof Error ? err.message : "Failed to sync portal state."
      );
    } finally {
      setSyncingShare(false);
    }
  }

  async function handleOwnerShareAction(action: "revoke" | "republish") {
    if (!activeShare || actionLoadingId) return;
    setActionLoadingId(action);
    setShareError(null);
    try {
      const versionId =
        project.versions[0]?.versionId ?? `ver-${Date.now()}`;
      const res = await fetch(
        `/api/shares/${encodeURIComponent(activeShare.shareId)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "x-briefready-owner-token": activeShare.ownerToken,
          },
          body: JSON.stringify(
            action === "revoke"
              ? { action: "revoke" }
              : {
                  action: "republish",
                  versionId,
                  projectName: project.name,
                  brief: project.brief,
                  proposal: project.proposal,
                  estimation: project.estimation,
                }
          ),
        }
      );
      const data = (await res.json()) as {
        metadata?: ShareLinkClientMetadata;
        error?: string;
      };
      if (!res.ok || !data.metadata) {
        throw new Error(data.error || `Failed to ${action} share link.`);
      }

      onUpdateProject({
        ...project,
        status: data.metadata.status,
        updatedAt: new Date().toISOString(),
        activeApproval:
          action === "republish" ? null : project.activeApproval,
        requiresReapproval:
          action === "republish" ? false : project.requiresReapproval,
        shareRef:
          action === "revoke"
            ? null
            : {
                ...activeShare,
                versionId: data.metadata.versionId,
                scopeDigest: data.metadata.scopeDigest,
              },
      });
    } catch (err) {
      setShareError(
        err instanceof Error ? err.message : `Failed to ${action} link.`
      );
    } finally {
      setActionLoadingId(null);
    }
  }

  async function handleDecideSuggestion(
    submissionId: string,
    changeId: string,
    decision: Exclude<FeedbackDecisionStatus, "Pending">
  ) {
    const note = decisionNotes[changeId] ?? "";
    setShareError(null);

    if (activeShare && shareAvailable) {
      setActionLoadingId(changeId);
      try {
        const res = await fetch(
          `/api/shares/${encodeURIComponent(
            activeShare.shareId
          )}/feedback/${encodeURIComponent(changeId)}`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              "x-briefready-owner-token": activeShare.ownerToken,
            },
            body: JSON.stringify({
              submissionId,
              decision,
              freelancerNote: note,
            }),
          }
        );
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          throw new Error(data.error || "Failed to record suggestion decision.");
        }
      } catch (err) {
        setShareError(
          err instanceof Error ? err.message : "Failed to save decision."
        );
        setActionLoadingId(null);
        return;
      } finally {
        setActionLoadingId(null);
      }
    }

    const updated = applyClientSuggestionDecisionToProject(project, {
      submissionId,
      changeId,
      decision,
      freelancerNote: note,
      appendAcceptedToBrief: decision === "Accepted" && appendAcceptedToBrief,
    });
    onUpdateProject(updated);
  }

  function handleRecordOfflineApproval() {
    if (!offlineConfirm || offlineApprover.trim().length < 2) return;
    const updated = recordApprovedVersionOnProject(project, {
      approvedBy: offlineApprover.trim(),
    });
    onUpdateProject(updated);
    setOfflineApprover("");
    setOfflineConfirm(false);
  }

  const demoPreviewPath = `/review/demo-preview?projectId=${encodeURIComponent(project.id)}`;

  async function handleCopyDemoLink() {
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${demoPreviewPath}`
        : demoPreviewPath;
    const ok = await copyTextToClipboard(fullUrl);
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    }
  }

  function handleSyncDemoPortal() {
    const latest = loadDemoProjects().find((p) => p.id === project.id);
    if (latest) {
      onUpdateProject(latest);
    }
  }

  async function handleCopyUrl() {
    if (!activeShare) return;
    const ok = await copyTextToClipboard(activeShare.shareUrl);
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    }
  }

  return (
    <div className="space-y-4">
      {/* Re-approval warning if previously approved scope changed */}
      {project.requiresReapproval && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-bold">Fresh Client Approval Required</p>
              <p className="mt-0.5 leading-relaxed">
                {project.reapprovalReason ??
                  "Approved scope changed. Previous approved version has been preserved below; share or record explicit approval for the new scope."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 1. Secure External Sharing Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Link2 className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h3 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
                Secure Client Share Link &amp; Review Portal
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Issues 256-bit unguessable tokens, stores only SHA-256 digests server-side, enforces expiration/revocation, and prevents duplicate approvals.
            </p>
          </div>
        </div>

        {isDemoMode ? (
          <div className="mt-4 space-y-3 text-xs">
            <div className="rounded-xl border border-teal-200 bg-teal-50/45 p-4 dark:border-teal-900/60 dark:bg-teal-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#0b1f3a] dark:text-white">
                  Client Review Portal Preview
                </span>
                <span className="rounded-full border border-teal-200 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-teal-800 dark:border-teal-800 dark:bg-slate-900 dark:text-teal-300">
                  Interactive Preview
                </span>
              </div>
              <p className="mt-1.5 leading-relaxed text-slate-600 dark:text-slate-300">
                Preview the exact client-facing approval portal for this project in your browser. Submit clarification answers, suggest scope changes, or test explicit client approval, then review the feedback right below.
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <a
                  href={demoPreviewPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Open Client Review Portal
                </a>

                <button
                  type="button"
                  onClick={handleCopyDemoLink}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0b1f3a] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Link Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Preview Link
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleSyncDemoPortal}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Sync Client Feedback
                </button>
              </div>
            </div>
          </div>
        ) : !shareAvailable ? (
          <div
            role="status"
            className="mt-4 rounded-xl border border-slate-200 bg-slate-50/90 p-4 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300"
          >
            <p className="font-semibold text-[#0b1f3a] dark:text-white">
              External Cloud Share Links Unavailable
            </p>
            <p className="mt-1 leading-relaxed">
              Multi-user cloud share links are currently unavailable in this environment. You can still record an explicit offline client approval below.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3 text-xs">
            {shareError && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                {shareError}
              </p>
            )}

            {activeShare ? (
              <div className="space-y-3 rounded-xl border border-teal-200 bg-teal-50/40 p-3.5 dark:border-teal-900/60 dark:bg-teal-950/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#0b1f3a] dark:text-white">
                    Active Share Link (Version: {activeShare.versionId})
                  </span>
                  <span className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <Clock className="h-3 w-3" />
                    Expires {new Date(activeShare.expiresAt).toLocaleString()}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={activeShare.shareUrl}
                    aria-label="Client review link"
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0b1f3a] px-3 py-1.5 font-semibold text-white dark:bg-teal-600"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Link
                      </>
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={syncingShare}
                    onClick={handleSyncFromPortal}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-[#0b1f3a] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {syncingShare ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Sync Client Feedback &amp; Status
                  </button>

                  <button
                    type="button"
                    disabled={actionLoadingId !== null}
                    onClick={() => handleOwnerShareAction("republish")}
                    className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-white px-3 py-1.5 font-semibold text-teal-800 hover:bg-teal-50 dark:border-teal-800 dark:bg-slate-800 dark:text-teal-300"
                  >
                    Push Updated Scope (Require Fresh Approval)
                  </button>

                  <button
                    type="button"
                    disabled={actionLoadingId !== null}
                    onClick={() => handleOwnerShareAction("revoke")}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-800 dark:text-rose-300"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Revoke Link
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300">
                    Link expiration:
                  </label>
                  <select
                    value={expiresInHours}
                    onChange={(e) => setExpiresInHours(Number(e.target.value))}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold dark:border-slate-700 dark:bg-slate-900"
                  >
                    {EXPIRY_OPTIONS.map((opt) => (
                      <option key={opt.hours} value={opt.hours}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={creatingShare}
                  onClick={handleCreateShareLink}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 font-semibold text-white hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-600"
                >
                  {creatingShare ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                  Generate Secure Review Link
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. Client Feedback & Requested Changes Management */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
              Client Feedback &amp; Requested Changes ({submissions.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Requested changes are isolated from confirmed scope until you accept them. Accepting changes onto an approved brief triggers fresh approval.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={appendAcceptedToBrief}
              onChange={(e) => setAppendAcceptedToBrief(e.target.checked)}
            />
            Merge accepted suggestions into Brief Requirements
          </label>
        </div>

        {submissions.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No client feedback or change requests recorded yet.
          </p>
        ) : (
          <div className="mt-3 space-y-3 text-xs">
            {submissions.map((sub) => (
              <div
                key={sub.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#0b1f3a] dark:text-white">
                    {sub.clientName} ·{" "}
                    <span className="text-teal-700 dark:text-teal-300">
                      {sub.kind.replace("_", " ").toUpperCase()}
                    </span>
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {new Date(sub.createdAt).toLocaleString()}
                  </span>
                </div>
                {sub.comment && (
                  <p className="mt-1.5 text-slate-700 dark:text-slate-300">
                    {sub.comment}
                  </p>
                )}

                {sub.clarificationAnswers.length > 0 && (
                  <div className="mt-2 space-y-1 rounded-lg border border-sky-200 bg-white p-2.5 dark:border-sky-900/60 dark:bg-slate-900">
                    <p className="font-bold text-sky-900 dark:text-sky-300">
                      Clarification Answers
                    </p>
                    {sub.clarificationAnswers.map((ans) => (
                      <div key={ans.questionId}>
                        <p className="font-medium">{ans.question}</p>
                        <p className="text-slate-600 dark:text-slate-300">
                          → {ans.answer}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {sub.suggestedChanges.length > 0 && (
                  <div className="mt-2.5 space-y-2">
                    <p className="font-bold text-amber-900 dark:text-amber-300">
                      Requested Changes (Separate from Confirmed Scope)
                    </p>
                    {sub.suggestedChanges.map((chg) => (
                      <div
                        key={chg.id}
                        className="rounded-lg border border-amber-200 bg-white p-3 dark:border-amber-900/50 dark:bg-slate-950/50"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                              {chg.targetArea}
                            </span>
                            <p className="mt-1 font-semibold text-[#0b1f3a] dark:text-slate-100">
                              {chg.description}
                            </p>
                            {chg.reason && (
                              <p className="text-[11px] text-slate-500">
                                Reason: {chg.reason}
                              </p>
                            )}
                          </div>

                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              chg.decisionStatus === "Accepted"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : chg.decisionStatus === "Rejected"
                                  ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                                  : "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            }`}
                          >
                            {chg.decisionStatus}
                          </span>
                        </div>

                        {chg.decisionStatus === "Pending" ? (
                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={decisionNotes[chg.id] ?? ""}
                              onChange={(e) =>
                                setDecisionNotes((prev) => ({
                                  ...prev,
                                  [chg.id]: e.target.value,
                                }))
                              }
                              placeholder="Optional decision note..."
                              className="min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                            />
                            <button
                              type="button"
                              disabled={actionLoadingId === chg.id}
                              onClick={() =>
                                handleDecideSuggestion(
                                  sub.id,
                                  chg.id,
                                  "Accepted"
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 font-semibold text-white hover:bg-emerald-800"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Accept
                            </button>
                            <button
                              type="button"
                              disabled={actionLoadingId === chg.id}
                              onClick={() =>
                                handleDecideSuggestion(
                                  sub.id,
                                  chg.id,
                                  "Rejected"
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                            >
                              <XCircle className="h-3 w-3" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          chg.freelancerNote && (
                            <p className="mt-1 text-[11px] text-slate-500">
                              Decision note: {chg.freelancerNote}
                            </p>
                          )
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Explicit Approval Recording & Preserved Approved Versions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-[#111a2e]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            <h3 className="text-sm font-bold text-[#0b1f3a] dark:text-white">
              Preserved Approved Versions ({approvedHistory.length})
            </h3>
          </div>
          {project.status === "Approved" && project.activeApproval && (
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              Current Version Approved by {project.activeApproval.approvedBy}
            </span>
          )}
        </div>

        {/* Manual offline approval log (requires explicit checkbox + signer name) */}
        <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/50">
          <p className="font-bold text-[#0b1f3a] dark:text-white">
            Record Explicit Client Sign-Off (Offline / Email / Signed PDF)
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Creates an immutable approved snapshot preserved even if scope changes later. Duplicate approval of the exact same scope is blocked automatically.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={offlineApprover}
              onChange={(e) => setOfflineApprover(e.target.value)}
              placeholder="Client / approver full name..."
              className="min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px]">
              <input
                type="checkbox"
                checked={offlineConfirm}
                onChange={(e) => setOfflineConfirm(e.target.checked)}
              />
              Explicit client sign-off received
            </label>
            <button
              type="button"
              disabled={
                !offlineConfirm ||
                offlineApprover.trim().length < 2 ||
                project.status === "Approved"
              }
              onClick={handleRecordOfflineApproval}
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {project.status === "Approved"
                ? "Current Scope Approved"
                : "Record Approved Snapshot"}
            </button>
          </div>
        </div>

        {approvedHistory.length > 0 && (
          <div className="mt-3 space-y-2 text-xs">
            {approvedHistory.map((ver) => (
              <div
                key={ver.approvalId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/35 px-3.5 py-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/20"
              >
                <div>
                  <p className="flex items-center gap-1.5 font-bold text-[#0b1f3a] dark:text-white">
                    <History className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                    {ver.versionLabel} · Approved by {ver.approvedBy}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {new Date(ver.approvedAt).toLocaleString()} · Digest{" "}
                    <code>{ver.scopeDigest.slice(0, 12)}</code> ·{" "}
                    {ver.briefSnapshot.confirmedRequirements.length} confirmed reqs
                  </p>
                </div>
                <span className="rounded-full border border-emerald-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  Preserved Snapshot
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
