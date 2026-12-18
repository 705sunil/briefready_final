import { createClient } from "@supabase/supabase-js";
import { connection, NextResponse } from "next/server";
import {
  isStrongDemoPassword,
  validateAuthEmail,
} from "@/lib/auth-validation";
import {
  getSupabasePublicConfig,
  isValidServiceRoleKey,
} from "@/lib/supabase/config";

export interface DemoAccessStatus {
  available: boolean;
  verified: boolean;
  email: string | null;
  password: string | null;
  reason: string | null;
}

export function getDemoAccessConfig(
  env: Record<string, string | undefined> = process.env
): DemoAccessStatus {
  const supabaseCfg = getSupabasePublicConfig(env);
  if (!supabaseCfg) {
    return {
      available: false,
      verified: false,
      email: null,
      password: null,
      reason: "Supabase URL or publishable key is not configured.",
    };
  }

  const enabled = (env.DEMO_JUDGE_ENABLED ?? "").trim().toLowerCase() === "true";
  const email = (env.DEMO_JUDGE_EMAIL ?? "").trim();
  const password = (env.DEMO_JUDGE_PASSWORD ?? "").trim();

  if (!enabled || !email || !password) {
    return {
      available: false,
      verified: false,
      email: null,
      password: null,
      reason:
        "Create a dedicated non-admin demo user in Supabase Auth and set DEMO_JUDGE_EMAIL, DEMO_JUDGE_PASSWORD, and DEMO_JUDGE_ENABLED=true in .env.local.",
    };
  }

  const emailCheck = validateAuthEmail(email);
  if (!emailCheck.valid) {
    return {
      available: false,
      verified: false,
      email: null,
      password: null,
      reason: `DEMO_JUDGE_EMAIL is invalid: ${emailCheck.error}`,
    };
  }

  const strength = isStrongDemoPassword(password);
  if (!strength.strong) {
    return {
      available: false,
      verified: false,
      email: null,
      password: null,
      reason: strength.reason || "DEMO_JUDGE_PASSWORD does not meet strength requirements.",
    };
  }

  return {
    available: true,
    verified: false,
    email: emailCheck.normalized,
    password,
    reason: null,
  };
}

/**
 * Verifies live against Supabase Auth that the configured demo account
 * actually exists, is confirmed, and matches DEMO_JUDGE_PASSWORD.
 * Never exposes or logs passwords on failure and never auto-creates users.
 */
export async function verifyLiveDemoAccess(
  env: Record<string, string | undefined> = process.env
): Promise<DemoAccessStatus> {
  const configStatus = getDemoAccessConfig(env);
  if (!configStatus.available || !configStatus.email || !configStatus.password) {
    return configStatus;
  }

  const supabaseCfg = getSupabasePublicConfig(env);
  if (!supabaseCfg) {
    return {
      ...configStatus,
      available: false,
      verified: false,
      email: null,
      password: null,
    };
  }

  const serviceRoleKey = (env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (isValidServiceRoleKey(serviceRoleKey)) {
    try {
      const adminClient = createClient(supabaseCfg.url, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: listData } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 200,
      });
      const matched = listData?.users?.find(
        (u) => u.email?.toLowerCase() === configStatus.email!.toLowerCase()
      );
      if (!matched) {
        return {
          available: false,
          verified: false,
          email: null,
          password: null,
          reason:
            "The configured DEMO_JUDGE_EMAIL user does not exist in Supabase Auth yet. Environment variables alone do not create a Supabase user — create this dedicated non-admin user in Supabase Dashboard → Authentication → Users (enable Auto Confirm User).",
        };
      }
      if (!matched.email_confirmed_at) {
        return {
          available: false,
          verified: false,
          email: null,
          password: null,
          reason:
            "The demo user exists in Supabase Auth, but its email is not confirmed. Confirm the user in Supabase Dashboard → Authentication → Users.",
        };
      }
    } catch {
      // Fall through to password verification via anon auth
    }
  }

  try {
    const anonClient = createClient(supabaseCfg.url, supabaseCfg.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await anonClient.auth.signInWithPassword({
      email: configStatus.email,
      password: configStatus.password,
    });

    if (error || !data.user) {
      const code = (error as { code?: string } | null)?.code;
      return {
        available: false,
        verified: false,
        email: null,
        password: null,
        reason:
          code === "email_not_confirmed"
            ? "The demo user exists in Supabase Auth, but its email is not confirmed."
            : "DEMO_JUDGE_EMAIL and DEMO_JUDGE_PASSWORD could not sign in to Supabase Auth. Confirm the user exists in Supabase Dashboard → Authentication → Users and that DEMO_JUDGE_PASSWORD matches its actual password.",
      };
    }

    return {
      available: true,
      verified: true,
      email: configStatus.email,
      password: configStatus.password,
      reason: null,
    };
  } catch {
    return {
      available: false,
      verified: false,
      email: null,
      password: null,
      reason:
        "Unable to verify demo credentials against Supabase Auth right now.",
    };
  }
}

export async function GET() {
  await connection();
  const status = await verifyLiveDemoAccess();
  return NextResponse.json(status);
}
