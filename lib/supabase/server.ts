import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const cfg = getSupabasePublicConfig();
  if (!cfg) return null;

  const cookieStore = await cookies();

  return createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Safe no-op inside read-only Server Component render passes
        }
      },
    },
  });
}

export interface ServerAuthResult {
  configured: boolean;
  user: User | null;
  supabase: SupabaseClient | null;
}

export async function getServerAuthenticatedUser(): Promise<ServerAuthResult> {
  const cfg = getSupabasePublicConfig();
  if (!cfg) {
    return { configured: false, user: null, supabase: null };
  }

  try {
    // Skip any remote Auth network round-trip when no Supabase session cookie exists
    const cookieStore = await cookies();
    const hasSessionCookie = cookieStore
      .getAll()
      .some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
    if (!hasSessionCookie) {
      return { configured: true, user: null, supabase: null };
    }

    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return { configured: false, user: null, supabase: null };
    }

    const timeoutPromise = new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), 2500);
    });
    const userResult = await Promise.race([
      supabase.auth.getUser(),
      timeoutPromise,
    ]);

    if (!userResult || userResult.error || !userResult.data?.user) {
      return { configured: true, user: null, supabase };
    }
    return { configured: true, user: userResult.data.user, supabase };
  } catch {
    return { configured: true, user: null, supabase: null };
  }
}

export function isDemoAccountUser(
  user: Pick<User, "email" | "user_metadata"> | null | undefined,
  env: Record<string, string | undefined> = process.env
): boolean {
  if (!user) return false;
  if (user.user_metadata?.is_demo === true) return true;
  const demoEmail = env.DEMO_JUDGE_EMAIL?.trim().toLowerCase();
  return Boolean(demoEmail && user.email?.toLowerCase() === demoEmail);
}
