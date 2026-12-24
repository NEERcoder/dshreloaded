import CompactOpportunityCard from "./CompactOpportunityCard";
import type { OpportunityRecord } from "../../lib/dataAccess";

/** Category previews use a swipeable strip and a desktop marquee. */
export default function OpportunityCarousel({ items }: { items: OpportunityRecord[] }) {
  const count = items.length;
  const loopItems = count > 1 ? [...items, ...items] : items;
  return (
    <div aria-label="Opportunities">
      <div
        className="h-scroll no-scrollbar flex snap-x snap-proximity gap-3 overflow-x-auto overflow-y-hidden pb-1 sm:gap-4 lg:hidden"
      >
        {items.map((item) => (
          <CompactOpportunityCard key={item.id} item={item} imageForward />
        ))}
      </div>
      <div className="homepage-carousel-window hidden lg:block">
        <div className={`homepage-carousel-track ${count > 1 ? "homepage-carousel-animate" : ""}`}>
          {loopItems.map((item, i) => (
            <CompactOpportunityCard key={`${item.id}-${i}`} item={item} imageForward />
          ))}
        </div>
      </div>
    </div>
  );
}
