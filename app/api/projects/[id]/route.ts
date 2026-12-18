import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  deleteProjectInSupabase,
  SupabaseStorageError,
} from "@/lib/storage/supabase-server";
import {
  getServerAuthenticatedUser,
  isDemoAccountUser,
} from "@/lib/supabase/server";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`projects-delete:${ip}`, 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  const auth = await getServerAuthenticatedUser();
  if (!auth.configured) {
    return NextResponse.json(
      {
        code: "AUTH_UNAVAILABLE",
        error: "Supabase Authentication is not configured.",
      },
      { status: 503 }
    );
  }
  if (!auth.user || !auth.supabase) {
    return NextResponse.json(
      {
        code: "AUTH_REQUIRED",
        error: "Authentication required to delete projects.",
      },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  if (!id || id.length > 120) {
    return NextResponse.json({ error: "Invalid project id." }, { status: 400 });
  }

  if (isDemoAccountUser(auth.user)) {
    return NextResponse.json(
      {
        code: "DEMO_RESTRICTED",
        error:
          "Demo accounts are read-only for destructive deletions. Use Reset Demo Sample Projects in Settings if needed.",
      },
      { status: 403 }
    );
  }

  try {
    await deleteProjectInSupabase(auth.supabase, id, auth.user.id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    if (error instanceof SupabaseStorageError) {
      return NextResponse.json(
        { code: error.code, error: error.message },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { error: "Failed to delete project from Supabase." },
      { status: 502 }
    );
  }
}
