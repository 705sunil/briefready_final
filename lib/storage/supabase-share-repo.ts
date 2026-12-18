import {
  isValidServiceRoleKey,
  isValidSupabaseApiUrl,
} from "@/lib/supabase/config";
import type {
  ClientSubmissionRecord,
  ProjectStatus,
  SharedBriefClientSnapshot,
} from "@/types/workspace";

export interface StoredShareLinkRecord {
  id: string;
  projectId: string;
  ownerUserId?: string | null;
  projectName: string;
  versionId: string;
  scopeDigest: string;
  tokenHash: string;
  ownerTokenHash: string;
  status: ProjectStatus;
  expiresAt: string;
  revokedAt: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
  approvedVersionId: string | null;
  approvedScopeDigest: string | null;
  snapshot: SharedBriefClientSnapshot;
  createdAt: string;
  updatedAt: string;
}

export interface ShareRepository {
  createShareLink(record: StoredShareLinkRecord): Promise<StoredShareLinkRecord>;
  findByTokenHash(tokenHash: string): Promise<StoredShareLinkRecord | null>;
  findById(shareId: string): Promise<StoredShareLinkRecord | null>;
  updateShareLink(
    shareId: string,
    patch: Partial<
      Pick<
        StoredShareLinkRecord,
        | "versionId"
        | "scopeDigest"
        | "status"
        | "expiresAt"
        | "revokedAt"
        | "approvedAt"
        | "approvedBy"
        | "approvedVersionId"
        | "approvedScopeDigest"
        | "snapshot"
        | "updatedAt"
      >
    >
  ): Promise<StoredShareLinkRecord>;
  createSubmission(
    submission: ClientSubmissionRecord
  ): Promise<ClientSubmissionRecord>;
  listSubmissions(shareId: string): Promise<ClientSubmissionRecord[]>;
  updateSubmission(
    submissionId: string,
    patch: Pick<ClientSubmissionRecord, "suggestedChanges">
  ): Promise<ClientSubmissionRecord>;
}

export function getShareStorageStatus(
  env: Record<string, string | undefined> = process.env
): { configured: boolean; blocker: string | null } {
  const url = (
    env.SUPABASE_URL?.trim() ||
    env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    ""
  ).replace(/\/$/, "");
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  if (!isValidSupabaseApiUrl(url)) {
    return {
      configured: false,
      blocker:
        "Secure persistent share storage is unavailable: SUPABASE_URL must be your API endpoint (https://<project-ref>.supabase.co).",
    };
  }

  if (!isValidServiceRoleKey(serviceKey)) {
    const isPublishable = serviceKey.startsWith("sb_publishable_");
    return {
      configured: false,
      blocker: isPublishable
        ? "Secure persistent share storage requires a Supabase secret/service-role key in SUPABASE_SERVICE_ROLE_KEY (a publishable sb_publishable_... key cannot bypass RLS)."
        : "Secure persistent share storage is unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured in .env.local (with supabase/schema.sql applied). External multi-user share links remain disabled rather than faked.",
    };
  }

  return { configured: true, blocker: null };
}

function getSupabaseAdminConfig(
  env: Record<string, string | undefined> = process.env
): { url: string; key: string } | null {
  const status = getShareStorageStatus(env);
  if (!status.configured) return null;
  const url = (
    env.SUPABASE_URL?.trim() ||
    env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    ""
  ).replace(/\/$/, "");
  const key = env.SUPABASE_SERVICE_ROLE_KEY!.trim();
  return { url, key };
}

function adminHeaders(key: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    apikey: key,
    Authorization: `Bearer ${key}`,
  };
}

interface SupabaseShareRow {
  id: string;
  project_id: string;
  owner_user_id?: string | null;
  project_name: string;
  version_id: string;
  scope_digest: string;
  token_hash: string;
  owner_token_hash: string;
  status: ProjectStatus;
  expires_at: string;
  revoked_at: string | null;
  approved_at: string | null;
  approved_by: string | null;
  approved_version_id: string | null;
  approved_scope_digest: string | null;
  snapshot: SharedBriefClientSnapshot;
  created_at: string;
  updated_at: string;
}

interface SupabaseSubmissionRow {
  id: string;
  share_id: string;
  version_id: string;
  scope_digest: string;
  kind: ClientSubmissionRecord["kind"];
  client_name: string;
  client_email: string | null;
  comment: string;
  clarification_answers: ClientSubmissionRecord["clarificationAnswers"];
  suggested_changes: ClientSubmissionRecord["suggestedChanges"];
  created_at: string;
}

function rowToShareRecord(row: SupabaseShareRow): StoredShareLinkRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    ownerUserId: row.owner_user_id ?? null,
    projectName: row.project_name,
    versionId: row.version_id,
    scopeDigest: row.scope_digest,
    tokenHash: row.token_hash,
    ownerTokenHash: row.owner_token_hash,
    status: row.status,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    approvedAt: row.approved_at,
    approvedBy: row.approved_by,
    approvedVersionId: row.approved_version_id,
    approvedScopeDigest: row.approved_scope_digest,
    snapshot: row.snapshot,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToSubmission(row: SupabaseSubmissionRow): ClientSubmissionRecord {
  return {
    id: row.id,
    shareId: row.share_id,
    versionId: row.version_id,
    scopeDigest: row.scope_digest,
    kind: row.kind,
    clientName: row.client_name,
    clientEmail: row.client_email,
    comment: row.comment,
    clarificationAnswers: row.clarification_answers ?? [],
    suggestedChanges: row.suggested_changes ?? [],
    createdAt: row.created_at,
  };
}

export class SupabaseShareRepository implements ShareRepository {
  private readonly cfg: { url: string; key: string };

  constructor(cfg: { url: string; key: string }) {
    this.cfg = cfg;
  }

  async createShareLink(
    record: StoredShareLinkRecord
  ): Promise<StoredShareLinkRecord> {
    const res = await fetch(`${this.cfg.url}/rest/v1/briefready_share_links`, {
      method: "POST",
      headers: {
        ...adminHeaders(this.cfg.key),
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        id: record.id,
        project_id: record.projectId,
        owner_user_id: record.ownerUserId ?? null,
        project_name: record.projectName,
        version_id: record.versionId,
        scope_digest: record.scopeDigest,
        token_hash: record.tokenHash,
        owner_token_hash: record.ownerTokenHash,
        status: record.status,
        expires_at: record.expiresAt,
        revoked_at: record.revokedAt,
        approved_at: record.approvedAt,
        approved_by: record.approvedBy,
        approved_version_id: record.approvedVersionId,
        approved_scope_digest: record.approvedScopeDigest,
        snapshot: record.snapshot,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
      }),
    });
    if (!res.ok) {
      throw new Error(`Share link database write failed (HTTP ${res.status}).`);
    }
    const rows = (await res.json()) as SupabaseShareRow[];
    return rows[0] ? rowToShareRecord(rows[0]) : record;
  }

  async findByTokenHash(
    tokenHash: string
  ): Promise<StoredShareLinkRecord | null> {
    const res = await fetch(
      `${this.cfg.url}/rest/v1/briefready_share_links?token_hash=eq.${encodeURIComponent(
        tokenHash
      )}&limit=1`,
      {
        method: "GET",
        headers: adminHeaders(this.cfg.key),
        cache: "no-store",
      }
    );
    if (!res.ok) {
      throw new Error(`Share lookup failed (HTTP ${res.status}).`);
    }
    const rows = (await res.json()) as SupabaseShareRow[];
    return rows[0] ? rowToShareRecord(rows[0]) : null;
  }

  async findById(shareId: string): Promise<StoredShareLinkRecord | null> {
    const res = await fetch(
      `${this.cfg.url}/rest/v1/briefready_share_links?id=eq.${encodeURIComponent(
        shareId
      )}&limit=1`,
      {
        method: "GET",
        headers: adminHeaders(this.cfg.key),
        cache: "no-store",
      }
    );
    if (!res.ok) {
      throw new Error(`Share fetch failed (HTTP ${res.status}).`);
    }
    const rows = (await res.json()) as SupabaseShareRow[];
    return rows[0] ? rowToShareRecord(rows[0]) : null;
  }

  async updateShareLink(
    shareId: string,
    patch: Partial<
      Pick<
        StoredShareLinkRecord,
        | "versionId"
        | "scopeDigest"
        | "status"
        | "expiresAt"
        | "revokedAt"
        | "approvedAt"
        | "approvedBy"
        | "approvedVersionId"
        | "approvedScopeDigest"
        | "snapshot"
        | "updatedAt"
      >
    >
  ): Promise<StoredShareLinkRecord> {
    const dbPatch: Record<string, unknown> = {};
    if (patch.versionId !== undefined) dbPatch.version_id = patch.versionId;
    if (patch.scopeDigest !== undefined) dbPatch.scope_digest = patch.scopeDigest;
    if (patch.status !== undefined) dbPatch.status = patch.status;
    if (patch.expiresAt !== undefined) dbPatch.expires_at = patch.expiresAt;
    if (patch.revokedAt !== undefined) dbPatch.revoked_at = patch.revokedAt;
    if (patch.approvedAt !== undefined) dbPatch.approved_at = patch.approvedAt;
    if (patch.approvedBy !== undefined) dbPatch.approved_by = patch.approvedBy;
    if (patch.approvedVersionId !== undefined)
      dbPatch.approved_version_id = patch.approvedVersionId;
    if (patch.approvedScopeDigest !== undefined)
      dbPatch.approved_scope_digest = patch.approvedScopeDigest;
    if (patch.snapshot !== undefined) dbPatch.snapshot = patch.snapshot;
    if (patch.updatedAt !== undefined) dbPatch.updated_at = patch.updatedAt;

    const res = await fetch(
      `${this.cfg.url}/rest/v1/briefready_share_links?id=eq.${encodeURIComponent(
        shareId
      )}`,
      {
        method: "PATCH",
        headers: {
          ...adminHeaders(this.cfg.key),
          Prefer: "return=representation",
        },
        body: JSON.stringify(dbPatch),
      }
    );
    if (!res.ok) {
      throw new Error(`Share link update failed (HTTP ${res.status}).`);
    }
    const rows = (await res.json()) as SupabaseShareRow[];
    if (!rows[0]) throw new Error("Share link record not found after update.");
    return rowToShareRecord(rows[0]);
  }

  async createSubmission(
    submission: ClientSubmissionRecord
  ): Promise<ClientSubmissionRecord> {
    const res = await fetch(
      `${this.cfg.url}/rest/v1/briefready_client_submissions`,
      {
        method: "POST",
        headers: {
          ...adminHeaders(this.cfg.key),
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          id: submission.id,
          share_id: submission.shareId,
          version_id: submission.versionId,
          scope_digest: submission.scopeDigest,
          kind: submission.kind,
          client_name: submission.clientName,
          client_email: submission.clientEmail,
          comment: submission.comment,
          clarification_answers: submission.clarificationAnswers,
          suggested_changes: submission.suggestedChanges,
          created_at: submission.createdAt,
        }),
      }
    );
    if (!res.ok) {
      throw new Error(`Submission save failed (HTTP ${res.status}).`);
    }
    const rows = (await res.json()) as SupabaseSubmissionRow[];
    return rows[0] ? rowToSubmission(rows[0]) : submission;
  }

  async listSubmissions(shareId: string): Promise<ClientSubmissionRecord[]> {
    const res = await fetch(
      `${this.cfg.url}/rest/v1/briefready_client_submissions?share_id=eq.${encodeURIComponent(
        shareId
      )}&order=created_at.desc`,
      {
        method: "GET",
        headers: adminHeaders(this.cfg.key),
        cache: "no-store",
      }
    );
    if (!res.ok) {
      throw new Error(`Submissions query failed (HTTP ${res.status}).`);
    }
    const rows = (await res.json()) as SupabaseSubmissionRow[];
    return rows.map(rowToSubmission);
  }

  async updateSubmission(
    submissionId: string,
    patch: Pick<ClientSubmissionRecord, "suggestedChanges">
  ): Promise<ClientSubmissionRecord> {
    const res = await fetch(
      `${this.cfg.url}/rest/v1/briefready_client_submissions?id=eq.${encodeURIComponent(
        submissionId
      )}`,
      {
        method: "PATCH",
        headers: {
          ...adminHeaders(this.cfg.key),
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          suggested_changes: patch.suggestedChanges,
        }),
      }
    );
    if (!res.ok) {
      throw new Error(`Submission decision update failed (HTTP ${res.status}).`);
    }
    const rows = (await res.json()) as SupabaseSubmissionRow[];
    if (!rows[0]) throw new Error("Submission not found.");
    return rowToSubmission(rows[0]);
  }
}

export function getProductionShareRepository(
  env: Record<string, string | undefined> = process.env
): ShareRepository | null {
  const cfg = getSupabaseAdminConfig(env);
  if (!cfg) return null;
  return new SupabaseShareRepository(cfg);
}
