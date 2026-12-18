import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildDemoSeedProjects } from "@/lib/demo-seed-projects";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  listProjectsFromSupabase,
  SupabaseStorageError,
  upsertProjectInSupabase,
} from "@/lib/storage/supabase-server";
import {
  getServerAuthenticatedUser,
  isDemoAccountUser,
} from "@/lib/supabase/server";
import type { SavedProject } from "@/types/workspace";

const ProjectPayloadSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(200),
  status: z.enum([
    "Draft",
    "In Discovery",
    "Ready for Proposal",
    "Shared",
    "Under Review",
    "Changes Requested",
    "Approved",
    "Revoked",
  ]),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  originalRequestText: z.string().max(20_000),
  brief: z.record(z.string(), z.unknown()),
  versions: z.array(z.record(z.string(), z.unknown())).max(100),
  scopeDiffs: z.array(z.record(z.string(), z.unknown())).max(50),
  proposal: z.record(z.string(), z.unknown()).nullable(),
  meetingNotes: z.array(z.record(z.string(), z.unknown())).max(50),
  estimation: z.record(z.string(), z.unknown()).nullable(),
  approvedVersions: z.array(z.record(z.string(), z.unknown())).max(50).optional(),
  activeApproval: z.record(z.string(), z.unknown()).nullable().optional(),
  requiresReapproval: z.boolean().optional(),
  reapprovalReason: z.string().max(1000).nullable().optional(),
  shareRef: z.record(z.string(), z.unknown()).nullable().optional(),
  clientSubmissions: z.array(z.record(z.string(), z.unknown())).max(100).optional(),
});

function authFailResponse(configured: boolean): NextResponse {
  if (!configured) {
    return NextResponse.json(
      {
        code: "AUTH_UNAVAILABLE",
        error:
          "Supabase Authentication is not configured. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
      },
      { status: 503 }
    );
  }
  return NextResponse.json(
    {
      code: "AUTH_REQUIRED",
      error: "Authentication required to access saved projects.",
    },
    { status: 401 }
  );
}

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`projects-get:${ip}`, 60, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  const auth = await getServerAuthenticatedUser();
  if (!auth.configured || !auth.user || !auth.supabase) {
    return authFailResponse(auth.configured);
  }

  try {
    let projects = await listProjectsFromSupabase(auth.supabase, auth.user.id);

    // Seed isolated sample showcase projects strictly for the demo user when empty
    if (projects.length === 0 && isDemoAccountUser(auth.user)) {
      const seeds = buildDemoSeedProjects();
      for (const seed of seeds) {
        await upsertProjectInSupabase(auth.supabase, seed, auth.user.id);
      }
      projects = seeds;
    }

    return NextResponse.json({ projects, isDemo: isDemoAccountUser(auth.user) });
  } catch (error) {
    if (error instanceof SupabaseStorageError) {
      return NextResponse.json(
        { code: error.code, error: error.message },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { error: "Failed to load projects from Supabase." },
      { status: 502 }
    );
  }
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`projects-post:${ip}`, 60, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  const auth = await getServerAuthenticatedUser();
  if (!auth.configured || !auth.user || !auth.supabase) {
    return authFailResponse(auth.configured);
  }

  const rawText = await req.text().catch(() => "");
  if (rawText.length > 450_000) {
    return NextResponse.json(
      { code: "PAYLOAD_TOO_LARGE", error: "Project payload exceeds 450 KB limit." },
      { status: 413 }
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = ProjectPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid project payload." },
      { status: 400 }
    );
  }

  try {
    const saved = await upsertProjectInSupabase(
      auth.supabase,
      parsed.data as unknown as SavedProject,
      auth.user.id
    );
    return NextResponse.json({ project: saved });
  } catch (error) {
    if (error instanceof SupabaseStorageError) {
      return NextResponse.json(
        { code: error.code, error: error.message },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { error: "Failed to save project to Supabase." },
      { status: 502 }
    );
  }
}
