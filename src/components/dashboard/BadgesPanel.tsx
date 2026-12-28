import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import Icon from "../Icon";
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
  newBadgeIds?: string[];
  openBadgeId?: string | null;
  onOpenBadgeChange?: (id: string | null) => void;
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

function metricLabel(badge: EvaluatedBadge) {
  return BADGE_METRICS.find((metric) => metric.id === (badge.rules[0]?.metric ?? badge.criteriaMetric))?.shortLabel ?? "activity";
}

function progressNow(badge: EvaluatedBadge) {
  if (badge.rules.length === 1) return Math.min(badge.rules[0].current, badge.rules[0].target);
  return badge.rules.filter((rule) => rule.earned).length;
}

function progressLine(badge: EvaluatedBadge) {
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
}

const POPPER_PIECES = 18;

export function BadgePopper({ pieces = POPPER_PIECES }: { pieces?: number }) {
  return (
    <span className="badge-popper" aria-hidden="true">
      {Array.from({ length: pieces }, (_, index) => (
        <i
          key={index}
          style={
            {
              "--a": Math.round((360 / pieces) * index),
              "--d": `${(index % 6) * 0.045}s`,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

function BadgeArt({ badge, large = false }: { badge: EvaluatedBadge; large?: boolean }) {
  if (badge.imageUrl) {
    return (
      <img
        className={large ? "badge-pop__img" : "dash-ring-badge__img"}
        src={badge.imageUrl}
        alt={`${badge.name} badge`}
        width={large ? 116 : 56}
        height={large ? 116 : 56}
        loading="lazy"
        decoding="async"
      />
    );
  }
  return (
    <PackIcon
      name={badgeIcon(badge)}
      size={large ? 56 : 28}
      filled={badge.earned}
      className={large ? "badge-pop__glyph" : "dash-ring-badge__glyph"}
    />
  );
}

type DetailProps = {
  badge: EvaluatedBadge;
  earnedCount: number;
  totalCount: number;
  isNew: boolean;
  detailId: string;
  onClose: () => void;
};

function BadgeDetail({ badge, earnedCount, totalCount, isNew, detailId, onClose }: DetailProps) {
  const titleId = useId();
  const descId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [onClose]);

  const description =
    badge.description ||
    (badge.earned ? "You unlocked this badge." : "Complete the goal below and this badge unlocks automatically.");
  const multiRule = badge.rules.length > 1;

  return createPortal(
    <div className="badge-pop-backdrop" onClick={onClose}>
      <div
        className={`badge-pop__card${badge.earned ? " is-earned" : " is-locked"}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          ref={closeRef}
          type="button"
          className="badge-pop__close"
          aria-label="Close badge details"
          onClick={onClose}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>

        <div className="badge-pop__stage">
          {badge.earned ? <BadgePopper /> : null}

          <span className="badge-pop__medal" aria-hidden="true">
            <BadgeArt badge={badge} large />
          </span>
        </div>

        <div id={detailId} className="dash-badges__detail badge-pop__detail">
          <div className="dash-badges__detail-top">
            <div className="badge-pop__heading">
              <span className="badge-pop__eyebrow">
                {badge.earned ? (isNew ? "Just unlocked" : "Earned badge") : "Badge in progress"}
              </span>
              <h3 id={titleId}>{badge.name}</h3>
            </div>
            <span className={`dash-pill ${badge.earned ? "dash-pill--won" : "dash-pill--neutral"}`}>
              {badge.earned ? "Earned" : `${badge.percent}%`}
            </span>
          </div>

          <p id={descId} className="badge-pop__desc">
            {description}
          </p>

          {multiRule ? (
            <ul className="badge-pop__rules" aria-label="Conditions for this badge">
              {badge.rules.map((rule, index) => (
                <li key={`${rule.metric}-${index}`} className={rule.earned ? "is-met" : ""}>
                  <span className="badge-pop__rule-icon" aria-hidden="true">
                    <PackIcon name={METRIC_ICON[rule.metric] ?? "achievements"} size={14} filled={rule.earned} />
                  </span>
                  <span className="badge-pop__rule-copy">
                    <span className="badge-pop__rule-name">
                      {BADGE_METRICS.find((metric) => metric.id === rule.metric)?.label ?? "Activity"}
                    </span>
                    <span className="badge-pop__rule-bar" aria-hidden="true">
                      <span style={{ width: `${rule.percent}%` }} />
                    </span>
                  </span>
                  <span className="badge-pop__rule-count">
                    {Math.min(rule.current, rule.target)}/{rule.target}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}

          <p className="dash-badges__criteria">
            {multiRule ? (badge.criteriaMode === "any" ? "Meet any one condition." : "Meet every condition.") : badgeRulesText(badge)}
          </p>

          <div
            className="dash-meter"
            role="progressbar"
            aria-label={`${badge.name} progress`}
            aria-valuemin={0}
            aria-valuemax={badge.rules.length === 1 ? badge.rules[0].target : badge.rules.length}
            aria-valuenow={progressNow(badge)}
          >
            <span className="dash-meter__fill" style={{ width: `${badge.percent}%` }} />
          </div>
          <p className="dash-badges__progress">{progressLine(badge)}</p>

          <p className="badge-pop__foot">
            {badge.earned
              ? `${earnedCount} of ${totalCount} badge${totalCount === 1 ? "" : "s"} earned`
              : "Badges unlock automatically as you use JAVLIN."}
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function BadgesPanel({
  badges,
  state,
  error,
  onRetry,
  newBadgeIds = [],
  openBadgeId = null,
  onOpenBadgeChange,
}: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const detailId = useId();
  const earned = countEarnedBadges(badges);
  const selected = badges.find((badge) => badge.id === selectedId) ?? null;

  useEffect(() => {
    if (openBadgeId) setSelectedId(openBadgeId);
  }, [openBadgeId]);

  const openBadge = useCallback(
    (id: string) => {
      setSelectedId(id);
      onOpenBadgeChange?.(id);
    },
    [onOpenBadgeChange]
  );

  const closeBadge = useCallback(() => {
    setSelectedId(null);
    onOpenBadgeChange?.(null);
  }, [onOpenBadgeChange]);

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
        {state === "ready" && badges.length > 2 ? (
          <button
            type="button"
            className="dash-badges__all"
            aria-expanded={showAll}
            aria-controls={showAll ? `${detailId}-grid` : undefined}
            onClick={() => setShowAll((value) => !value)}
          >
            {showAll ? "Less" : "All"} <Icon name={showAll ? "chevron-up" : "chevron-down"}/>
          </button>
        ) : null}
      </div>

      {state === "loading" ? (
        <div className="dash-badges__strip" role="status"><span className="sr-only">Loading badges…</span>
          {[0, 1].map((index) => (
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
          <p>Progress will appear here when badges are available.</p>
        </div>
      ) : (
        <>
          {!showAll && <div className="dash-badges__strip" role="group" aria-label="Badges">
            {[...badges].sort((a,b)=>Number(b.earned)-Number(a.earned)).slice(0,2).map((badge) => {
              const open = badge.id === selectedId;
              const isNew = badge.earned && newBadgeIds.includes(badge.id);
              return (
                <button
                  key={badge.id}
                  type="button"
                  className={`dash-ring-badge${badge.earned ? " is-earned" : " is-locked"}${open ? " is-open" : ""}${isNew ? " is-new" : ""}`}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                  aria-controls={open ? detailId : undefined}
                  aria-label={`${badge.name}, ${badge.earned ? "earned" : "locked"}, ${progressNow(badge)} of ${badge.rules.length === 1 ? badge.rules[0].target : badge.rules.length}${isNew ? ", new" : ""}`}
                  onClick={() => openBadge(badge.id)}
                >
                  <span className="dash-ring-badge__ring" aria-hidden="true">
                    <span className="dash-ring-badge__disc">
                      <BadgeArt badge={badge} />
                      {badge.earned ? null : <PackIcon name="achievements" size={14} className="dash-ring-badge__lock" />}
                    </span>
                  </span>
                  <span className="dash-ring-badge__name">{badge.name}</span>
                  {isNew ? (
                    <span className="dash-ring-badge__new" aria-hidden="true">
                      New
                    </span>
                  ) : null}
                </button>
              );
            })}
            {badges.length>2 && <span className="badge-overflow">+{badges.length-2}</span>}
          </div>}

          {selected ? (
            <BadgeDetail
              badge={selected}
              earnedCount={earned}
              totalCount={badges.length}
              isNew={newBadgeIds.includes(selected.id)}
              detailId={detailId}
              onClose={closeBadge}
            />
          ) : null}

          {showAll ? (
            <ul id={`${detailId}-grid`} className="dash-badges__all-list">
              {badges.map((badge) => (
                <li key={badge.id} className={badge.earned ? "is-earned" : ""}>
                  <button type="button" className="dash-badges__all-row" onClick={() => openBadge(badge.id)}>
                    <b>{badge.name}</b>
                    <span>{badgeRulesText(badge)}</span>
                    <em>
                      {badge.earned
                        ? "Earned"
                        : `${progressNow(badge)} / ${badge.rules.length === 1 ? badge.rules[0].target : badge.rules.length}`}
                    </em>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}
