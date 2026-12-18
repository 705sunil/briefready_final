import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  createShareLinkService,
  decideClientSuggestionByOwnerService,
  getClientPortalViewService,
  getOwnerShareDetailsService,
  ShareServiceError,
  submitClientReviewService,
  updateShareByOwnerService,
} from "@/lib/share-service";
import {
  getProductionShareRepository,
  getShareStorageStatus,
  type ShareRepository,
} from "@/lib/storage/supabase-share-repo";
import { getServerAuthenticatedUser } from "@/lib/supabase/server";
import type { ProjectBrief } from "@/types/brief";
import type { EstimationDraft, ProposalDocument } from "@/types/workspace";

const BriefSnapshotInputSchema = z
  .object({
    id: z.string().min(1),
    briefTitle: z.string().min(1),
    executiveSummary: z.string(),
    projectObjective: z.string(),
    targetAudience: z.string(),
    projectCategory: z.string(),
  })
  .passthrough();

const CreateShareBodySchema = z.object({
  projectId: z.string().min(1).max(120),
  projectName: z.string().min(1).max(200),
  versionId: z.string().min(1).max(120),
  brief: BriefSnapshotInputSchema,
  proposal: z.record(z.string(), z.unknown()).nullable().optional(),
  estimation: z.record(z.string(), z.unknown()).nullable().optional(),
  expiresInHours: z.number().min(1).max(24 * 90).optional(),
});

const OwnerPatchBodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("revoke") }),
  z.object({
    action: z.literal("extend"),
    expiresInHours: z.number().min(1).max(24 * 90),
  }),
  z.object({
    action: z.literal("republish"),
    versionId: z.string().min(1).max(120),
    projectName: z.string().min(1).max(200),
    brief: BriefSnapshotInputSchema,
    proposal: z.record(z.string(), z.unknown()).nullable().optional(),
    estimation: z.record(z.string(), z.unknown()).nullable().optional(),
  }),
]);

const SuggestionDecisionBodySchema = z.object({
  submissionId: z.string().min(1).max(140),
  decision: z.enum(["Accepted", "Rejected"]),
  freelancerNote: z.string().max(1000).optional(),
});

const ClientSubmissionBodySchema = z.object({
  action: z.enum(["clarification", "change_request", "approve"]),
  clientName: z.string().min(2).max(120),
  clientEmail: z.string().email().max(160).nullable().optional(),
  comment: z.string().max(4000).optional(),
  clarificationAnswers: z
    .array(
      z.object({
        questionId: z.string().min(1).max(120),
        question: z.string().min(1).max(600),
        answer: z.string().max(2000),
      })
    )
    .max(30)
    .optional(),
  suggestedChanges: z
    .array(
      z.object({
        targetArea: z.enum([
          "Requirements",
          "Deliverables",
          "Timeline",
          "Budget / Cost",
          "Assumptions & Exclusions",
          "General",
        ]),
        description: z.string().min(3).max(1200),
        reason: z.string().max(800).optional(),
      })
    )
    .max(20)
    .optional(),
  confirmedApproval: z.boolean().optional(),
});

function extractOwnerToken(req: NextRequest): string | null {
  const headerToken = req.headers.get("x-briefready-owner-token")?.trim();
  if (headerToken) return headerToken;
  const auth = req.headers.get("authorization")?.trim() ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim() || null;
  }
  return null;
}

function getRepoOrErrorResponse(repoOverride?: ShareRepository): {
  repo: ShareRepository | null;
  errorResponse: NextResponse | null;
} {
  if (repoOverride) return { repo: repoOverride, errorResponse: null };
  const repo = getProductionShareRepository();
  if (!repo) {
    const status = getShareStorageStatus();
    return {
      repo: null,
      errorResponse: NextResponse.json(
        {
          code: "SHARE_STORAGE_UNAVAILABLE",
          error:
            status.blocker ??
            "Secure persistent share storage is not configured.",
        },
        { status: 503 }
      ),
    };
  }
  return { repo, errorResponse: null };
}

function handleShareError(error: unknown): NextResponse {
  if (error instanceof ShareServiceError) {
    return NextResponse.json(
      { code: error.code, error: error.message },
      { status: error.status }
    );
  }
  return NextResponse.json(
    {
      code: "SHARE_SERVICE_ERROR",
      error: "Share request failed unexpectedly.",
    },
    { status: 502 }
  );
}

async function requireOwnerUserIdIfProduction(
  repoOverride?: ShareRepository
): Promise<{ userId: string | null; errorResponse: NextResponse | null }> {
  if (repoOverride) {
    return { userId: null, errorResponse: null };
  }
  const auth = await getServerAuthenticatedUser();
  if (!auth.configured) {
    return {
      userId: null,
      errorResponse: NextResponse.json(
        {
          code: "AUTH_UNAVAILABLE",
          error: "Authentication is not configured.",
        },
        { status: 503 }
      ),
    };
  }
  if (!auth.user) {
    return {
      userId: null,
      errorResponse: NextResponse.json(
        {
          code: "AUTH_REQUIRED",
          error: "Sign in to create or manage client review links.",
        },
        { status: 401 }
      ),
    };
  }
  return { userId: auth.user.id, errorResponse: null };
}

export async function handleCreateShareRequest(
  req: NextRequest,
  repoOverride?: ShareRepository
): Promise<NextResponse> {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`share-create:${ip}`, 15, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { code: "RATE_LIMIT", error: "Rate limit exceeded." },
      { status: 429 }
    );
  }

  const { repo, errorResponse } = getRepoOrErrorResponse(repoOverride);
  if (!repo) return errorResponse!;

  const ownerAuth = await requireOwnerUserIdIfProduction(repoOverride);
  if (ownerAuth.errorResponse) return ownerAuth.errorResponse;

  const body = await req.json().catch(() => null);
  const parsed = CreateShareBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { code: "INVALID_BODY", error: "Invalid share payload." },
      { status: 400 }
    );
  }

  try {
    const created = await createShareLinkService(repo, {
      projectId: parsed.data.projectId,
      ownerUserId: ownerAuth.userId,
      projectName: parsed.data.projectName,
      versionId: parsed.data.versionId,
      brief: parsed.data.brief as unknown as ProjectBrief,
      proposal: (parsed.data.proposal ?? null) as unknown as ProposalDocument | null,
      estimation: (parsed.data.estimation ?? null) as unknown as EstimationDraft | null,
      expiresInHours: parsed.data.expiresInHours,
    });

    return NextResponse.json(
      {
        metadata: created.metadata,
        shareToken: created.shareToken,
        ownerToken: created.ownerToken,
        sharePath: `/review/${created.shareToken}`,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleShareError(error);
  }
}

export async function handleGetOwnerShareRequest(
  req: NextRequest,
  shareId: string,
  repoOverride?: ShareRepository
): Promise<NextResponse> {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`share-owner-get:${ip}`, 40, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { code: "RATE_LIMIT", error: "Rate limit exceeded." },
      { status: 429 }
    );
  }

  const { repo, errorResponse } = getRepoOrErrorResponse(repoOverride);
  if (!repo) return errorResponse!;

  const ownerAuth = await requireOwnerUserIdIfProduction(repoOverride);
  if (ownerAuth.errorResponse) return ownerAuth.errorResponse;

  try {
    const details = await getOwnerShareDetailsService(
      repo,
      shareId,
      extractOwnerToken(req),
      ownerAuth.userId
    );
    return NextResponse.json(details);
  } catch (error) {
    return handleShareError(error);
  }
}

export async function handlePatchOwnerShareRequest(
  req: NextRequest,
  shareId: string,
  repoOverride?: ShareRepository
): Promise<NextResponse> {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`share-owner-patch:${ip}`, 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { code: "RATE_LIMIT", error: "Rate limit exceeded." },
      { status: 429 }
    );
  }

  const { repo, errorResponse } = getRepoOrErrorResponse(repoOverride);
  if (!repo) return errorResponse!;

  const ownerAuth = await requireOwnerUserIdIfProduction(repoOverride);
  if (ownerAuth.errorResponse) return ownerAuth.errorResponse;

  const body = await req.json().catch(() => null);
  const parsed = OwnerPatchBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { code: "INVALID_BODY", error: "Invalid share management action." },
      { status: 400 }
    );
  }

  try {
    const ownerToken = extractOwnerToken(req);
    const data = parsed.data;
    const metadata =
      data.action === "revoke"
        ? await updateShareByOwnerService(
            repo,
            shareId,
            ownerToken,
            { type: "revoke" },
            undefined,
            ownerAuth.userId
          )
        : data.action === "extend"
          ? await updateShareByOwnerService(
              repo,
              shareId,
              ownerToken,
              { type: "extend", expiresInHours: data.expiresInHours },
              undefined,
              ownerAuth.userId
            )
          : await updateShareByOwnerService(
              repo,
              shareId,
              ownerToken,
              {
                type: "republish",
                versionId: data.versionId,
                projectName: data.projectName,
                brief: data.brief as unknown as ProjectBrief,
                proposal: (data.proposal ?? null) as unknown as ProposalDocument | null,
                estimation: (data.estimation ?? null) as unknown as EstimationDraft | null,
              },
              undefined,
              ownerAuth.userId
            );

    return NextResponse.json({ metadata });
  } catch (error) {
    return handleShareError(error);
  }
}

export async function handleDecideSuggestionRequest(
  req: NextRequest,
  shareId: string,
  changeId: string,
  repoOverride?: ShareRepository
): Promise<NextResponse> {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`share-owner-decide:${ip}`, 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { code: "RATE_LIMIT", error: "Rate limit exceeded." },
      { status: 429 }
    );
  }

  const { repo, errorResponse } = getRepoOrErrorResponse(repoOverride);
  if (!repo) return errorResponse!;

  const ownerAuth = await requireOwnerUserIdIfProduction(repoOverride);
  if (ownerAuth.errorResponse) return ownerAuth.errorResponse;

  const body = await req.json().catch(() => null);
  const parsed = SuggestionDecisionBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { code: "INVALID_BODY", error: "Invalid suggestion decision payload." },
      { status: 400 }
    );
  }

  try {
    const submission = await decideClientSuggestionByOwnerService(repo, {
      shareId,
      ownerToken: extractOwnerToken(req),
      expectedOwnerUserId: ownerAuth.userId,
      submissionId: parsed.data.submissionId,
      changeId,
      decision: parsed.data.decision,
      freelancerNote: parsed.data.freelancerNote,
    });
    return NextResponse.json({ submission });
  } catch (error) {
    return handleShareError(error);
  }
}

export async function handleGetClientPortalRequest(
  token: string,
  repoOverride?: ShareRepository,
  req?: NextRequest
): Promise<NextResponse> {
  const ip = req?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`review-get:${ip}`, 40, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { code: "RATE_LIMIT", error: "Too many review requests. Please wait." },
      { status: 429 }
    );
  }

  const { repo, errorResponse } = getRepoOrErrorResponse(repoOverride);
  if (!repo) return errorResponse!;

  try {
    const portal = await getClientPortalViewService(repo, token);
    return NextResponse.json(portal);
  } catch (error) {
    return handleShareError(error);
  }
}

export async function handlePostClientPortalRequest(
  req: NextRequest,
  token: string,
  repoOverride?: ShareRepository
): Promise<NextResponse> {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`review-post:${ip}`, 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { code: "RATE_LIMIT", error: "Too many submissions. Please wait." },
      { status: 429 }
    );
  }

  const { repo, errorResponse } = getRepoOrErrorResponse(repoOverride);
  if (!repo) return errorResponse!;

  const body = await req.json().catch(() => null);
  const parsed = ClientSubmissionBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        code: "INVALID_BODY",
        error: "Provide your name and valid review feedback or approval.",
      },
      { status: 400 }
    );
  }

  try {
    const result = await submitClientReviewService(repo, token, parsed.data);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleShareError(error);
  }
}
