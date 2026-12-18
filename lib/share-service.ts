import {
  computeScopeDigest,
  generateUnguessableToken,
  hashTokenSha256,
  isValidRawTokenFormat,
  verifyTokenDigest,
} from "@/lib/share-crypto";
import type {
  ShareRepository,
  StoredShareLinkRecord,
} from "@/lib/storage/supabase-share-repo";
import type { ProjectBrief } from "@/types/brief";
import type {
  ClientClarificationAnswer,
  ClientSubmissionRecord,
  ClientSuggestedChange,
  EstimationDraft,
  FeedbackDecisionStatus,
  ProposalDocument,
  ShareLinkClientMetadata,
  SharedBriefClientSnapshot,
} from "@/types/workspace";

export class ShareServiceError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ShareServiceError";
    this.code = code;
    this.status = status;
  }
}

export function buildClientSnapshot(params: {
  projectName: string;
  brief: ProjectBrief;
  proposal: ProposalDocument | null;
  estimation: EstimationDraft | null;
}): SharedBriefClientSnapshot {
  const { projectName, brief, proposal, estimation } = params;
  return {
    projectName: projectName.trim() || brief.briefTitle,
    brief,
    proposal,
    estimationSummary: estimation
      ? {
          isIndicativeOnly: true,
          complexity: estimation.complexity,
          effortRange: estimation.effortRange,
          durationRange: estimation.durationRange,
          costRange: estimation.costRange,
        }
      : null,
  };
}

function toSafeMetadata(
  record: StoredShareLinkRecord
): ShareLinkClientMetadata {
  return {
    shareId: record.id,
    versionId: record.versionId,
    scopeDigest: record.scopeDigest,
    projectName: record.projectName,
    status: record.status,
    expiresAt: record.expiresAt,
    revokedAt: record.revokedAt,
    approvedAt: record.approvedAt,
    approvedBy: record.approvedBy,
    approvedVersionId: record.approvedVersionId,
    approvedScopeDigest: record.approvedScopeDigest,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function assertShareAccessible(
  record: StoredShareLinkRecord,
  nowMs = Date.now()
): void {
  if (record.status === "Revoked" || record.revokedAt !== null) {
    throw new ShareServiceError(
      "LINK_REVOKED",
      "This review link has been revoked by the freelancer and is no longer accessible.",
      410
    );
  }
  const expiresMs = Date.parse(record.expiresAt);
  if (!Number.isFinite(expiresMs) || nowMs > expiresMs) {
    throw new ShareServiceError(
      "LINK_EXPIRED",
      "This review link has expired. Ask the freelancer to issue a fresh review link.",
      410
    );
  }
}

export async function createShareLinkService(
  repo: ShareRepository,
  params: {
    projectId: string;
    ownerUserId?: string | null;
    projectName: string;
    versionId: string;
    brief: ProjectBrief;
    proposal: ProposalDocument | null;
    estimation: EstimationDraft | null;
    expiresInHours?: number;
    nowMs?: number;
  }
): Promise<{
  metadata: ShareLinkClientMetadata;
  shareToken: string;
  ownerToken: string;
}> {
  const hours = Math.max(1, Math.min(24 * 90, params.expiresInHours ?? 24 * 14));
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + hours * 3600_000).toISOString();

  const shareToken = generateUnguessableToken(32);
  const ownerToken = generateUnguessableToken(32);

  const scopeDigest = computeScopeDigest(
    params.brief,
    params.proposal,
    params.estimation
  );
  const snapshot = buildClientSnapshot({
    projectName: params.projectName,
    brief: params.brief,
    proposal: params.proposal,
    estimation: params.estimation,
  });

  const record: StoredShareLinkRecord = {
    id: `share-${nowMs}-${generateUnguessableToken(6)}`,
    projectId: params.projectId,
    ownerUserId: params.ownerUserId ?? null,
    projectName: snapshot.projectName,
    versionId: params.versionId,
    scopeDigest,
    tokenHash: hashTokenSha256(shareToken),
    ownerTokenHash: hashTokenSha256(ownerToken),
    status: "Shared",
    expiresAt,
    revokedAt: null,
    approvedAt: null,
    approvedBy: null,
    approvedVersionId: null,
    approvedScopeDigest: null,
    snapshot,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const saved = await repo.createShareLink(record);
  return {
    metadata: toSafeMetadata(saved),
    shareToken,
    ownerToken,
  };
}

async function resolveAndVerifyShareByToken(
  repo: ShareRepository,
  rawToken: string,
  nowMs = Date.now()
): Promise<StoredShareLinkRecord> {
  if (!isValidRawTokenFormat(rawToken)) {
    throw new ShareServiceError(
      "INVALID_TOKEN",
      "Invalid or malformed review link token.",
      404
    );
  }
  const digest = hashTokenSha256(rawToken.trim());
  const record = await repo.findByTokenHash(digest);
  if (!record || !verifyTokenDigest(rawToken, record.tokenHash)) {
    throw new ShareServiceError(
      "SHARE_NOT_FOUND",
      "Review link not found or no longer valid.",
      404
    );
  }
  assertShareAccessible(record, nowMs);
  return record;
}

export async function getClientPortalViewService(
  repo: ShareRepository,
  rawToken: string,
  nowMs = Date.now()
): Promise<{
  metadata: ShareLinkClientMetadata;
  snapshot: SharedBriefClientSnapshot;
  submissions: ClientSubmissionRecord[];
}> {
  let record = await resolveAndVerifyShareByToken(repo, rawToken, nowMs);

  // Opening a Shared link transitions it to Under Review (never automatically Approved!)
  if (record.status === "Shared") {
    record = await repo.updateShareLink(record.id, {
      status: "Under Review",
      updatedAt: new Date(nowMs).toISOString(),
    });
  }

  const submissions = await repo.listSubmissions(record.id);
  return {
    metadata: toSafeMetadata(record),
    snapshot: record.snapshot,
    submissions,
  };
}

export async function submitClientReviewService(
  repo: ShareRepository,
  rawToken: string,
  input: {
    action: "clarification" | "change_request" | "approve";
    clientName: string;
    clientEmail?: string | null;
    comment?: string;
    clarificationAnswers?: ClientClarificationAnswer[];
    suggestedChanges?: Array<{
      targetArea: ClientSuggestedChange["targetArea"];
      description: string;
      reason?: string;
    }>;
    confirmedApproval?: boolean;
  },
  nowMs = Date.now()
): Promise<{
  metadata: ShareLinkClientMetadata;
  submission: ClientSubmissionRecord;
}> {
  const record = await resolveAndVerifyShareByToken(repo, rawToken, nowMs);
  const clientName = input.clientName.trim();
  if (clientName.length < 2) {
    throw new ShareServiceError(
      "INVALID_CLIENT_NAME",
      "Please enter your name before submitting feedback or approval.",
      400
    );
  }

  const nowIso = new Date(nowMs).toISOString();

  if (input.action === "approve") {
    if (!input.confirmedApproval) {
      throw new ShareServiceError(
        "EXPLICIT_APPROVAL_REQUIRED",
        "Explicit approval confirmation is required. Scope is never approved automatically.",
        400
      );
    }

    // Prevent duplicate approval for the exact same version & scope digest
    if (
      record.status === "Approved" &&
      record.approvedVersionId === record.versionId &&
      record.approvedScopeDigest === record.scopeDigest
    ) {
      throw new ShareServiceError(
        "ALREADY_APPROVED",
        "This brief version has already been approved. No duplicate approval was recorded.",
        409
      );
    }

    const updated = await repo.updateShareLink(record.id, {
      status: "Approved",
      approvedAt: nowIso,
      approvedBy: clientName,
      approvedVersionId: record.versionId,
      approvedScopeDigest: record.scopeDigest,
      updatedAt: nowIso,
    });

    const submission = await repo.createSubmission({
      id: `sub-${nowMs}-${generateUnguessableToken(5)}`,
      shareId: record.id,
      versionId: record.versionId,
      scopeDigest: record.scopeDigest,
      kind: "approval",
      clientName,
      clientEmail: input.clientEmail?.trim() || null,
      comment:
        input.comment?.trim() ||
        `Explicitly approved version ${record.versionId} by ${clientName}.`,
      clarificationAnswers: input.clarificationAnswers ?? [],
      suggestedChanges: [],
      createdAt: nowIso,
    });

    return { metadata: toSafeMetadata(updated), submission };
  }

  if (input.action === "change_request") {
    const rawSuggestions = input.suggestedChanges ?? [];
    if (rawSuggestions.length === 0 && !(input.comment && input.comment.trim().length >= 5)) {
      throw new ShareServiceError(
        "EMPTY_CHANGE_REQUEST",
        "Add at least one suggested change or detailed feedback note.",
        400
      );
    }

    const suggestedChanges: ClientSuggestedChange[] = rawSuggestions.map((s, idx) => ({
      id: `chg-${nowMs}-${idx + 1}`,
      targetArea: s.targetArea,
      description: s.description.trim(),
      reason: s.reason?.trim() || "",
      decisionStatus: "Pending",
      freelancerNote: "",
      decidedAt: null,
    }));

    const submission = await repo.createSubmission({
      id: `sub-${nowMs}-${generateUnguessableToken(5)}`,
      shareId: record.id,
      versionId: record.versionId,
      scopeDigest: record.scopeDigest,
      kind: "change_request",
      clientName,
      clientEmail: input.clientEmail?.trim() || null,
      comment: input.comment?.trim() || "",
      clarificationAnswers: input.clarificationAnswers ?? [],
      suggestedChanges,
      createdAt: nowIso,
    });

    const updated = await repo.updateShareLink(record.id, {
      status: "Changes Requested",
      updatedAt: nowIso,
    });

    return { metadata: toSafeMetadata(updated), submission };
  }

  // Clarification answers submission
  const answers = (input.clarificationAnswers ?? []).filter(
    (a) => a.answer.trim().length > 0
  );
  if (answers.length === 0 && !(input.comment && input.comment.trim().length >= 3)) {
    throw new ShareServiceError(
      "EMPTY_CLARIFICATION",
      "Provide at least one clarification answer or comment.",
      400
    );
  }

  const submission = await repo.createSubmission({
    id: `sub-${nowMs}-${generateUnguessableToken(5)}`,
    shareId: record.id,
    versionId: record.versionId,
    scopeDigest: record.scopeDigest,
    kind: "clarification",
    clientName,
    clientEmail: input.clientEmail?.trim() || null,
    comment: input.comment?.trim() || "",
    clarificationAnswers: answers,
    suggestedChanges: [],
    createdAt: nowIso,
  });

  const nextStatus =
    record.status === "Shared" ? "Under Review" : record.status;
  const updated = await repo.updateShareLink(record.id, {
    status: nextStatus,
    updatedAt: nowIso,
  });

  return { metadata: toSafeMetadata(updated), submission };
}

async function resolveAndVerifyOwner(
  repo: ShareRepository,
  shareId: string,
  ownerToken: string | null | undefined,
  expectedOwnerUserId?: string | null
): Promise<StoredShareLinkRecord> {
  if (!ownerToken || !isValidRawTokenFormat(ownerToken)) {
    throw new ShareServiceError(
      "UNAUTHORIZED",
      "Missing or malformed owner access token.",
      401
    );
  }
  const record = await repo.findById(shareId);
  if (!record) {
    throw new ShareServiceError("SHARE_NOT_FOUND", "Share record not found.", 404);
  }
  if (
    expectedOwnerUserId &&
    record.ownerUserId &&
    record.ownerUserId !== expectedOwnerUserId
  ) {
    throw new ShareServiceError(
      "FORBIDDEN",
      "You do not have permission to access another user's share link.",
      403
    );
  }
  if (!verifyTokenDigest(ownerToken, record.ownerTokenHash)) {
    throw new ShareServiceError(
      "FORBIDDEN",
      "Invalid owner access token for this share link.",
      403
    );
  }
  return record;
}

export async function getOwnerShareDetailsService(
  repo: ShareRepository,
  shareId: string,
  ownerToken: string | null | undefined,
  expectedOwnerUserId?: string | null
): Promise<{
  metadata: ShareLinkClientMetadata;
  submissions: ClientSubmissionRecord[];
}> {
  const record = await resolveAndVerifyOwner(
    repo,
    shareId,
    ownerToken,
    expectedOwnerUserId
  );
  const submissions = await repo.listSubmissions(record.id);
  return {
    metadata: toSafeMetadata(record),
    submissions,
  };
}

export async function updateShareByOwnerService(
  repo: ShareRepository,
  shareId: string,
  ownerToken: string | null | undefined,
  action:
    | { type: "revoke" }
    | { type: "extend"; expiresInHours: number }
    | {
        type: "republish";
        versionId: string;
        projectName: string;
        brief: ProjectBrief;
        proposal: ProposalDocument | null;
        estimation: EstimationDraft | null;
      },
  nowMs = Date.now(),
  expectedOwnerUserId?: string | null
): Promise<ShareLinkClientMetadata> {
  const record = await resolveAndVerifyOwner(
    repo,
    shareId,
    ownerToken,
    expectedOwnerUserId
  );
  const nowIso = new Date(nowMs).toISOString();

  if (action.type === "revoke") {
    const updated = await repo.updateShareLink(record.id, {
      status: "Revoked",
      revokedAt: nowIso,
      updatedAt: nowIso,
    });
    return toSafeMetadata(updated);
  }

  if (action.type === "extend") {
    if (record.status === "Revoked" || record.revokedAt !== null) {
      throw new ShareServiceError(
        "LINK_REVOKED",
        "Revoked share links cannot be extended. Create a new share link instead.",
        409
      );
    }
    const hours = Math.max(1, Math.min(24 * 90, action.expiresInHours));
    const updated = await repo.updateShareLink(record.id, {
      expiresAt: new Date(nowMs + hours * 3600_000).toISOString(),
      updatedAt: nowIso,
    });
    return toSafeMetadata(updated);
  }

  // Republish updated scope -> invalidates prior approval on live link so fresh client sign-off is required
  if (record.status === "Revoked" || record.revokedAt !== null) {
    throw new ShareServiceError(
      "LINK_REVOKED",
      "Revoked links cannot be republished. Issue a new share link.",
      409
    );
  }

  const nextDigest = computeScopeDigest(
    action.brief,
    action.proposal,
    action.estimation
  );
  const scopeChanged = nextDigest !== record.scopeDigest;
  const nextSnapshot = buildClientSnapshot({
    projectName: action.projectName,
    brief: action.brief,
    proposal: action.proposal,
    estimation: action.estimation,
  });

  const updated = await repo.updateShareLink(record.id, {
    versionId: action.versionId,
    scopeDigest: nextDigest,
    snapshot: nextSnapshot,
    // Require fresh approval if previously approved and scope digest changed
    status: scopeChanged ? "Shared" : record.status,
    approvedAt: scopeChanged ? null : record.approvedAt,
    approvedBy: scopeChanged ? null : record.approvedBy,
    approvedVersionId: scopeChanged ? null : record.approvedVersionId,
    approvedScopeDigest: scopeChanged ? null : record.approvedScopeDigest,
    updatedAt: nowIso,
  });

  return toSafeMetadata(updated);
}

export async function decideClientSuggestionByOwnerService(
  repo: ShareRepository,
  params: {
    shareId: string;
    ownerToken: string | null | undefined;
    expectedOwnerUserId?: string | null;
    submissionId: string;
    changeId: string;
    decision: Exclude<FeedbackDecisionStatus, "Pending">;
    freelancerNote?: string;
  },
  nowMs = Date.now()
): Promise<ClientSubmissionRecord> {
  const record = await resolveAndVerifyOwner(
    repo,
    params.shareId,
    params.ownerToken,
    params.expectedOwnerUserId
  );
  const submissions = await repo.listSubmissions(record.id);
  const target = submissions.find((s) => s.id === params.submissionId);
  if (!target) {
    throw new ShareServiceError(
      "SUBMISSION_NOT_FOUND",
      "Client submission not found for this share.",
      404
    );
  }

  let matched = false;
  const nextChanges = target.suggestedChanges.map((chg) => {
    if (chg.id !== params.changeId) return chg;
    matched = true;
    return {
      ...chg,
      decisionStatus: params.decision,
      freelancerNote: params.freelancerNote?.trim() ?? "",
      decidedAt: new Date(nowMs).toISOString(),
    };
  });

  if (!matched) {
    throw new ShareServiceError(
      "CHANGE_ITEM_NOT_FOUND",
      "Requested change item not found.",
      404
    );
  }

  return repo.updateSubmission(target.id, { suggestedChanges: nextChanges });
}
