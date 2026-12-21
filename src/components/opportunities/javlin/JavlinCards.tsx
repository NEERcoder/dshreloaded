import type { CSSProperties, ReactNode } from "react";
import Icon from "../../Icon";
import { Link } from "../../../lib/router";
import { useDeadlineNow } from "../../../hooks/useDeadlineNow";
import { deadlineInstant, deadlinePillState } from "../../../lib/deadline";
import { listingFacts, type ListingFact } from "../../../lib/opportunityFacts";
import { opportunityHref } from "../../../lib/opportunityRoute";
import { sanitizeExternalUrl } from "../../../lib/urlSafety";
import { formatCompensation } from "../../../lib/formatCompensation";
import { teamSizeLabel } from "../../../lib/prize";
import { competitionRegistrationOptions, type OpportunityRecord } from "../../../lib/dataAccess";
import { modeOf } from "../../../lib/applications/mode";
import { ORGANIZER_FORM_URL, EXTERNAL_LINK_PROPS } from "../../../lib/organizerCta";
import { orgMonogram, orgTint, statedOr } from "../../../lib/javlinListing";

type SaveProps = {
  item: OpportunityRecord;
  saved: boolean;
  onToggleSave: (id: string) => void;
};

function tintStyle(tint: string): CSSProperties {
  return { "--jv-tint": tint } as CSSProperties;
}

function factsMap(item: OpportunityRecord): Map<string, ListingFact> {
  return new Map(listingFacts(item).map((fact) => [fact.key, fact]));
}

function useListingClosed(item: OpportunityRecord): boolean {
  const instant = deadlineInstant(item.deadlineAt, item.deadline);
  const now = useDeadlineNow(instant);
  return deadlinePillState(instant, now)?.tone === "closed";
}

export function JavlinDeadlinePill({
  item,
  withClock = true,
  className = "",
}: {
  item: Pick<OpportunityRecord, "deadlineAt" | "deadline">;
  withClock?: boolean;
  className?: string;
}) {
  const instant = deadlineInstant(item.deadlineAt, item.deadline);
  const now = useDeadlineNow(instant);
  const state = deadlinePillState(instant, now);
  if (!state) return null;
  return (
    <span className={`jv-pill jv-pill--${state.tone} ${className}`}>
      {withClock && state.tone !== "closed" && <Icon name="clock" className="h-3.5 w-3.5" aria-hidden="true" />}
      {state.label}
    </span>
  );
}

export function JavlinSaveButton({ item, saved, onToggleSave }: SaveProps) {
  return (
    <button
      type="button"
      className="jv-save"
      aria-pressed={saved}
      aria-label={saved ? `Remove ${item.title} from saved listings` : `Save ${item.title}`}
      title={saved ? "Saved" : "Save"}
      onClick={() => onToggleSave(item.id)}
    >
      <Icon name="bookmark" className="h-[18px] w-[18px]" aria-hidden="true" />
    </button>
  );
}

function PrimaryLink({
  href,
  label,
  external,
  disabled,
}: {
  href?: string;
  label: string;
  external?: boolean;
  disabled?: boolean;
}) {
  if (disabled) {
    return (
      <span className="jv-btn jv-btn--primary is-disabled" aria-disabled="true">
        {label}
      </span>
    );
  }
  if (external && href) {
    return (
      <a href={href} {...EXTERNAL_LINK_PROPS} className="jv-btn jv-btn--primary">
        {label}
        <Icon name="arrow-up-right" className="h-4 w-4" aria-hidden="true" />
      </a>
    );
  }
  return (
    <Link href={href ?? "#"} className="jv-btn jv-btn--primary">
      {label}
      <Icon name="arrow-up-right" className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

function ApplyAction({
  item,
  closed,
  externalLabel = "Apply now",
}: {
  item: OpportunityRecord;
  closed: boolean;
  externalLabel?: string;
}) {
  const safeUrl = sanitizeExternalUrl(item.applicationUrl);
  if (item.category === "internship" && modeOf(item.applicationMode) === "javlin") {
    return <PrimaryLink href={`/apply/${item.id}`} label="Apply now" disabled={closed} />;
  }
  if (!safeUrl) {
    return (
      <PrimaryLink
        href={opportunityHref(item.id)}
        label={item.category === "research" || item.category === "competition" ? "View details" : "Apply now"}
        disabled={closed}
      />
    );
  }
  return <PrimaryLink href={safeUrl} external label={externalLabel} disabled={closed} />;
}

function RegisterAction({ item, closed }: { item: OpportunityRecord; closed: boolean }) {
  const entry = competitionRegistrationOptions(item);
  if (entry.solo || entry.createTeam) {
    return <PrimaryLink href={opportunityHref(item.id)} label="Register" disabled={closed} />;
  }
  const safeUrl = sanitizeExternalUrl(item.applicationUrl);
  if (safeUrl) return <PrimaryLink href={safeUrl} external label="Register" disabled={closed} />;
  return <PrimaryLink href={opportunityHref(item.id)} label="View details" disabled={closed} />;
}

function OrgTile({ name, variant = "sm" }: { name: string; variant?: "sm" | "md" | "lg" }) {
  return (
    <span
      className={`jv-org-tile jv-org-tile--${variant}`}
      style={{ backgroundColor: orgTint(name) }}
      aria-hidden="true"
    >
      {orgMonogram(name)}
    </span>
  );
}

function OrgLine({ name }: { name: string }) {
  return (
    <p className="jv-org-line">
      <span className="jv-org-dot" style={{ backgroundColor: orgTint(name) }} aria-hidden="true">
        {orgMonogram(name).slice(0, 1)}
      </span>
      <span className="jv-org-line__name">{name}</span>
    </p>
  );
}

function Chip({
  icon,
  children,
  tone = "neutral",
}: {
  icon?: string;
  children: ReactNode;
  tone?: "neutral" | "blue";
}) {
  return (
    <li className={`jv-chip ${tone === "blue" ? "jv-chip--blue" : ""}`}>
      {icon && <Icon name={icon} className="h-3.5 w-3.5" aria-hidden="true" />}
      <span>{children}</span>
    </li>
  );
}

function splitCourses(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/* ------------------------------------------------------------------ */
/* Internships                                                         */
/* ------------------------------------------------------------------ */

export function JavlinInternshipCard({ item, saved, onToggleSave }: SaveProps) {
  const href = opportunityHref(item.id);
  const facts = factsMap(item);
  const closed = useListingClosed(item);
  const mode = facts.get("mode");
  const location = facts.get("location");
  const duration = facts.get("duration");
  const stipend = facts.get("stipend");
  const stipendValue = stipend ? stipend.value : null;
  const openTo = splitCourses(facts.get("courses")?.value);

  return (
    <article className="jv-card jv-card--row" style={tintStyle(orgTint(item.organization))}>
      <div className="jv-card__row-a">
        <OrgTile name={item.organization} />
        <div className="jv-card__identity">
          <h2 className="jv-card__title">
            <Link href={href} className="jv-stretch">
              {item.title}
            </Link>
          </h2>
          <OrgLine name={item.organization} />
        </div>
        <div className="jv-card__actions">
          <JavlinDeadlinePill item={item} />
          <JavlinSaveButton item={item} saved={saved} onToggleSave={onToggleSave} />
          <ApplyAction item={item} closed={closed} />
        </div>
      </div>
      <div className="jv-card__strip">
        <ul className="jv-chips" aria-label="Role details">
          {mode && <Chip icon={mode.icon}>{mode.value}</Chip>}
          {location && <Chip icon={location.icon}>{location.value}</Chip>}
          {duration && <Chip icon={duration.icon}>{duration.value}</Chip>}
          {stipendValue && <Chip icon={stipend?.icon ?? "wallet"} tone="blue">{stipendValue}</Chip>}
        </ul>
        <div className="jv-open-to">
          <span className="jv-open-to__label">Open to</span>
          {openTo.length > 0 ? (
            <ul className="jv-open-to__tags">
              {openTo.map((course) => (
                <li key={course} className="jv-tag-soft">
                  {course}
                </li>
              ))}
            </ul>
          ) : (
            <span className="jv-open-to__none">Not stated</span>
          )}
        </div>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Research                                                            */
/* ------------------------------------------------------------------ */

export function JavlinResearchCard({ item, saved, onToggleSave }: SaveProps) {
  const href = opportunityHref(item.id);
  const facts = factsMap(item);
  const closed = useListingClosed(item);
  const field = facts.get("field");
  const location = facts.get("location");
  const duration = facts.get("duration");
  const rewards = facts.get("rewards");
  const mode = facts.get("mode");

  return (
    <article className="jv-card jv-card--research" style={tintStyle(orgTint(item.organization))}>
      <div className="jv-card__row-a">
        <OrgTile name={item.organization} variant="lg" />
        <div className="jv-card__identity">
          <h2 className="jv-card__title">
            <Link href={href} className="jv-stretch">
              {item.title}
            </Link>
          </h2>
          <OrgLine name={item.organization} />
          <ul className="jv-chips jv-chips--tight" aria-label="Research details">
            {field && <Chip tone="blue">{field.value}</Chip>}
            {location && <Chip icon={location.icon}>{location.value}</Chip>}
            {mode && <Chip icon={mode.icon}>{mode.value}</Chip>}
          </ul>
        </div>
        <div className="jv-card__actions jv-card__actions--stack">
          <JavlinDeadlinePill item={item} withClock={false} className="jv-pill--block" />
          <ApplyAction item={item} closed={closed} />
          <JavlinSaveButton item={item} saved={saved} onToggleSave={onToggleSave} />
        </div>
      </div>
      <div className="jv-facts-row">
        <div className="jv-fact">
          <span className="jv-fact__label">Duration</span>
          <span className="jv-fact__value">{statedOr(duration?.value)}</span>
        </div>
        <div className="jv-fact">
          <span className="jv-fact__label">Reward</span>
          <span className="jv-fact__value">{statedOr(rewards?.value)}</span>
        </div>
        <div className="jv-fact">
          <span className="jv-fact__label">Location</span>
          <span className="jv-fact__value">{statedOr(location?.value)}</span>
        </div>
        <Link href={href} className="jv-link jv-fact__link">
          Full details
        </Link>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Certifications                                                      */
/* ------------------------------------------------------------------ */

export function JavlinCertificationCard({ item, saved, onToggleSave }: SaveProps) {
  const href = opportunityHref(item.id);
  const closed = useListingClosed(item);
  const mode = item.mode?.trim();
  const hasCost = typeof item.stipend === "string" ? item.stipend.trim().length > 0 : item.stipend !== null && item.stipend !== undefined;
  const cost = hasCost ? formatCompensation(item.stipend) : "Not stated";

  return (
    <article className="jv-cert-card" style={tintStyle(orgTint(item.organization))}>
      <div className="jv-cert-card__media">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={`${item.organization} logo`}
            loading="lazy"
            decoding="async"
            className="jv-cert-card__image"
          />
        ) : (
          <span className="jv-cert-card__monogram" aria-hidden="true">
            {orgMonogram(item.organization)}
          </span>
        )}
      </div>
      <div className="jv-cert-card__body">
        <span className="jv-tag">Professional certificate</span>
        <h2 className="jv-card__title jv-cert-card__title">
          <Link href={href} className="jv-stretch">
            {item.title}
          </Link>
        </h2>
        <OrgLine name={item.organization} />
        <dl className="jv-cert-facts">
          <div>
            <dt>Mode</dt>
            <dd>{statedOr(mode)}</dd>
          </div>
          <div>
            <dt>Cost</dt>
            <dd>{cost}</dd>
          </div>
        </dl>
        <div className="jv-cert-card__actions">
          <PrimaryLink href={href} label="View details" disabled={closed} />
          <JavlinSaveButton item={item} saved={saved} onToggleSave={onToggleSave} />
        </div>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Competitions                                                        */
/* ------------------------------------------------------------------ */

export function JavlinCompetitionCard({ item, saved, onToggleSave }: SaveProps) {
  const href = opportunityHref(item.id);
  const facts = factsMap(item);
  const closed = useListingClosed(item);
  const team = facts.get("team");
  const rounds = facts.get("rounds");
  const location = facts.get("location");
  const prize = facts.get("prize");
  const rewards = facts.get("rewards");
  const participation = team ? team.value.replace(/^Individual participation$/i, "Individual") : null;
  const teamFallback = !item.teamFormationEnabled ? teamSizeLabel(item) : null;

  return (
    <article className="jv-card jv-card--row jv-card--competition" style={tintStyle(orgTint(item.organization))}>
      <div className="jv-card__row-a">
        <Link href={href} className="jv-poster" aria-label={`Open ${item.title}`} tabIndex={-1}>
          {item.imageUrl ? (
            <img
              src={item.imageUrl}
              alt={`${item.title} poster`}
              loading="lazy"
              decoding="async"
              className="jv-poster__image"
            />
          ) : (
            <span
              className="jv-poster__fallback"
              style={{ backgroundColor: orgTint(item.organization) }}
              aria-hidden="true"
            >
              {orgMonogram(item.organization)}
            </span>
          )}
        </Link>
        <div className="jv-card__identity">
          <h2 className="jv-card__title">
            <Link href={href} className="jv-stretch">
              {item.title}
            </Link>
          </h2>
          <OrgLine name={item.organization} />
        </div>
        <div className="jv-card__actions">
          <JavlinDeadlinePill item={item} />
          <JavlinSaveButton item={item} saved={saved} onToggleSave={onToggleSave} />
          <RegisterAction item={item} closed={closed} />
        </div>
      </div>
      <div className="jv-card__strip">
        <ul className="jv-chips" aria-label="Competition details">
          {(participation ?? teamFallback) && (
            <Chip icon="users">{participation ?? teamFallback}</Chip>
          )}
          {rounds && <Chip icon="flag">{rounds.value}</Chip>}
          {location && <Chip icon={location.icon}>{location.value}</Chip>}
          {prize && <Chip icon="trophy" tone="blue">{prize.value}</Chip>}
          {!prize && rewards && <Chip icon="award" tone="blue">{rewards.value}</Chip>}
        </ul>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Dashed call-to-action cards                                         */
/* ------------------------------------------------------------------ */

export function JavlinListCard({
  title,
  subtitle,
  label,
}: {
  title: string;
  subtitle: string;
  label: string;
}) {
  return (
    <aside className="jv-dashed-card" aria-label={title}>
      <p className="jv-dashed-card__title">{title}</p>
      <p className="jv-dashed-card__subtitle">{subtitle}</p>
      <a href={ORGANIZER_FORM_URL} {...EXTERNAL_LINK_PROPS} className="jv-btn jv-btn--ghost">
        {label}
        <Icon name="arrow-up-right" className="h-4 w-4" aria-hidden="true" />
      </a>
    </aside>
  );
}

export function JavlinHostRow() {
  return (
    <aside className="jv-dashed-row" aria-label="Hosting a competition?">
      <div>
        <p className="jv-dashed-row__title">Hosting a competition?</p>
        <p className="jv-dashed-row__subtitle">Free for a limited time</p>
      </div>
      <a href={ORGANIZER_FORM_URL} {...EXTERNAL_LINK_PROPS} className="jv-btn jv-btn--ghost">
        List it
        <Icon name="arrow-up-right" className="h-4 w-4" aria-hidden="true" />
      </a>
    </aside>
  );
}
