import { progressLabel, type Progress } from "../../lib/competitionProgress";
import TiltCard from "../TiltCard";
import Icon from "../Icon";
import OrganizationMark from "../OrganizationMark";
import DeadlineProgress from "../DeadlineProgress";
import PosterFrame from "./PosterFrame";
import { Link } from "../../lib/router";
import { sanitizeExternalUrl } from "../../lib/urlSafety";
import { opportunityHref } from "../../lib/opportunityRoute";
import { CategoryGlyph } from "../FeatureIcon";
import { listingFacts } from "../../lib/opportunityFacts";
import RewardPill from "./RewardPill";
import type { OpportunityRecord } from "../../lib/dataAccess";
import { modeOf } from "../../lib/applications/mode";

export const CATEGORY_BADGE: Record<string, string> = {
  internship: "bg-brand-blue-soft text-brand-blue",
  competition: "bg-brand-red-soft text-brand-red-ink",
  research: "bg-brand-blue-soft text-brand-blue",
  certification: "bg-brand-blue-soft text-brand-blue",
  job: "bg-brand-blue-soft text-brand-blue",
  fellowship: "bg-brand-red-soft text-brand-red-ink",
  scholarship: "bg-brand-red-soft text-brand-red-ink",
};

/**
 * The scanning unit of every opportunity feed. It shows what a listing *is* —
 * title, organiser, and the five facts most likely to decide whether to open it —
 * and leaves the description, eligibility and application detail to
 * `OpportunityDetail`. Which five, and what each is called, comes from
 * `lib/opportunityFacts`, so a card and its detail page cannot disagree.
 */
export default function OpportunityCard({ item, progress }: { item: OpportunityRecord; progress?: Progress }) {
  const safeUrl = sanitizeExternalUrl(item.applicationUrl);
  const isTeamCompetition = item.category === "competition" && item.teamFormationEnabled;
  const isJavlinApplication = item.category === "internship" && modeOf(item.applicationMode) === "javlin";
  const href = opportunityHref(item.id);
  /* A feed row carries five facts. Money is the thing a student is actually
     comparing across cards, so it never gets pushed off the end: when a money
     fact sits past the cut, it takes the last quiet chip's place. */
  const facts = (() => {
    const all = listingFacts(item);
    const shown = all.slice(0, 5);
    if (shown.length < 5) return shown;
    const dropped = all.slice(5).find((fact) => fact.tone);
    if (!dropped) return shown;
    const quiet = [...shown].reverse().findIndex((fact) => !fact.tone);
    if (quiet < 0) return shown;
    shown[shown.length - 1 - quiet] = dropped;
    return shown;
  })();

  return (
    <TiltCard className="h-full">
      <article
        data-cursor="view"
        className="card card-interactive h-full flex flex-col overflow-hidden border-surface-border bg-white"
      >
        {/* Poster */}
        {item.imageUrl ? (
          <Link href={href} className="block w-full overflow-hidden bg-surface-soft">
            <PosterFrame item={item} />
          </Link>
        ) : null}

        <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider ${CATEGORY_BADGE[item.category] ?? "bg-surface-soft text-ink-600"}`}>
                <CategoryGlyph category={item.category} className="h-3.5 w-3.5" />
                {item.category}
              </span>
              <div className="flex items-center gap-1.5">
                {isTeamCompetition && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-blue-soft px-2 py-0.5 text-[11px] font-bold text-brand-blue">
                    <Icon name="users" className="h-3 w-3" />
                    Teams
                  </span>
                )}
                {item.featured && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-red-soft px-2.5 py-0.5 text-[11px] font-bold text-brand-red-ink">
                    <Icon name="star" className="h-3 w-3" fill="currentColor" />
                    Featured
                  </span>
                )}
              </div>
            </div>
            <p className="mt-3 flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.08em] text-ink-500">
              <OrganizationMark name={item.organization} logo={item.organizationLogoUrl} className="h-6 w-6 rounded-md" />
              {item.organization}
            </p>
            <Link
              href={href}
              className="mt-1 block min-h-[42px] w-full line-clamp-2 text-[16px] font-extrabold leading-[1.35] text-ink-900 transition-colors hover:text-brand-blue"
            >
              {item.title}
            </Link>

            {/* What a student scans for. The description, eligibility and everything
                else live on the detail view — a feed of prose cards is not skimmable,
                and this mirrors the homepage's compact card. Values are the record's
                own text, never a guess, and each token is read by its icon (the same
                icon set the detail page already uses for these fields). */}
            {facts.length > 0 && (
              <ul className="mt-3 grid grid-cols-2 gap-1.5">
                {facts.map((fact) =>
                  fact.tone ? (
                    <RewardPill key={fact.key} as="li" tone={fact.tone} value={fact.value} />
                  ) : (
                    <li key={fact.key} className="fact-token min-w-0">
                      <Icon name={fact.icon} className="h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0 truncate">{fact.value}</span>
                    </li>
                  )
                )}
              </ul>
            )}
          </div>

          <div className="mt-4 pt-4 border-t border-surface-border sm:mt-6">
            <DeadlineProgress deadline={item.deadline} deadlineAt={item.deadlineAt} createdAt={item.createdAt} />
            <div className="mt-3 flex gap-2 sm:mt-4">
              <Link
                href={href}
                data-progress={progress} className={progress ? "jv-status flex-1" : "btn-ghost flex-1 justify-center text-[13px] font-bold"}
              >
                {progress ? progressLabel[progress] : isTeamCompetition ? "Register & view details" : "Details"}
              </Link>
              {isJavlinApplication && (
                <Link
                  href={`/apply/${item.id}`}
                  className="btn-outline-blue flex-1 justify-center text-[13px] font-bold"
                >
                  Apply
                </Link>
              )}
              {safeUrl && !isJavlinApplication && !isTeamCompetition && (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-outline-blue flex-1 justify-center text-[13px] font-bold"
                >
                  Apply <Icon name="external" className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>
        </div>
      </article>
    </TiltCard>
  );
}
