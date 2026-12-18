import type { SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseAuthConfigured } from "@/lib/supabase/config";
import type { SavedProject } from "@/types/workspace";

/**
 * Authenticated Supabase project persistence (enforces Postgres RLS via user JWT).
 * Never uses service-role credentials or allows unauthenticated access.
 */

export class SupabaseStorageError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 502) {
    super(message);
    this.name = "SupabaseStorageError";
    this.code = code;
    this.status = status;
  }
}

export function isSupabaseConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return isSupabaseAuthConfigured(env);
}

function mapSupabasePostgrestError(err: {
  code?: string;
  message?: string;
}): SupabaseStorageError {
  const code = err.code ?? "";
  if (code === "PGRST205" || code === "42P01") {
    return new SupabaseStorageError(
      "SCHEMA_NOT_READY",
      "Supabase tables are not initialized yet. Run supabase/schema.sql in the Supabase SQL Editor.",
      503
    );
  }
  if (code === "42501") {
    return new SupabaseStorageError(
      "RLS_FORBIDDEN",
      "Row Level Security denied access to this project.",
      403
    );
  }
  return new SupabaseStorageError(
    "DB_ERROR",
    err.message || "Supabase database operation failed.",
    502
  );
}

export async function listProjectsFromSupabase(
  supabase: SupabaseClient,
  userId: string
): Promise<SavedProject[]> {
  if (!userId) {
    throw new SupabaseStorageError("AUTH_REQUIRED", "Authentication required.", 401);
  }

  const { data, error } = await supabase
    .from("briefready_projects")
    .select("payload")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });

  if (error) {
    throw mapSupabasePostgrestError(error);
  }

  return (data ?? [])
    .map((row) => (row as { payload?: SavedProject }).payload)
    .filter((p): p is SavedProject => Boolean(p));
}

export async function upsertProjectInSupabase(
  supabase: SupabaseClient,
  project: SavedProject,
  userId: string
): Promise<SavedProject> {
  if (!userId) {
    throw new SupabaseStorageError("AUTH_REQUIRED", "Authentication required.", 401);
  }

  const { data, error } = await supabase
    .from("briefready_projects")
    .upsert(
      {
        id: project.id,
        user_id: userId,
        name: project.name,
        status: project.status,
        created_at: project.createdAt,
        updated_at: project.updatedAt,
        payload: project,
      },
      { onConflict: "id" }
    )
    .select("payload")
    .single();

  if (error) {
    throw mapSupabasePostgrestError(error);
  }

  return ((data as { payload?: SavedProject } | null)?.payload ?? project);
}

export async function deleteProjectInSupabase(
  supabase: SupabaseClient,
  id: string,
  userId: string
): Promise<void> {
  if (!userId) {
    throw new SupabaseStorageError("AUTH_REQUIRED", "Authentication required.", 401);
  }

  const { error } = await supabase
    .from("briefready_projects")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    throw mapSupabasePostgrestError(error);
  }
}
