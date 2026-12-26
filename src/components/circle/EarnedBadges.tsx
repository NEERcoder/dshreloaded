import PackIcon from "../ui/Icon";
import type { BadgeRecord } from "../../lib/badges";

/** Compact earned-badge chips for CIRCLE directory cards; nothing when empty. */
export function EarnedBadgeChips({
  badges,
  limit = 2,
}: {
  badges: readonly BadgeRecord[];
  limit?: number;
}) {
  if (badges.length === 0) return null;
  const shown = badges.slice(0, limit);
  const extra = badges.length - shown.length;
  return (
    <div
      className="mt-3 flex flex-wrap items-center gap-1.5"
      aria-label={`Earned badges: ${badges.map((badge) => badge.name).join(", ")}`}
    >
      {shown.map((badge) => (
        <span
          key={badge.id}
          className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-brand-red/30 bg-brand-red-soft px-2 py-0.5 text-[11px] font-bold text-ink-800"
        >
          {badge.imageUrl ? (
            <img
              src={badge.imageUrl}
              alt=""
              width={16}
              height={16}
              loading="lazy"
              decoding="async"
              className="h-4 w-4 shrink-0 rounded-full object-cover"
            />
          ) : (
            <PackIcon name="achievements" size={14} className="shrink-0 text-brand-red-ink" />
          )}
          <span className="max-w-[110px] truncate">{badge.name}</span>
        </span>
      ))}
      {extra > 0 && (
        <span className="rounded-full bg-surface-soft px-2 py-0.5 text-[11px] font-bold text-ink-500">
          +{extra}
        </span>
      )}
    </div>
  );
}

/** Earned badges only, as a section on the public profile. */
export function EarnedBadgesSection({ badges }: { badges: readonly BadgeRecord[] }) {
  if (badges.length === 0) return null;
  return (
    <section
      className="mt-6 card p-6 bg-white shadow-card border border-surface-border"
      aria-labelledby="public-badges-title"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="public-badges-title" className="text-base font-extrabold text-ink-900">
          Badges
        </h2>
        <p className="text-xs font-bold text-ink-500">{badges.length} earned</p>
      </div>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {badges.map((badge) => (
          <li
            key={badge.id}
            className="flex items-start gap-3 rounded-2xl border border-surface-border bg-surface-soft/50 p-3.5"
          >
            <span className="flex h-11 w-11 flex-none items-center justify-center overflow-hidden rounded-xl border border-surface-border bg-white">
              {badge.imageUrl ? (
                <img
                  src={badge.imageUrl}
                  alt={`${badge.name} badge`}
                  width={44}
                  height={44}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              ) : (
                <PackIcon name="achievements" size={22} className="text-brand-red-ink" />
              )}
            </span>
            <div className="min-w-0">
              <p className="break-words text-sm font-extrabold text-ink-900">{badge.name}</p>
              {badge.description ? (
                <p className="mt-0.5 text-xs leading-relaxed text-ink-500">{badge.description}</p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
