export type AuthErrorContext = "signup" | "login" | "phone" | "reset";

function diagnostic(error: unknown) {
  if (typeof error === "string") return error.trim().toLowerCase();
  if (!error || typeof error !== "object") return "";
  const {code, message} = error as {code?:unknown; message?:unknown};
  return [code, message].filter(value => typeof value === "string").join(" ").trim().toLowerCase();
}

export function existingAccount(error: unknown): boolean {
  return /(?:user_already_exists|email_exists|phone_exists|already (?:been )?(?:registered|exists|taken|in use)|user already)/.test(diagnostic(error));
}

export function accountStatus(error: unknown): boolean {
  return existingAccount(error) ||
    /(?:invalid_credentials|invalid login credentials|invalid email or password|user[ _]not[ _]found|(?:email|phone)[ _]not[ _]confirmed|user_banned|user is banned|signups not allowed for otp)/.test(diagnostic(error));
}

// Smooth short responses from the provider. A browser delay does not
// equalize network timing or replace hosted authentication protections.
export async function publicAuthResponse<T>(request: Promise<T>): Promise<T> {
  const floor = new Promise<void>(resolve => setTimeout(resolve, 450));
  try {
    return await request;
  } finally {
    await floor;
  }
}

export function friendlyAuthError(error: unknown, context?: AuthErrorContext): string {
  const lower = diagnostic(error);
  if (!lower) return "Something went wrong. Please try again.";
  if (existingAccount(error) && !context) {
    return "Unable to create an account with these details. Try signing in or resetting your password.";
  }
  if (accountStatus(error)) {
    return "We couldn’t sign you in. Check your details or reset your password.";
  }
  if (lower.includes("phone provider") || lower.includes("phone signups are disabled") ||
      lower.includes("sms provider") || lower.includes("sms not configured")) {
    return "Text verification is unavailable. Try email instead.";
  }
  if (lower.includes("signups not allowed") || lower.includes("signup_disabled")) {
    return "Sign-up is unavailable. Please try again later.";
  }
  if (lower.includes("otp") || lower.includes("token has expired") || lower.includes("invalid token")) {
    return "That code is invalid or has expired. Request a new one.";
  }
  if (lower.includes("password") && (lower.includes("at least") || lower.includes("should be") || lower.includes("weak") || lower.includes("short"))) {
    return "That password is too weak. Use at least 8 characters.";
  }
  if (lower.includes("unable to validate email") || lower.includes("invalid email")) {
    return "Please enter a valid email address.";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  if (lower.includes("network") || lower.includes("failed to fetch")) {
    return "We couldn't reach the server. Check your connection and try again.";
  }
  if (lower.includes("same password") || lower.includes("different from the old")) {
    return "Your new password must be different from your current password.";
  }
  if (lower.includes("session") && (lower.includes("expired") || lower.includes("missing") || lower.includes("invalid"))) {
    return "This link has expired or was already used. Please request a new one.";
  }

  return "Something went wrong. Please try again.";
}
