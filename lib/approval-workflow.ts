import type { ProjectBrief } from "@/types/brief";
import type {
  ApprovedVersionRecord,
  EstimationDraft,
  FeedbackDecisionStatus,
  ProjectStatus,
  ProposalDocument,
  SavedProject,
} from "@/types/workspace";

/**
 * Pure client-safe workflow helpers for version preservation,
 * scope-change approval invalidation, and suggestion decision state.
 * (No Node crypto imports so it can run seamlessly in Next.js client components.)
 */

export const APPROVAL_WORKFLOW_STATUSES: ProjectStatus[] = [
  "Draft",
  "Shared",
  "Under Review",
  "Changes Requested",
  "Approved",
  "Revoked",
];

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function computeClientScopeFingerprint(
  brief: ProjectBrief,
  proposal: ProposalDocument | null,
  estimation?: EstimationDraft | null
): string {
  const canonical = JSON.stringify({
    title: brief.briefTitle.trim(),
    summary: brief.executiveSummary.trim(),
    objective: brief.projectObjective.trim(),
    audience: brief.targetAudience.trim(),
    confirmedRequirements: brief.confirmedRequirements.map((r) => r.text.trim()),
    deliverables: brief.deliverablesChecklist.map((d) => d.text.trim()),
    assumptions: brief.assumptionsToConfirm.map((a) => `${a.feature.trim()}|${a.rationale.trim()}`),
    dependencies: brief.dependencies.map((d) => d.text.trim()),
    constraints: brief.projectConstraints.map((c) => c.text.trim()),
    proposal: proposal
      ? {
          overview: proposal.projectOverview.trim(),
          proposedSolution: proposal.proposedSolution?.trim() ?? "",
          scopeOfWork: proposal.scopeOfWork.map((s) => s.trim()),
          deliverables: proposal.deliverables.map((d) => d.trim()),
          exclusions: proposal.exclusions.map((e) => e.trim()),
          timelineNote: proposal.timelineNote.trim(),
          budgetNote: proposal.budgetNote.trim(),
          revisionPolicy: proposal.revisionPolicy?.trim() ?? "",
        }
      : null,
    estimation: estimation
      ? {
          effortRange: estimation.effortRange,
          durationRange: estimation.durationRange,
          costRange: estimation.costRange,
        }
      : null,
  });

  // Dual-pass deterministic 64-bit-like hex fingerprint for browser-safe comparison
  return `${fnv1aHex(canonical)}-${fnv1aHex(canonical.split("").reverse().join(""))}`;
}

export function recordApprovedVersionOnProject(
  project: SavedProject,
  params: {
    approvedBy: string;
    approvedAt?: string;
    versionId?: string;
    versionLabel?: string;
  }
): SavedProject {
  const approvedAt = params.approvedAt ?? new Date().toISOString();
  const fingerprint = computeClientScopeFingerprint(
    project.brief,
    project.proposal,
    project.estimation
  );

  // Prevent duplicate approval for identical scope fingerprint when already Approved
  if (
    project.status === "Approved" &&
    project.activeApproval?.scopeDigest === fingerprint
  ) {
    return project;
  }

  const versionId =
    params.versionId ?? project.versions[0]?.versionId ?? `ver-app-${Date.now()}`;
  const versionLabel =
    params.versionLabel ?? project.versions[0]?.label ?? "Approved snapshot";

  const record: ApprovedVersionRecord = {
    approvalId: `appr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    versionId,
    versionLabel,
    approvedAt,
    approvedBy: params.approvedBy.trim() || "Client",
    scopeDigest: fingerprint,
    briefSnapshot: structuredClone(project.brief),
    proposalSnapshot: project.proposal ? structuredClone(project.proposal) : null,
  };

  const existingHistory = project.approvedVersions ?? [];
  return {
    ...project,
    status: "Approved",
    updatedAt: approvedAt,
    activeApproval: record,
    requiresReapproval: false,
    reapprovalReason: null,
    approvedVersions: [record, ...existingHistory],
  };
}

/**
 * Whenever scope/brief/proposal/estimation mutates after a prior client approval,
 * preserve the historical approved version, clear active approval, and require fresh approval.
 */
export function enforceReapprovalIfApprovedScopeChanged(
  previousProject: SavedProject,
  nextProject: SavedProject
): SavedProject {
  const wasApproved =
    previousProject.status === "Approved" || Boolean(previousProject.activeApproval);
  if (!wasApproved) {
    return nextProject;
  }

  const prevDigest =
    previousProject.activeApproval?.scopeDigest ??
    computeClientScopeFingerprint(
      previousProject.brief,
      previousProject.proposal,
      previousProject.estimation
    );
  const nextDigest = computeClientScopeFingerprint(
    nextProject.brief,
    nextProject.proposal,
    nextProject.estimation
  );

  if (prevDigest === nextDigest) {
    return nextProject;
  }

  // Ensure the prior approved state is preserved inside approvedVersions
  const priorHistory = nextProject.approvedVersions ?? [];
  const activeWasSaved =
    previousProject.activeApproval &&
    priorHistory.some(
      (v) => v.approvalId === previousProject.activeApproval?.approvalId
    );
  const preservedHistory: ApprovedVersionRecord[] = activeWasSaved
    ? priorHistory
    : previousProject.activeApproval
      ? [previousProject.activeApproval, ...priorHistory]
      : priorHistory.length > 0
        ? priorHistory
        : [
            {
              approvalId: `appr-preserved-${Date.now()}`,
              versionId:
                previousProject.versions[0]?.versionId ?? "prior-approved",
              versionLabel: "Previously approved scope",
              approvedAt: previousProject.updatedAt,
              approvedBy: "Client",
              scopeDigest: prevDigest,
              briefSnapshot: structuredClone(previousProject.brief),
              proposalSnapshot: previousProject.proposal
                ? structuredClone(previousProject.proposal)
                : null,
            },
          ];

  return {
    ...nextProject,
    status: "Draft",
    activeApproval: null,
    requiresReapproval: true,
    reapprovalReason:
      "Approved scope was modified. Previous approved version is preserved—fresh explicit client approval is required for the updated scope.",
    approvedVersions: preservedHistory,
  };
}

export function applyClientSuggestionDecisionToProject(
  project: SavedProject,
  params: {
    submissionId: string;
    changeId: string;
    decision: Exclude<FeedbackDecisionStatus, "Pending">;
    freelancerNote?: string;
    appendAcceptedToBrief?: boolean;
  }
): SavedProject {
  const submissions = project.clientSubmissions ?? [];
  let acceptedText: string | null = null;

  const updatedSubmissions = submissions.map((sub) => {
    if (sub.id !== params.submissionId) return sub;
    return {
      ...sub,
      suggestedChanges: sub.suggestedChanges.map((chg) => {
        if (chg.id !== params.changeId) return chg;
        if (params.decision === "Accepted") {
          acceptedText = `[${chg.targetArea}] ${chg.description}`;
        }
        return {
          ...chg,
          decisionStatus: params.decision,
          freelancerNote: params.freelancerNote?.trim() ?? chg.freelancerNote,
          decidedAt: new Date().toISOString(),
        };
      }),
    };
  });

  let nextBrief = project.brief;
  if (params.decision === "Accepted" && params.appendAcceptedToBrief && acceptedText) {
    nextBrief = {
      ...project.brief,
      confirmedRequirements: [
        ...project.brief.confirmedRequirements,
        {
          id: `req-client-${Date.now()}`,
          text: acceptedText,
          sourceQuote: acceptedText,
          evidenceStatus: "unverified",
        },
      ],
    };
  }

  const candidate: SavedProject = {
    ...project,
    brief: nextBrief,
    updatedAt: new Date().toISOString(),
    clientSubmissions: updatedSubmissions,
  };

  return enforceReapprovalIfApprovedScopeChanged(project, candidate);
}
