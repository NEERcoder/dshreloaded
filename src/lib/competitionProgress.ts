import type { MyCompetitionRegistration } from "./dataAccess";

export const progressLabel = {
  registered: "Registered",
  incomplete: "Registration incomplete",
  submitted: "Submitted",
  withdrawn: "Withdrawn",
} as const;
export type Progress = keyof typeof progressLabel;
export function progressOf(entry: MyCompetitionRegistration): Progress {
  return entry.status === "registered" && entry.submitted ? "submitted" : entry.status;
}

export function rosterHint(count: number, min: number, max?: number | null) {
  const left = min - count;
  if (left > 0) return `Need ${left} more member${left === 1 ? "" : "s"} to register automatically.`;
  if (max && count > max) return `Remove ${count - max} to meet the team limit.`;
  if (max === count) return "Team full";
  if (max) return `${max-count} open spot${max-count === 1 ? "" : "s"}`;
  return "Minimum reached";
}
