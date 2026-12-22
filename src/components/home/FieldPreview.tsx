import { useEffect, useState } from "react";
import SectionHeader from "./SectionHeader";
import { categoryById } from "../../lib/categories";
import OpportunityCarousel from "./OpportunityCarousel";
import EmptyState from "./EmptyState";
import CardRowSkeleton from "./CardRowSkeleton";
import { getOpportunities, type OpportunityRecord } from "../../lib/dataAccess";

export default function FieldPreview() {
  const [items, setItems] = useState<OpportunityRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getOpportunities("competition").then((result) => {
      if (cancelled) return;
      setItems(result.data.slice(0, 4));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section id="field" className="band pillar-field tone-dark scroll-mt-24">
      <div className="container-px py-5 sm:py-6 lg:py-8">
        <SectionHeader
          eyebrow="FIELD"
          title="Case competitions, hackathons, contests"
          description="Put your skills to the test."
          viewAllHref="/field"
          viewAllLabel="Explore FIELD"
          iconSrc={categoryById("field")?.iconSrc}
        />
        <div className="mt-4">
          {loading ? (
            <CardRowSkeleton />
          ) : items.length === 0 ? (
            <EmptyState
              icon="trophy"
              title="No challenges live right now"
              description="New competitions appear here as they open."
            />
          ) : (
            <OpportunityCarousel items={items} />
          )}
        </div>
      </div>
    </section>
  );
}
