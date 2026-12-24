import Icon from "../Icon";
import { Link } from "../../lib/router";
import { CATEGORY_BADGE } from "../opportunities/OpportunityCard";
import PosterFrame from "../opportunities/PosterFrame";
import DeadlinePill from "../opportunities/DeadlinePill";
import RewardPill from "../opportunities/RewardPill";
import { opportunityHref } from "../../lib/opportunityRoute";
import { listingFacts } from "../../lib/opportunityFacts";
import type { OpportunityRecord } from "../../lib/dataAccess";

type CompactOpportunityCardProps = {
  item: OpportunityRecord;
  isNew?: boolean;
  imageForward?: boolean;
};

export default function CompactOpportunityCard({
  item,
  isNew,
  imageForward = false,
}: CompactOpportunityCardProps) {
  const cardFacts = listingFacts(item);
  const money = cardFacts
    .filter((fact) => fact.tone)
    .slice(0, 2);

  return (
    <Link
      href={opportunityHref(item.id)}
      data-cursor="view"
      className={`glass-card card-interactive group flex snap-start flex-col overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue ${
        imageForward ? "homepage-opportunity-card" : "min-w-[78%] p-4 sm:min-w-0 sm:p-5"
      }`}
    >
      {imageForward && (
        <PosterFrame
          item={item}
          ratio="9 / 16"
          className="homepage-opportunity-card__poster-frame shrink-0"
        />
      )}
      <div className={imageForward ? "flex flex-1 flex-col p-4" : "flex flex-1 flex-col"}>
        <div className="flex items-center justify-between gap-2">
          <span
            className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${
              CATEGORY_BADGE[item.category] ?? "bg-surface-soft text-ink-600"
            }`}
          >
            {item.category}
          </span>
          <div className="flex items-center gap-1.5">
            {item.teamFormationEnabled && (
              <span className="rounded-full bg-brand-blue-soft px-2 py-0.5 text-[11px] font-bold text-brand-blue">
                Teams
              </span>
            )}
            {isNew && (
              <span className="rounded-full bg-brand-red-soft px-2 py-0.5 text-[11px] font-bold text-brand-red-ink">
                New
              </span>
            )}
          </div>
        </div>
        <p className="mt-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-ink-500 sm:mt-3">
          {item.organization}
        </p>
        <h3 className="mt-1 line-clamp-2 text-[15px] font-extrabold leading-[1.35] text-ink-900 transition-colors group-hover:text-brand-blue">
          {item.title}
        </h3>
        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4">
          {item.mode && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-500">
              <Icon name="monitor" className="h-3.5 w-3.5" />
              {item.mode}
            </span>
          )}
          {money.map((fact) => (
            <RewardPill key={fact.key} tone={fact.tone!} value={fact.value} />
          ))}
          <DeadlinePill opportunity={item} />
        </div>
      </div>
    </Link>
  );
}
