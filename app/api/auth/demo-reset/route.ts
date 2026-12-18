import { NextRequest, NextResponse } from "next/server";
import { buildDemoSeedProjects } from "@/lib/demo-seed-projects";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  SupabaseStorageError,
  upsertProjectInSupabase,
} from "@/lib/storage/supabase-server";
import {
  getServerAuthenticatedUser,
  isDemoAccountUser,
} from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`demo-reset:${ip}`, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  const auth = await getServerAuthenticatedUser();
  if (!auth.configured) {
    return NextResponse.json(
      { code: "AUTH_UNAVAILABLE", error: "Authentication is not configured." },
      { status: 503 }
    );
  }
  if (!auth.user || !auth.supabase) {
    return NextResponse.json(
      { code: "AUTH_REQUIRED", error: "Authentication required." },
      { status: 401 }
    );
  }
  if (!isDemoAccountUser(auth.user)) {
    return NextResponse.json(
      {
        code: "FORBIDDEN",
        error: "Demo workspace reset is available only to the demo judge account.",
      },
      { status: 403 }
    );
  }

  try {
    const seeds = buildDemoSeedProjects();
    for (const seed of seeds) {
      await upsertProjectInSupabase(auth.supabase, seed, auth.user.id);
    }
    return NextResponse.json({ projects: seeds });
  } catch (error) {
    if (error instanceof SupabaseStorageError) {
      return NextResponse.json(
        { code: error.code, error: error.message },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { error: "Failed to reset demo projects." },
      { status: 502 }
    );
  }
}
