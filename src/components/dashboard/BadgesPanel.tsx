import { useId, useState } from "react";
import PackIcon, { type IconName } from "../ui/Icon";
import {
  BADGE_METRICS,
  badgeRulesText,
  countEarnedBadges,
  type BadgeMetric,
  type EvaluatedBadge,
} from "../../lib/badges";

export type BadgesPanelState = "loading" | "ready" | "unavailable" | "error";

type Props = {
  badges: EvaluatedBadge[];
  state: BadgesPanelState;
  error: string | null;
  onRetry: () => void;
};

const METRIC_ICON: Record<BadgeMetric, IconName> = {
  competitions: "competitions",
  connections: "circle",
  internships_applied: "applications",
  records: "achievements",
  skills: "skills",
  experience: "experience",
  achievements: "achievements",
  teams: "events",
  saved: "resume",
};

function badgeIcon(badge: EvaluatedBadge): IconName {
  const metric = badge.rules[0]?.metric ?? badge.criteriaMetric;
  return METRIC_ICON[metric] ?? "achievements";
}

function BadgeArt({ badge }: { badge: EvaluatedBadge }) {
  if (badge.imageUrl) {
    return (
      <img
        className="dash-ring-badge__img"
        src={badge.imageUrl}
        alt={`${badge.name} badge`}
        width={56}
        height={56}
        loading="lazy"
        decoding="async"
      />
    );
  }
  return <PackIcon name={badgeIcon(badge)} size={28} filled={badge.earned} className="dash-ring-badge__glyph" />;
}

export default function BadgesPanel({ badges, state, error, onRetry }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const detailId = useId();
  const earned = countEarnedBadges(badges);
  const selected = badges.find((badge) => badge.id === selectedId) ?? null;

  const metricLabel = (badge: EvaluatedBadge) =>
    BADGE_METRICS.find((metric) => metric.id === (badge.rules[0]?.metric ?? badge.criteriaMetric))?.shortLabel ?? "activity";

  const progressNow = (badge: EvaluatedBadge) => {
    if (badge.rules.length === 1) return Math.min(badge.rules[0].current, badge.rules[0].target);
    return badge.rules.filter((rule) => rule.earned).length;
  };
  const progressLine = (badge: EvaluatedBadge) => {
    if (badge.rules.length === 1) {
      const rule = badge.rules[0];
      const now = Math.min(rule.current, rule.target);
      return badge.earned
        ? `${now} / ${rule.target} · complete`
        : `${now} / ${rule.target} · ${rule.remaining} ${metricLabel(badge)} to go`;
    }
    const met = badge.rules.filter((rule) => rule.earned).length;
    return badge.earned
      ? `${met} / ${badge.rules.length} conditions met · complete`
      : `${met} / ${badge.rules.length} conditions met · ${badge.rules.length - met} to go`;
  };

  return (
    <section className="dash-card dash-badges" aria-labelledby="dash-badges-title">
      <div className="dash-card__head">
        <div className="dash-ring__heading">
          <h2 id="dash-badges-title">Badges</h2>
          {state === "ready" && badges.length > 0 ? (
            <span className="dash-badges__count" aria-label={`${earned} of ${badges.length} badges earned`}>
              <b>{earned}</b>
              <i>/{badges.length}</i>
            </span>
          ) : null}
        </div>
        {state === "ready" && badges.length > 1 ? (
          <button
            type="button"
            className="dash-badges__all"
            aria-expanded={showAll}
            aria-controls={showAll ? `${detailId}-grid` : undefined}
            onClick={() => setShowAll((value) => !value)}
          >
            {showAll ? "Compact" : "All"} <span aria-hidden="true">↗</span>
          </button>
        ) : null}
      </div>

      {state === "loading" ? (
        <div className="dash-badges__strip" aria-busy="true" aria-label="Loading badges">
          {[0, 1, 2, 3, 4].map((index) => (
            <div className="dash-ring-badge" key={index}>
              <div className="dash-skel" style={{ width: 76, height: 76, borderRadius: "50%" }} />
              <div className="dash-skel" style={{ width: 56, height: 11, marginTop: 8 }} />
            </div>
          ))}
        </div>
      ) : state === "error" ? (
        <div className="dash-empty dash-empty--error" role="alert">
          <b>We couldn't load your badges</b>
          <p>{error || "Something went wrong while loading badges."}</p>
          <button type="button" className="dash-btn dash-btn--ghost dash-btn--sm" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : state === "unavailable" ? (
        <div className="dash-empty">
          <b>Badges aren't enabled yet</b>
          <p>They appear here as soon as an admin turns on the badge system.</p>
        </div>
      ) : badges.length === 0 ? (
        <div className="dash-empty">
          <b>No badges yet</b>
          <p>An admin hasn't added any badges yet. Your progress shows up here automatically.</p>
        </div>
      ) : (
        <>
          <div className="dash-badges__strip" role="list" aria-label="Badges">
            {badges.map((badge) => {
              const open = badge.id === selectedId;
              return (
                <button
                  key={badge.id}
                  type="button"
                  role="listitem"
                  className={`dash-ring-badge${badge.earned ? " is-earned" : " is-locked"}${open ? " is-open" : ""}`}
                  aria-pressed={open}
                  aria-controls={open ? detailId : undefined}
                  aria-label={`${badge.name}, ${badge.earned ? "earned" : "locked"}, ${progressNow(badge)} of ${badge.rules.length === 1 ? badge.rules[0].target : badge.rules.length}`}
                  onClick={() => setSelectedId(open ? null : badge.id)}
                >
                  <span className="dash-ring-badge__ring" aria-hidden="true">
                    <span className="dash-ring-badge__disc">
                      <BadgeArt badge={badge} />
                      {badge.earned ? null : <PackIcon name="achievements" size={14} className="dash-ring-badge__lock" />}
                    </span>
                  </span>
                  <span className="dash-ring-badge__name">{badge.name}</span>
                </button>
              );
            })}
          </div>

          {selected ? (
            <div id={detailId} className="dash-badges__detail" role="region" aria-label={`${selected.name} details`}>
              <div className="dash-badges__detail-top">
                <b>{selected.name}</b>
                <span className={`dash-pill ${selected.earned ? "dash-pill--won" : "dash-pill--neutral"}`}>
                  {selected.earned ? "Earned" : "Locked"}
                </span>
              </div>
              {selected.description ? <p>{selected.description}</p> : null}
              <p className="dash-badges__criteria">{badgeRulesText(selected)}</p>
              <div
                className="dash-meter"
                role="progressbar"
                aria-label={`${selected.name} progress`}
                aria-valuemin={0}
                aria-valuemax={selected.rules.length === 1 ? selected.rules[0].target : selected.rules.length}
                aria-valuenow={progressNow(selected)}
              >
                <span className="dash-meter__fill" style={{ width: `${selected.percent}%` }} />
              </div>
              <p className="dash-badges__progress">{progressLine(selected)}</p>
            </div>
          ) : null}

          {showAll ? (
            <ul id={`${detailId}-grid`} className="dash-badges__all-list">
              {badges.map((badge) => (
                <li key={badge.id} className={badge.earned ? "is-earned" : ""}>
                  <b>{badge.name}</b>
                  <span>{badgeRulesText(badge)}</span>
                  <em>
                    {badge.earned
                      ? "Earned"
                      : `${progressNow(badge)} / ${badge.rules.length === 1 ? badge.rules[0].target : badge.rules.length}`}
                  </em>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}
