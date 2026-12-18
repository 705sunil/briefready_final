import { connection, NextResponse } from "next/server";
import { getDemoAccessConfig } from "@/app/api/auth/demo-access/route";
import { getAiRuntimeConfig } from "@/lib/ai/provider";
import { isSupabaseConfigured } from "@/lib/storage/supabase-server";
import { getShareStorageStatus } from "@/lib/storage/supabase-share-repo";
import { isSupabaseAuthConfigured } from "@/lib/supabase/config";

export async function GET() {
  await connection();
  const ai = getAiRuntimeConfig();
  const authConfigured = isSupabaseAuthConfigured();
  const dbConfigured = isSupabaseConfigured();
  const shareStatus = getShareStorageStatus();
  const demoStatus = getDemoAccessConfig();

  return NextResponse.json({
    aiConfigured: Boolean(ai.provider && ai.apiKey),
    aiProvider: ai.provider,
    aiModel: ai.provider ? ai.model : null,
    authConfigured,
    databaseConfigured: dbConfigured,
    databaseProvider: dbConfigured ? "supabase" : null,
    shareStorageConfigured: shareStatus.configured,
    shareStorageBlocker: shareStatus.blocker,
    demoAccessConfigured: demoStatus.available,
  });
}
