import { Link } from "../../lib/router";
import type { MyCompetitionRegistrationSummary } from "../../lib/dataAccess";
import { deadlineInstant, formatDeadlineCountdown } from "../../lib/deadline";
import { monogramFor, monogramTone, registrationStatus } from "../../lib/dashboard";

type Props = {
  registration: MyCompetitionRegistrationSummary;
  now: number;
  /** Team size for team entries, when the team is already loaded. */
  teamSize?: number;
};

/** Compact competition preview: title, organiser, status and the deadline that matters. */
export default function CompetitionPreview({ registration, now, teamSize }: Props) {
  const instant = deadlineInstant(registration.deadlineAt, registration.deadline);
  const countdown = formatDeadlineCountdown(instant, now);
  const status = registrationStatus(countdown.tone);
  const kind = registration.registrationType === "team"
    ? (teamSize ? `Team · ${teamSize} ${teamSize === 1 ? "member" : "members"}` : "Team entry")
    : "Solo entry";

  return (
    <Link href={`/opportunities/${registration.competitionId}`} className="dash-tile">
      <div className="dash-tile__top">
        <span className={`dash-mono dash-mono--${monogramTone(registration.title)}`} aria-hidden="true">
          {monogramFor(registration.title)}
        </span>
        <span className={`dash-pill dash-pill--${status.pill}`}>{status.label}</span>
      </div>
      <h3 className="dash-tile__title">{registration.title || "Competition"}</h3>
      <p className="dash-tile__meta">
        {registration.organization || "Organisation not listed"} · {kind}
      </p>
      <div className="dash-tile__foot">
        <span className={`dash-tile__when${countdown.tone === "soon" || countdown.tone === "urgent" ? " dash-tile__when--warn" : ""}`}>
          {countdown.text}
        </span>
        <span className="dash-tile__go" aria-hidden="true">
          View
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </span>
      </div>
    </Link>
  );
}
