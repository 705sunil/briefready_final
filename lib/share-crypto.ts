import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { ProjectBrief } from "@/types/brief";
import type { EstimationDraft, ProposalDocument } from "@/types/workspace";

/**
 * Cryptographic utilities for secure sharing & approval integrity.
 * Server-only: plaintext tokens are never persisted or logged.
 */

export function generateUnguessableToken(byteLength = 32): string {
  return randomBytes(byteLength).toString("base64url");
}

export function hashTokenSha256(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function isValidRawTokenFormat(rawToken: string | null | undefined): boolean {
  if (!rawToken) return false;
  const trimmed = rawToken.trim();
  return /^[A-Za-z0-9_-]{24,128}$/.test(trimmed);
}

export function verifyTokenDigest(
  rawToken: string,
  expectedDigestHex: string
): boolean {
  if (!isValidRawTokenFormat(rawToken) || !/^[a-f0-9]{64}$/i.test(expectedDigestHex)) {
    return false;
  }
  const actualBuf = Buffer.from(hashTokenSha256(rawToken.trim()), "hex");
  const expectedBuf = Buffer.from(expectedDigestHex, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}

export function computeScopeDigest(
  brief: ProjectBrief,
  proposal: ProposalDocument | null,
  estimation?: EstimationDraft | null
): string {
  const canonical = {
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
  };

  return createHash("sha256")
    .update(JSON.stringify(canonical), "utf8")
    .digest("hex");
}
