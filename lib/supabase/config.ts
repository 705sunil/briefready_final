export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
}

export function isValidSupabaseApiUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    // Guard against pasting the Supabase Dashboard UI URL instead of the API URL
    if (
      parsed.hostname === "supabase.com" &&
      parsed.pathname.startsWith("/dashboard")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function isValidServiceRoleKey(key: string): boolean {
  const trimmed = key.trim();
  if (!trimmed) return false;
  // Publishable / anon keys must never be accepted as privileged service-role keys
  if (trimmed.startsWith("sb_publishable_")) return false;
  return true;
}

export function getSupabasePublicConfig(
  env: Record<string, string | undefined> = process.env
): SupabasePublicConfig | null {
  const url = (
    env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    env.SUPABASE_URL?.trim() ||
    ""
  ).replace(/\/$/, "");
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";

  if (!isValidSupabaseApiUrl(url) || !anonKey) {
    return null;
  }
  return { url, anonKey };
}

export function isSupabaseAuthConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return getSupabasePublicConfig(env) !== null;
}
