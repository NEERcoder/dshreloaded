import { supabase, isSupabaseConfigured } from "./supabase";
import { normalizePhone } from "./phone";

export type AuthMethod = "email" | "phone";

export type CountryCode = {
  code: string;
  country: string;
  short: string;
};

export const COUNTRY_CODES: CountryCode[] = [
  { code: "+91", country: "India", short: "IN" },
  { code: "+1", country: "US / Canada", short: "US" },
  { code: "+44", country: "United Kingdom", short: "UK" },
  { code: "+971", country: "United Arab Emirates", short: "AE" },
  { code: "+61", country: "Australia", short: "AU" },
  { code: "+65", country: "Singapore", short: "SG" },
];

export function isAuthConfigured(): boolean {
  return isSupabaseConfigured && Boolean(supabase);
}

export function authUnavailableMessage(): string {
  return "Student accounts are not configured on this deployment yet.";
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

export type PhoneBuildResult =
  | { ok: true; value: string }
  | { ok: false; error: string };

/**
 * Combines the selected country dial code with the national number and
 * validates the result against the same rule the database uses for phone
 * values (10–15 digits, optional leading +).
 */
export function buildE164Phone(dialCode: string, national: string): PhoneBuildResult {
  const raw = (national ?? "").trim();

  if (!raw) {
    return { ok: false, error: "Enter your phone number." };
  }

  if (!/^\+?[0-9\s().-]+$/.test(raw)) {
    return {
      ok: false,
      error: "Phone number can only contain digits and +, spaces, dashes, dots or parentheses.",
    };
  }

  if (raw.startsWith("+")) {
    return normalizePhone(raw);
  }

  const digits = raw.replace(/\D/g, "");
  if (digits.length < 6 || digits.length > 12) {
    return { ok: false, error: "Enter a valid phone number." };
  }

  const dial = dialCode.replace(/\D/g, "");
  return normalizePhone(`+${dial}${digits}`);
}

export { friendlyAuthError, type AuthErrorContext } from "./authErrors";

export function getAuthClientError(): string | null {
  if (isAuthConfigured()) return null;
  return authUnavailableMessage();
}

export async function signUpWithEmail(email: string, password: string) {
  if (!supabase) {
    return { data: null, error: new Error(authUnavailableMessage()) };
  }
  return supabase.auth.signUp({ email, password });
}

export async function signUpWithPhone(phone: string, password: string) {
  if (!supabase) {
    return { data: null, error: new Error(authUnavailableMessage()) };
  }
  return supabase.auth.signUp({ phone, password });
}

export async function signInWithEmail(email: string, password: string) {
  if (!supabase) {
    return { data: null, error: new Error(authUnavailableMessage()) };
  }
  return supabase.auth.signInWithPassword({ email, password });
}

export async function signInWithPhone(phone: string, password: string) {
  if (!supabase) {
    return { data: null, error: new Error(authUnavailableMessage()) };
  }
  return supabase.auth.signInWithPassword({ phone, password });
}

export async function resendEmailConfirmation(email: string) {
  if (!supabase) {
    return { error: new Error(authUnavailableMessage()) };
  }
  return supabase.auth.resend({ type: "signup", email });
}

export async function resendPhoneOtp(phone: string) {
  if (!supabase) {
    return { error: new Error(authUnavailableMessage()) };
  }
  return supabase.auth.resend({ type: "sms", phone });
}

export async function verifyPhoneOtp(phone: string, token: string) {
  if (!supabase) {
    return { data: null, error: new Error(authUnavailableMessage()) };
  }
  return supabase.auth.verifyOtp({ phone, token, type: "sms" });
}

/**
 * Starts an SMS-based password recovery. `shouldCreateUser: false` keeps this
 * from silently opening a new account for an unknown number.
 */
export async function sendPhoneRecoveryOtp(phone: string) {
  if (!supabase) {
    return { error: new Error(authUnavailableMessage()) };
  }
  return supabase.auth.signInWithOtp({
    phone,
    options: { shouldCreateUser: false },
  });
}

export async function updateAuthPassword(password: string) {
  if (!supabase) {
    return { error: new Error(authUnavailableMessage()) };
  }
  return supabase.auth.updateUser({ password });
}