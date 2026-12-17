/**
 * Application mode — the one decision that separates the two systems.
 *
 *   external  Apply Now goes straight to the company's URL. JAVLIN records nothing:
 *             no application, no resume choice, no click counter.
 *   javlin    Apply Now opens JAVLIN's own workflow (/apply/<id>); only a completed
 *             submission there is an application.
 *
 * Pure module (no React, no Supabase) so the routing rule is unit-testable.
 */
export type ApplicationMode = "external" | "javlin";

export const isApplicationMode = (v: unknown): v is ApplicationMode => v === "external" || v === "javlin";

/** Anything that is not exactly "javlin" is external: an unknown or missing value must never open the internal flow. */
export const modeOf = (v: unknown): ApplicationMode => (v === "javlin" ? "javlin" : "external");

/**
 * The company URL an admin may save: a real https:// URL, no credentials, no
 * whitespace, no javascript:/data:/http:. (Stricter than the student resume link
 * helper on purpose: an admin-set redirect target is sent to every student.)
 */
export function validateCompanyUrl(raw: string | null | undefined): { ok: true; url: string } | { ok: false; message: string } {
  const value = (raw ?? "").trim();
  if (!value) return { ok: false, message: "Enter the company's application URL." };
  if (value.length > 2000) return { ok: false, message: "That URL is too long." };
  if (/\s/.test(value)) return { ok: false, message: "The URL cannot contain spaces." };
  if (!/^https:\/\//i.test(value)) return { ok: false, message: "The URL must start with https://" };
  try {
    const u = new URL(value);
    if (u.protocol !== "https:") return { ok: false, message: "The URL must start with https://" };
    if (u.username || u.password) return { ok: false, message: "Remove the username/password from the URL." };
    if (!u.hostname.includes(".") || u.hostname.startsWith(".") || u.hostname.endsWith(".")) {
      return { ok: false, message: "That does not look like a valid website address." };
    }
    return { ok: true, url: u.href };
  } catch {
    return { ok: false, message: "That is not a valid URL." };
  }
}

type ApplyTarget = {
  id: string;
  category: string;
  applicationMode?: unknown;
  applicationUrl?: string | null;
};

export type ApplyAction =
  /** Open `url` directly. Nothing about JAVLIN is shown or stored. */
  | { kind: "external"; url: string }
  /** Navigate to the in-app application flow. */
  | { kind: "javlin"; href: string }
  /** Nothing safe to apply to (e.g. external mode but no valid URL): link to the details page only. */
  | { kind: "none" };

/**
 * Decides what "Apply Now" does for a listing. Only internships have modes;
 * every other category keeps its pre-existing behaviour (a plain link).
 */
export function resolveApplyAction(item: ApplyTarget, sanitize: (u: string | null | undefined) => string | undefined): ApplyAction {
  if (item.category === "internship" && modeOf(item.applicationMode) === "javlin") {
    return { kind: "javlin", href: `/apply/${item.id}` };
  }
  const safe = sanitize(item.applicationUrl);
  return safe ? { kind: "external", url: safe } : { kind: "none" };
}
