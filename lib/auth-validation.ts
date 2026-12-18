export interface AuthEmailValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

export interface AuthPasswordValidationResult {
  valid: boolean;
  error?: string;
}

export interface DemoPasswordStrengthResult {
  strong: boolean;
  reason?: string;
}

export interface FormattedSupabaseAuthError {
  source: "supabase";
  code: string | null;
  message: string;
  hint?: string;
}

const COMMON_WEAK_PASSWORDS = new Set([
  "123456",
  "1234567",
  "12345678",
  "123456789",
  "1234567890",
  "password",
  "password123",
  "qwerty",
  "qwerty123",
  "abc123",
  "admin123",
  "demo123",
  "letmein",
  "welcome",
  "briefready",
]);

/**
 * Validates standard RFC-style email addresses (including Gmail with dots/+tags)
 * without rejecting valid test/personal mailboxes at the UI validation layer.
 */
export function validateAuthEmail(rawEmail: string): AuthEmailValidationResult {
  const normalized = rawEmail.trim();
  if (!normalized) {
    return {
      valid: false,
      normalized,
      error: "Please enter an email address.",
    };
  }
  if (normalized.length > 254 || /\s/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "Email address must not contain spaces or exceed 254 characters.",
    };
  }

  const parts = normalized.split("@");
  if (parts.length !== 2) {
    return {
      valid: false,
      normalized,
      error: "Enter a valid email address with a single '@' symbol (e.g. name@gmail.com).",
    };
  }

  const [local, domain] = parts;
  if (
    !local ||
    local.length > 64 ||
    local.startsWith(".") ||
    local.endsWith(".") ||
    local.includes("..") ||
    !/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)
  ) {
    return {
      valid: false,
      normalized,
      error: "The part before '@' is not a valid email username.",
    };
  }

  if (
    !domain ||
    domain.length > 253 ||
    !domain.includes(".") ||
    domain.startsWith(".") ||
    domain.endsWith(".") ||
    domain.includes("..")
  ) {
    return {
      valid: false,
      normalized,
      error: "Enter a valid email domain (e.g. gmail.com or studio.io).",
    };
  }

  const labels = domain.split(".");
  const tld = labels[labels.length - 1] ?? "";
  if (tld.length < 2 || !/^[a-zA-Z]{2,63}$/.test(tld)) {
    return {
      valid: false,
      normalized,
      error: "Email domain must end with a valid top-level domain (e.g. .com).",
    };
  }

  for (const label of labels) {
    if (
      !label ||
      label.length > 63 ||
      label.startsWith("-") ||
      label.endsWith("-") ||
      !/^[a-zA-Z0-9-]+$/.test(label)
    ) {
      return {
        valid: false,
        normalized,
        error: "Email domain contains invalid characters.",
      };
    }
  }

  return { valid: true, normalized };
}

export function validateAuthPassword(
  password: string,
  mode: "signin" | "signup"
): AuthPasswordValidationResult {
  if (!password || password.trim().length === 0) {
    return {
      valid: false,
      error: "Please enter your password.",
    };
  }
  if (mode === "signup" && password.length < 8) {
    return {
      valid: false,
      error: "Use at least 8 characters for your new account password.",
    };
  }
  return { valid: true };
}

/**
 * Enforces a strong password policy for public judge demo credentials
 * (rejects weak defaults like "123456" or short alphanumeric passwords).
 */
export function isStrongDemoPassword(
  password: string
): DemoPasswordStrengthResult {
  const trimmed = password.trim();
  if (!trimmed) {
    return {
      strong: false,
      reason: "DEMO_JUDGE_PASSWORD is empty.",
    };
  }
  if (COMMON_WEAK_PASSWORDS.has(trimmed.toLowerCase())) {
    return {
      strong: false,
      reason:
        "DEMO_JUDGE_PASSWORD uses a weak/common password. Configure a strong password (12+ chars with uppercase, lowercase, number, and symbol).",
    };
  }
  if (trimmed.length < 10) {
    return {
      strong: false,
      reason:
        "DEMO_JUDGE_PASSWORD must be at least 10 characters long (12+ recommended) with mixed case, numbers, and symbols.",
    };
  }

  let classes = 0;
  if (/[a-z]/.test(trimmed)) classes++;
  if (/[A-Z]/.test(trimmed)) classes++;
  if (/[0-9]/.test(trimmed)) classes++;
  if (/[^a-zA-Z0-9\s]/.test(trimmed)) classes++;

  if (classes < 3) {
    return {
      strong: false,
      reason:
        "DEMO_JUDGE_PASSWORD is too weak. Include at least 3 character types (uppercase, lowercase, numbers, symbols).",
    };
  }

  return { strong: true };
}

/**
 * Formats Supabase Auth server responses separately from frontend validation
 * without hiding or rewriting the actual backend failure reason.
 */
export function formatSupabaseAuthError(err: {
  message?: string;
  code?: string;
} | null | undefined): FormattedSupabaseAuthError {
  const rawMessage = err?.message?.trim() || "Authentication request failed.";
  const rawCode = err?.code?.trim() || null;

  if (
    rawCode === "email_address_invalid" ||
    /email address .* is invalid/i.test(rawMessage)
  ) {
    return {
      source: "supabase",
      code: rawCode || "email_address_invalid",
      message: rawMessage,
      hint: "Your email syntax is valid, but Supabase Auth rejects generic placeholder addresses (such as test@gmail.com) during public signup. Use a real mailbox address or create the user directly in Supabase Dashboard → Authentication → Users.",
    };
  }

  if (rawCode === "invalid_credentials" || /invalid login credentials/i.test(rawMessage)) {
    return {
      source: "supabase",
      code: rawCode || "invalid_credentials",
      message: rawMessage,
      hint: "Verify the email and password match an existing user in Supabase Auth (and check that the user is confirmed).",
    };
  }

  if (rawCode === "email_not_confirmed" || /email not confirmed/i.test(rawMessage)) {
    return {
      source: "supabase",
      code: rawCode || "email_not_confirmed",
      message: rawMessage,
      hint: "Confirm the verification email in your inbox, or enable Auto Confirm User when creating the user in Supabase Dashboard.",
    };
  }

  if (
    rawCode === "over_email_send_rate_limit" ||
    /email rate limit exceeded/i.test(rawMessage)
  ) {
    return {
      source: "supabase",
      code: rawCode || "over_email_send_rate_limit",
      message: rawMessage,
      hint: "Supabase Auth's built-in email limit was reached. Wait briefly before signing up another email, or create pre-confirmed users from Supabase Dashboard.",
    };
  }

  if (rawCode === "user_already_exists" || /already registered/i.test(rawMessage)) {
    return {
      source: "supabase",
      code: rawCode || "user_already_exists",
      message: rawMessage,
      hint: "This email is already registered in Supabase Auth. Switch to Sign In instead.",
    };
  }

  return {
    source: "supabase",
    code: rawCode,
    message: rawMessage,
  };
}
