/**
 * Pure badge rules. No Supabase import here so the evaluation can be tested
 * under plain Node and reused by both the dashboard and the admin panel.
 */

export type LegacyBadgeMetric =
  | "competitions"
  | "connections"
  | "internships_applied"
  | "records";

export type BadgeMetric =
  | LegacyBadgeMetric
  | "skills"
  | "experience"
  | "achievements"
  | "teams"
  | "saved";

export type BadgeCriteriaMode = "all" | "any";

export type BadgeRule = {
  metric: BadgeMetric;
  threshold: number;
};

export type BadgeCriteria = {
  criteriaMetric: BadgeMetric;
  criteriaThreshold: number;
  criteriaRules?: BadgeRule[];
  criteriaMode?: BadgeCriteriaMode;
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

/** Legacy counters stay required so existing callers/tests keep type-checking. */
export type BadgeStats = Record<LegacyBadgeMetric, number> &
  Partial<Record<Exclude<BadgeMetric, LegacyBadgeMetric>, number>>;

export type EvaluatedRule = BadgeRule & {
  current: number;
  target: number;
  percent: number;
  remaining: number;
  earned: boolean;
};

export type EvaluatedBadge = BadgeRecord & {
  current: number;
  target: number;
  percent: number;
  remaining: number;
  earned: boolean;
  rules: EvaluatedRule[];
};

export const MAX_BADGE_RULES = 6;

export const BADGE_METRICS: ReadonlyArray<{
  id: BadgeMetric;
  label: string;
  shortLabel: string;
  plus: string;
  /** Text after the number, e.g. "Enter 3 competitions". */
  unit: string;
}> = [
  { id: "competitions", label: "Competitions entered", shortLabel: "competitions", plus: "Enter", unit: "competition" },
  { id: "connections", label: "Connections", shortLabel: "connections", plus: "Connect with", unit: "student" },
  { id: "internships_applied", label: "Internships applied to", shortLabel: "internship applications", plus: "Apply to", unit: "internship" },
  { id: "records", label: "Records added to profile", shortLabel: "records", plus: "Add", unit: "record" },
  { id: "skills", label: "Skills added", shortLabel: "skills", plus: "Add", unit: "skill" },
  { id: "experience", label: "Experience entries", shortLabel: "experience entries", plus: "Add", unit: "experience entry" },
  { id: "achievements", label: "Achievements & certifications", shortLabel: "achievements", plus: "Add", unit: "achievement or certification" },
  { id: "teams", label: "Teams joined", shortLabel: "teams", plus: "Join", unit: "team" },
  { id: "saved", label: "Saved opportunities", shortLabel: "saved", plus: "Save", unit: "opportunity" },
];

export const LEGACY_BADGE_METRICS: readonly LegacyBadgeMetric[] = [
  "competitions",
  "connections",
  "internships_applied",
  "records",
];

const METRIC_IDS = new Set<string>(BADGE_METRICS.map((metric) => metric.id));

export function isBadgeMetric(value: unknown): value is BadgeMetric {
  return typeof value === "string" && METRIC_IDS.has(value);
}

export function isLegacyBadgeMetric(value: unknown): value is LegacyBadgeMetric {
  return typeof value === "string" && (LEGACY_BADGE_METRICS as readonly string[]).includes(value);
}

export function badgeMetricLabel(metric: string): string {
  return BADGE_METRICS.find((item) => item.id === metric)?.label ?? "Activity";
}

export function badgeMetricUnit(metric: string): string {
  return BADGE_METRICS.find((item) => item.id === metric)?.unit ?? "step";
}

function cleanThreshold(value: number | string): number {
  const threshold = Number(value);
  return Number.isFinite(threshold) ? Math.max(1, Math.floor(threshold)) : 1;
}

export function badgeCriteriaText(metric: BadgeMetric, threshold: number): string {
  const count = cleanThreshold(threshold);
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
    case "skills":
      return `Add ${count} skill${plural}`;
    case "experience":
      return `Add ${count} experience entr${count === 1 ? "y" : "ies"}`;
    case "achievements":
      return `Add ${count} achievement or certification${plural}`;
    case "teams":
      return `Join ${count} team${plural}`;
    case "saved":
      return `Save ${count} opportunit${count === 1 ? "y" : "ies"}`;
  }
}

export function badgeRuleText(rule: Pick<BadgeRule, "metric" | "threshold">): string {
  return badgeCriteriaText(rule.metric, rule.threshold);
}

export function badgeRules(badge: Partial<BadgeCriteria>): BadgeRule[] {
  if (Array.isArray(badge.criteriaRules) && badge.criteriaRules.length > 0) {
    return badge.criteriaRules;
  }
  if (!isBadgeMetric(badge.criteriaMetric)) return [];
  return [{ metric: badge.criteriaMetric, threshold: cleanThreshold(badge.criteriaThreshold ?? 1) }];
}

export function badgeRulesText(badge: Partial<BadgeCriteria>): string {
  const rules = badgeRules(badge);
  if (rules.length === 0) return "No criteria";
  if (rules.length === 1) return badgeRuleText(rules[0]);
  const joiner = badge.criteriaMode === "any" ? " or " : " and ";
  return rules.map((rule) => badgeRuleText(rule)).join(joiner);
}

/** Legacy columns only allow four metrics. Pick a compatible fallback for storage. */
export function legacyCriteriaForRules(
  rules: readonly BadgeRule[]
): { criteriaMetric: LegacyBadgeMetric; criteriaThreshold: number } {
  const compatible = rules.find((rule) => isLegacyBadgeMetric(rule.metric));
  if (compatible) {
    return {
      criteriaMetric: compatible.metric as LegacyBadgeMetric,
      criteriaThreshold: cleanThreshold(compatible.threshold),
    };
  }
  // A deliberately unreachable legacy threshold keeps old RPCs from awarding
  // the badge incorrectly until migration 026 is applied.
  return { criteriaMetric: "records", criteriaThreshold: 100000 };
}

export function normalizeBadgeRules(rules: readonly BadgeRule[]): BadgeRule[] {
  return rules
    .filter((rule) => isBadgeMetric(rule.metric))
    .slice(0, MAX_BADGE_RULES)
    .map((rule) => ({ metric: rule.metric, threshold: cleanThreshold(rule.threshold) }));
}

export function validateBadgeDraft(input: {
  name: string;
  description: string;
  criteriaMetric?: string;
  criteriaThreshold?: number | string;
  criteriaRules?: readonly BadgeRule[];
  criteriaMode?: string;
}): string | null {
  const name = input.name.trim();
  if (name.length < 2) return "Badge name must be at least 2 characters.";
  if (name.length > 80) return "Badge name must be 80 characters or fewer.";
  if (input.description.trim().length > 320) return "Description must be 320 characters or fewer.";

  if (Array.isArray(input.criteriaRules) && input.criteriaRules.length > 0) {
    if (input.criteriaRules.length > MAX_BADGE_RULES) {
      return `Use ${MAX_BADGE_RULES} criteria conditions or fewer.`;
    }
    if (input.criteriaMode !== undefined && input.criteriaMode !== "all" && input.criteriaMode !== "any") {
      return "Pick whether all or any criteria must be met.";
    }
    for (const rule of input.criteriaRules) {
      if (!isBadgeMetric(rule.metric)) return "Pick a valid criteria metric.";
      const threshold = Number(rule.threshold);
      if (!Number.isInteger(threshold) || threshold < 1) {
        return "Threshold must be a whole number of at least 1.";
      }
      if (threshold > 100000) return "Threshold must be 100,000 or lower.";
    }
    return null;
  }

  if (!isBadgeMetric(input.criteriaMetric)) return "Pick a valid criteria metric.";
  const threshold = Number(input.criteriaThreshold);
  if (!Number.isInteger(threshold) || threshold < 1) return "Threshold must be a whole number of at least 1.";
  if (threshold > 100000) return "Threshold must be 100,000 or lower.";
  return null;
}

function metricCount(stats: BadgeStats, metric: BadgeMetric): number {
  const raw = stats[metric];
  return Number.isFinite(raw) ? Math.max(0, Math.floor(raw as number)) : 0;
}

export function evaluateRule(rule: BadgeRule, stats: BadgeStats): EvaluatedRule {
  const target = cleanThreshold(rule.threshold);
  const current = metricCount(stats, rule.metric);
  const earned = current >= target;
  const percent = Math.min(100, Math.round((Math.min(current, target) / target) * 100));
  const remaining = earned ? 0 : target - current;
  return { ...rule, current, target, percent, remaining, earned };
}

/** Single-rule evaluation kept for existing callers and tests. */
export function evaluateBadge(
  badge: Pick<BadgeCriteria, "criteriaMetric" | "criteriaThreshold">,
  stats: BadgeStats
): Omit<EvaluatedBadge, keyof BadgeRecord | "rules"> {
  const rule = evaluateRule(
    { metric: badge.criteriaMetric, threshold: badge.criteriaThreshold },
    stats
  );
  return {
    current: rule.current,
    target: rule.target,
    percent: rule.percent,
    remaining: rule.remaining,
    earned: rule.earned,
  };
}

/** Evaluates any combination of rules automatically from live activity counts. */
export function evaluateBadgeDetailed(badge: BadgeRecord, stats: BadgeStats): EvaluatedBadge {
  const rules = normalizeBadgeRules(badgeRules(badge));
  const evaluatedRules = rules.map((rule) => evaluateRule(rule, stats));

  if (evaluatedRules.length <= 1) {
    const single = evaluatedRules[0] ?? {
      metric: "competitions" as BadgeMetric,
      threshold: 1,
      current: 0,
      target: 1,
      percent: 0,
      remaining: 1,
      earned: false,
    };
    return {
      ...badge,
      criteriaRules: rules,
      criteriaMode: badge.criteriaMode ?? "all",
      current: single.current,
      target: single.target,
      percent: single.percent,
      remaining: single.remaining,
      earned: single.earned,
      rules: evaluatedRules,
    };
  }

  const mode = badge.criteriaMode === "any" ? "any" : "all";
  const met = evaluatedRules.filter((rule) => rule.earned).length;
  const earned = mode === "all" ? met === evaluatedRules.length : met > 0;
  const percent =
    mode === "all"
      ? Math.max(...evaluatedRules.map((rule) => rule.percent))
      : earned
        ? 100
        : Math.max(...evaluatedRules.map((rule) => rule.percent));
  return {
    ...badge,
    criteriaRules: rules,
    criteriaMode: mode,
    current: met,
    target: evaluatedRules.length,
    percent,
    remaining: evaluatedRules.length - met,
    earned,
    rules: evaluatedRules,
  };
}

/** Earned badges first, then the admin's sort order, then the closer goal. */
export function evaluateBadges(badges: BadgeRecord[], stats: BadgeStats): EvaluatedBadge[] {
  return badges
    .map((badge) => evaluateBadgeDetailed(badge, stats))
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
