import PackIcon from "../ui/Icon";
import { badgeCriteriaText, countEarnedBadges, type EvaluatedBadge } from "../../lib/badges";

export type BadgesPanelState = "loading" | "ready" | "unavailable" | "error";

type Props = {
  badges: EvaluatedBadge[];
  state: BadgesPanelState;
  error: string | null;
  onRetry: () => void;
};

function BadgeArt({ badge }: { badge: EvaluatedBadge }) {
  if (badge.imageUrl) {
    return (
      <img
        className="dash-badge__img"
        src={badge.imageUrl}
        alt={`${badge.name} badge`}
        width={72}
        height={72}
        loading="lazy"
        decoding="async"
      />
    );
  }
  return <PackIcon name="achievements" className="dash-badge__glyph" filled={badge.earned} />;
}

export default function BadgesPanel({ badges, state, error, onRetry }: Props) {
  const earned = countEarnedBadges(badges);

  return (
    <section className="dash-card dash-badges" aria-labelledby="dash-badges-title">
      <div className="dash-card__head">
        <div>
          <h2 id="dash-badges-title">My badges</h2>
          {state === "ready" && badges.length > 0 ? (
            <p className="dash-badges__sub">
              {earned} of {badges.length} earned · updates as you join competitions, connect and apply
            </p>
          ) : null}
        </div>
        {state === "ready" && badges.length > 0 ? (
          <span className={`dash-pill ${earned > 0 ? "dash-pill--won" : "dash-pill--neutral"}`}>
            {earned} earned
          </span>
        ) : null}
      </div>

      {state === "loading" ? (
        <div className="dash-badges__grid" aria-busy="true" aria-label="Loading badges">
          {[0, 1, 2, 3].map((index) => (
            <div className="dash-badge dash-badge--skeleton" key={index}>
              <div className="dash-skel" style={{ width: 64, height: 64, borderRadius: 18 }} />
              <div className="dash-skel" style={{ width: "70%", height: 13, marginTop: 12 }} />
              <div className="dash-skel" style={{ width: "90%", height: 11, marginTop: 8 }} />
              <div className="dash-skel" style={{ width: "100%", height: 6, marginTop: 14 }} />
            </div>
          ))}
        </div>
      ) : state === "error" ? (
        <div className="dash-empty dash-empty--error" role="alert">
          <span className="dash-empty__icon" aria-hidden="true">
            <PackIcon name="achievements" size={20} />
          </span>
          <b>We couldn't load your badges</b>
          <p>{error || "Something went wrong while loading badges."}</p>
          <button type="button" className="dash-link dash-link--inline" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : state === "unavailable" ? (
        <div className="dash-empty">
          <span className="dash-empty__icon" aria-hidden="true">
            <PackIcon name="achievements" size={20} />
          </span>
          <b>Badges aren't enabled yet</b>
          <p>This project doesn't have the badges table yet. Once an admin enables badges, they show up here.</p>
        </div>
      ) : badges.length === 0 ? (
        <div className="dash-empty">
          <span className="dash-empty__icon" aria-hidden="true">
            <PackIcon name="achievements" size={20} />
          </span>
          <b>No badges yet</b>
          <p>An admin hasn't added any badges yet. Once they do, your progress shows up here automatically.</p>
        </div>
      ) : (
        <div className="dash-badges__grid">
          {badges.map((badge) => {
            const capped = Math.min(badge.current, badge.target);
            return (
              <article
                key={badge.id}
                className={`dash-badge${badge.earned ? " is-earned" : " is-locked"}`}
                aria-label={`${badge.name}, ${badge.earned ? "earned" : `${capped} of ${badge.target}`}`}
              >
                <div className="dash-badge__top">
                  <span className="dash-badge__art" aria-hidden={badge.imageUrl ? undefined : true}>
                    <BadgeArt badge={badge} />
                  </span>
                  {badge.earned ? (
                    <span className="dash-badge__earned">Earned</span>
                  ) : (
                    <span className="dash-badge__locked">Locked</span>
                  )}
                </div>
                <h3 className="dash-badge__name">{badge.name}</h3>
                {badge.description ? <p className="dash-badge__desc">{badge.description}</p> : null}
                <p className="dash-badge__criteria">{badgeCriteriaText(badge.criteriaMetric, badge.criteriaThreshold)}</p>
                <div
                  className="dash-badge__track"
                  role="progressbar"
                  aria-label={`${badge.name} progress`}
                  aria-valuemin={0}
                  aria-valuemax={badge.target}
                  aria-valuenow={capped}
                >
                  <span className="dash-badge__fill" style={{ width: `${badge.percent}%` }} />
                </div>
                <p className="dash-badge__progress">
                  {badge.earned
                    ? `${capped} / ${badge.target} · complete`
                    : `${capped} / ${badge.target} · ${badge.remaining} to go`}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
