import { BADGE_METRICS, type BadgeMetric, type EvaluatedBadge } from "./badges.ts";
import { summarizeSteps, type DashboardStep } from "./dashboard.ts";

export type LevelInfo = {
  level: 1 | 2 | 3 | 4;
  title: "Rookie" | "Rising" | "Pro" | "Legend";
  nextTitle: string | null;
  percent: number;
  stepsLeft: number;
  nextStepLabel: string | null;
};

/** Levels follow the existing profile-strength steps; no separate scoring. */
export function levelInfo(steps: readonly DashboardStep[]): LevelInfo {
  const { done, total, percent } = summarizeSteps(steps);
  const stepsLeft = Math.max(0, total - done);
  const nextStep = steps.find((step) => !step.done);
  const grade: Pick<LevelInfo, "level" | "title" | "nextTitle"> =
    percent >= 100
      ? { level: 4, title: "Legend", nextTitle: null }
      : percent >= 80
        ? { level: 3, title: "Pro", nextTitle: "Legend" }
        : percent >= 40
          ? { level: 2, title: "Rising", nextTitle: "Pro" }
          : { level: 1, title: "Rookie", nextTitle: "Rising" };
  return {
    ...grade,
    percent,
    stepsLeft,
    nextStepLabel: nextStep ? nextStep.label : null,
  };
}

export type QuestAction =
  | { type: "navigate"; href: string }
  | { type: "accordion"; section: "skills" | "experience" | "achievements" }
  | { type: "edit-profile" };

export type Quest = {
  id: string;
  title: string;
  reward: string;
  current: number;
  target: number;
  percent: number;
  cta: string;
  action: QuestAction;
};

const METRIC_ROUTES: Record<BadgeMetric, { href: string; cta: string }> = {
  competitions: { href: "/opportunities/competitions", cta: "Browse" },
  connections: { href: "/circle", cta: "Find people" },
  internships_applied: { href: "/opportunities/internships", cta: "Browse" },
  records: { href: "/circle", cta: "Add record" },
  skills: { href: "/circle", cta: "Add skill" },
  experience: { href: "/circle", cta: "Add experience" },
  achievements: { href: "/circle", cta: "Add achievement" },
  teams: { href: "/crew", cta: "Find a team" },
  saved: { href: "/field", cta: "Browse" },
};

function actionForMetric(metric: BadgeMetric): QuestAction {
  if (metric === "skills" || metric === "experience" || metric === "records" || metric === "achievements") {
    const section = metric === "records" ? "achievements" : metric;
    return { type: "accordion", section };
  }
  return { type: "navigate", href: METRIC_ROUTES[metric].href };
}

export function questTitle(metric: BadgeMetric, threshold: number): string {
  const info = BADGE_METRICS.find((item) => item.id === metric);
  if (!info) return "Add activity";
  const count = Math.max(1, threshold);
  return `${info.plus} ${count} ${info.unit}${count === 1 ? "" : "s"}`;
}

function badgeQuest(badge: EvaluatedBadge): Quest | null {
  if (badge.rules.length === 0) return null;
  const anyMode = badge.rules.length > 1 && badge.criteriaMode === "any";
  const rule = anyMode
    ? [...badge.rules].sort((a, b) => b.percent - a.percent || a.remaining - b.remaining)[0]
    : badge.rules.find((item) => !item.earned) ?? badge.rules[0];
  const current = anyMode ? Math.max(...badge.rules.map((item) => item.current)) : rule.current;
  const target = anyMode ? rule.target : rule.target;
  const percent = target <= 0 ? 0 : Math.min(100, Math.round((current / target) * 100));
  return {
    id: `badge:${badge.id}`,
    title: questTitle(rule.metric, rule.threshold),
    reward: `Unlocks the ${badge.name} badge`,
    current: Math.min(current, target),
    target,
    percent,
    cta: METRIC_ROUTES[rule.metric].cta,
    action: actionForMetric(rule.metric),
  };
}

function stepQuest(step: DashboardStep): Quest {
  return {
    id: `step:${step.key}`,
    title: step.label,
    reward: step.hint,
    current: step.done ? 1 : 0,
    target: 1,
    percent: step.done ? 100 : 0,
    cta:
      step.action === "edit"
        ? "Edit profile"
        : step.action === "records"
          ? "Add record"
          : "Browse",
    action:
      step.action === "edit"
        ? { type: "edit-profile" }
        : step.action === "records"
          ? { type: "accordion", section: "achievements" }
          : { type: "navigate", href: "/opportunities/competitions" },
  };
}

const STEP_METRIC_KEY: Record<DashboardStep["key"], BadgeMetric | null> = {
  fields: null,
  headline: null,
  photo: null,
  entry: "competitions",
  record: "achievements",
};

/**
 * One quest per unearned badge plus every incomplete profile step, minus a
 * step that repeats a badge quest's metric. Completed items are counted, not
 * listed, except the collapsed "N quests completed" line.
 */
export function buildQuests(input: {
  badges: readonly EvaluatedBadge[];
  steps: readonly DashboardStep[];
  limit?: number;
}): { active: Quest[]; completedCount: number; moreCount: number } {
  const limit = input.limit ?? 3;
  const activeBadgeQuests: Quest[] = [];
  let completedBadges = 0;
  const unearnedMetrics = new Set<BadgeMetric>();

  for (const badge of input.badges) {
    if (badge.earned) {
      completedBadges += 1;
      continue;
    }
    const quest = badgeQuest(badge);
    if (!quest) continue;
    activeBadgeQuests.push(quest);
    for (const rule of badge.rules) {
      if (!rule.earned) unearnedMetrics.add(rule.metric);
    }
  }

  const stepQuests = input.steps
    .filter((step) => !step.done)
    .filter((step) => {
      const metric = STEP_METRIC_KEY[step.key];
      return !metric || !unearnedMetrics.has(metric);
    })
    .map(stepQuest);

  const active = [...stepQuests, ...activeBadgeQuests];
  const completedSteps = input.steps.filter((step) => step.done).length;
  return {
    active: active.slice(0, limit),
    completedCount: completedBadges + completedSteps,
    moreCount: Math.max(0, active.length - limit),
  };
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_LABELS = ["M", "T", "W", "T", "F", "S", "S"];
const WEEK_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function istDayNumber(date: Date): number {
  return Math.floor((date.getTime() + IST_OFFSET_MS) / DAY_MS);
}

export function dayKeyFromTimestamp(value: string | null | undefined): string | null {
  if (!value) return null;
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return null;
  return String(istDayNumber(new Date(time)));
}

export type WeekDayState = "done" | "today" | "missed" | "upcoming";

export type WeekDay = {
  key: string;
  label: string;
  name: string;
  state: WeekDayState;
  active: boolean;
};

export type WeekStreak = {
  streak: number;
  days: WeekDay[];
  hasActivity: boolean;
};

/** Consecutive active days ending today (or yesterday when today is quiet). */
export function computeWeekStreak(
  timestamps: ReadonlyArray<string | null | undefined>,
  now: Date = new Date()
): WeekStreak {
  const activeDays = new Set<string>();
  for (const stamp of timestamps) {
    const key = dayKeyFromTimestamp(stamp);
    if (key) activeDays.add(key);
  }
  const todayNumber = istDayNumber(now);
  const todayKey = String(todayNumber);
  const yesterdayKey = String(todayNumber - 1);

  let streak = 0;
  let cursor = activeDays.has(todayKey) ? todayNumber : activeDays.has(yesterdayKey) ? todayNumber - 1 : todayNumber;
  while (activeDays.has(String(cursor))) {
    streak += 1;
    cursor -= 1;
  }

  // Current week runs Monday..Sunday in IST.
  const utcDay = new Date((todayNumber + 0) * DAY_MS).getUTCDay(); // 0 Sun .. 6 Sat
  const mondayOffset = (utcDay + 6) % 7;
  const mondayNumber = todayNumber - mondayOffset;
  const days: WeekDay[] = WEEK_LABELS.map((label, index) => {
    const dayNumber = mondayNumber + index;
    const key = String(dayNumber);
    const active = activeDays.has(key);
    const state: WeekDayState =
      dayNumber === todayNumber
        ? "today"
        : active
          ? "done"
          : dayNumber < todayNumber
            ? "missed"
            : "upcoming";
    return { key, label, name: WEEK_NAMES[index], state, active };
  });

  return { streak, days, hasActivity: activeDays.size > 0 };
}

/** null means "never stored" — a first visit stores the baseline without a banner. */
export function parseSeenBadgeIds(raw: string | null): string[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((value): value is string => typeof value === "string");
  } catch {
    return null;
  }
}

export function newlyEarnedBadges(
  badges: readonly EvaluatedBadge[],
  seenIds: readonly string[] | null
): EvaluatedBadge[] {
  if (seenIds === null) return [];
  const seen = new Set(seenIds);
  return badges.filter((badge) => badge.earned && !seen.has(badge.id));
}
