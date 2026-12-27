import CompactOpportunityCard from "./CompactOpportunityCard";
import type { OpportunityRecord } from "../../lib/dataAccess";

/** Manual scroll keeps the selected opportunity in place. */
export default function OpportunityCarousel({ items }: { items: OpportunityRecord[] }) {
  return (
    <div aria-label="Opportunities">
      <div
        className="h-scroll no-scrollbar flex snap-x snap-proximity gap-3 overflow-x-auto overflow-y-hidden pb-1 sm:gap-4"
      >
        {items.map((item) => (
          <CompactOpportunityCard key={item.id} item={item} imageForward />
        ))}
      </div>
    </div>
  );
}
