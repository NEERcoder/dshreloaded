/**
 * Pure badge rules. No Supabase import here so the evaluation can be tested
 * under plain Node and reused by both the dashboard and the admin panel.
 */

export type BadgeMetric = "competitions" | "connections" | "internships_applied" | "records";

export type BadgeCriteria = {
  criteriaMetric: BadgeMetric;
  criteriaThreshold: number;
};

export type BadgeRecord = BadgeCriteria & {
  id: string;
  name: string;
  description: string;
  imageUrl: string | null;
  active: boolean;
  sortOrder: number;
  createdAt: string;
};

export type BadgeInput = Omit<BadgeRecord, "id" | "createdAt">;

export type BadgeStats = Record<BadgeMetric, number>;

export type EvaluatedBadge = BadgeRecord & {
  current: number;
  target: number;
  percent: number;
  remaining: number;
  earned: boolean;
};

export const BADGE_METRICS: ReadonlyArray<{ id: BadgeMetric; label: string; shortLabel: string }> = [
  { id: "competitions", label: "Competitions entered", shortLabel: "competitions" },
  { id: "connections", label: "Connections", shortLabel: "connections" },
  { id: "internships_applied", label: "Internships applied to", shortLabel: "internship applications" },
  { id: "records", label: "Records added to profile", shortLabel: "records" },
];

const METRIC_IDS = new Set<string>(BADGE_METRICS.map((metric) => metric.id));

export function isBadgeMetric(value: unknown): value is BadgeMetric {
  return typeof value === "string" && METRIC_IDS.has(value);
}

export function badgeMetricLabel(metric: string): string {
  return BADGE_METRICS.find((item) => item.id === metric)?.label ?? "Activity";
}

export function badgeCriteriaText(metric: BadgeMetric, threshold: number): string {
  const count = Number.isFinite(threshold) ? Math.max(1, Math.floor(threshold)) : 1;
  const plural = count === 1 ? "" : "s";
  switch (metric) {
    case "competitions":
      return `Enter ${count} competition${plural}`;
    case "connections":
      return `Connect with ${count} student${plural}`;
    case "internships_applied":
      return `Apply to ${count} internship${plural}`;
    case "records":
      return `Add ${count} record${plural} to your profile`;
  }
}

export function validateBadgeDraft(input: {
  name: string;
  description: string;
  criteriaMetric: string;
  criteriaThreshold: number | string;
}): string | null {
  const name = input.name.trim();
  if (name.length < 2) return "Badge name must be at least 2 characters.";
  if (name.length > 80) return "Badge name must be 80 characters or fewer.";
  if (input.description.trim().length > 320) return "Description must be 320 characters or fewer.";
  if (!isBadgeMetric(input.criteriaMetric)) return "Pick a valid criteria metric.";
  const threshold = Number(input.criteriaThreshold);
  if (!Number.isInteger(threshold) || threshold < 1) return "Threshold must be a whole number of at least 1.";
  if (threshold > 100000) return "Threshold must be 100,000 or lower.";
  return null;
}

export function evaluateBadge(badge: BadgeCriteria, stats: BadgeStats): Omit<EvaluatedBadge, keyof BadgeRecord> {
  const target = Math.max(1, Math.floor(badge.criteriaThreshold));
  const raw = stats[badge.criteriaMetric];
  const current = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
  const earned = current >= target;
  const percent = Math.min(100, Math.round((Math.min(current, target) / target) * 100));
  const remaining = earned ? 0 : target - current;
  return { current, target, percent, remaining, earned };
}

/** Earned badges first, then the admin's sort order, then the closer goal. */
export function evaluateBadges(badges: BadgeRecord[], stats: BadgeStats): EvaluatedBadge[] {
  return badges
    .map((badge) => ({ ...badge, ...evaluateBadge(badge, stats) }))
    .sort((a, b) => {
      if (a.earned !== b.earned) return a.earned ? -1 : 1;
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      if (a.target !== b.target) return a.target - b.target;
      return a.name.localeCompare(b.name);
    });
}

export function countEarnedBadges(evaluated: ReadonlyArray<Pick<EvaluatedBadge, "earned">>): number {
  return evaluated.reduce((total, badge) => total + (badge.earned ? 1 : 0), 0);
}

/** Public/review display: active badges the user earned, in admin order. */
export function earnedBadgesForUser(badges: readonly BadgeRecord[], earnedIds: readonly string[]): BadgeRecord[] {
  const earned = new Set(earnedIds);
  return badges
    .filter((badge) => badge.active && earned.has(badge.id))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}
