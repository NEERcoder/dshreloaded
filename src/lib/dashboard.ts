import type { MyCompetitionRegistrationSummary, ProfileRecord } from "./dataAccess";
import { deadlineInstant } from "./deadline.ts";

/** True when the profile has a usable public headline line. */
export function hasHeadline(profile: Pick<ProfileRecord, "headline"> | null): boolean {
  return Boolean(profile && String(profile.headline ?? "").trim());
}

/**
 * Pure rules behind the student dashboard: monograms, entry status pills, the
 * nearest deadline, the next-up checklist and the profile strength ring. Kept
 * free of React so they can be unit tested in scripts/ux-logic.test.ts.
 */

export type MonogramTone = "a" | "b" | "c";

const STOP_WORDS = new Set(["of", "the", "and", "for", "at", "in", "to", "a", "an"]);

/** Two or three letters a student recognises: "DJ Hack Comp" → "DHC", "IIM" → "II". */
export function monogramFor(label: string): string {
  const words = String(label ?? "")
    .replace(/[^A-Za-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 0 && !STOP_WORDS.has(word.toLowerCase()));
  if (words.length === 0) return "JV";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words
    .slice(0, 3)
    .map((word) => word[0].toUpperCase())
    .join("");
}

/** Stable colour slot for a monogram so the same listing keeps the same tint. */
export function monogramTone(seed: string): MonogramTone {
  let sum = 0;
  for (let i = 0; i < seed.length; i += 1) sum = (sum + seed.charCodeAt(i)) % 3;
  return (["a", "b", "c"] as const)[sum];
}

export type PillTone = "live" | "review" | "soon" | "won" | "neutral" | "bad";

type CountdownTone = "none" | "open" | "soon" | "urgent" | "closed";

/** Status pill for a registration from the shared deadline countdown. */
export function registrationStatus(tone: CountdownTone): { label: string; pill: PillTone } {
  if (tone === "open") return { label: "Open", pill: "live" };
  if (tone === "soon" || tone === "urgent") return { label: "Closing soon", pill: "soon" };
  if (tone === "closed") return { label: "Closed", pill: "neutral" };
  return { label: "Registered", pill: "review" };
}

/** Pill tone for an internship application status. */
export function applicationPill(status: string): { label: string; pill: PillTone } {
  switch (status) {
    case "under_review":
      return { label: "Under review", pill: "review" };
    case "shortlisted":
      return { label: "Shortlisted", pill: "won" };
    case "selected":
      return { label: "Selected", pill: "live" };
    case "rejected":
      return { label: "Not selected", pill: "bad" };
    case "withdrawn":
      return { label: "Withdrawn", pill: "neutral" };
    default:
      return { label: "Submitted", pill: "neutral" };
  }
}

export type DeadlinePick = {
  id: string;
  title: string;
  organization: string;
  instant: number;
};

/** The soonest still-open deadline among the student's competition entries. */
export function pickNextDeadline(
  registrations: readonly MyCompetitionRegistrationSummary[],
  now: number
): DeadlinePick | null {
  let best: DeadlinePick | null = null;
  for (const reg of registrations) {
    const instant = deadlineInstant(reg.deadlineAt, reg.deadline);
    if (instant === null || instant <= now) continue;
    if (!best || instant < best.instant) {
      best = {
        id: reg.competitionId,
        title: reg.title || "Competition",
        organization: reg.organization,
        instant,
      };
    }
  }
  return best;
}

/** Entries whose deadline has passed: the student is waiting on a result. */
export function awaitingResult(
  registrations: readonly MyCompetitionRegistrationSummary[],
  now: number
): MyCompetitionRegistrationSummary[] {
  return registrations.filter((reg) => {
    const instant = deadlineInstant(reg.deadlineAt, reg.deadline);
    return instant !== null && instant <= now;
  });
}

export type DashboardStep = {
  key: "fields" | "headline" | "photo" | "entry" | "record";
  label: string;
  done: boolean;
  hint: string;
  action: "edit" | "records" | "competitions";
};

export type DashboardStepInput = {
  profile: ProfileRecord | null;
  missingFields: string[];
  hasPhoto: boolean;
  entryCount: number;
  recordsCount: number | null;
};

/** The five moves that make a student's dashboard feel finished. */
export function buildDashboardSteps(input: DashboardStepInput): DashboardStep[] {
  const { profile, missingFields, hasPhoto, entryCount, recordsCount } = input;
  return [
    {
      key: "fields",
      label: "Profile basics",
      done: Boolean(profile) && missingFields.length === 0,
      hint:
        missingFields.length > 0
          ? `Add ${missingFields.slice(0, 2).join(", ")}`
          : "Name, education, mobile number, gender and headline",
      action: "edit",
    },
    {
      key: "headline",
      label: "Add a headline",
      done: hasHeadline(profile),
      hint: "The one line other students read on CIRCLE",
      action: "edit",
    },
    {
      key: "photo",
      label: "Add a profile photo",
      done: hasPhoto,
      hint: "Initials show on CIRCLE cards until you add one",
      action: "edit",
    },
    {
      key: "entry",
      label: "Enter a competition",
      done: entryCount > 0,
      hint: "Register on FIELD and it appears here",
      action: "competitions",
    },
    {
      key: "record",
      label: "Add an achievement",
      done: (recordsCount ?? 0) > 0,
      hint: "One record on your profile earns this step",
      action: "records",
    },
  ];
}

export function summarizeSteps(steps: readonly DashboardStep[]): {
  done: number;
  total: number;
  percent: number;
} {
  const total = steps.length;
  const done = steps.filter((step) => step.done).length;
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}
