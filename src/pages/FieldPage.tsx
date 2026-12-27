import PageShell from "../components/PageShell";
import OpportunityBrowser from "../components/opportunities/OpportunityBrowser";

export default function FieldPage() {
  return (
    <PageShell
      title="FIELD · Competitions & Challenges | JAVLIN"
      description="Hackathons, case competitions and contests worth entering. Find the challenge that fits you."
      backgroundPreset="opportunities"
    >
      <section className="page-hero pillar-field tone-dark">
        <div className="container-px">
          <h1 className="page-title font-display mt-2">
            Student competitions
          </h1>
          <p className="page-lede mt-3 max-w-2xl">
            Compare deadlines, team sizes and prizes before you register.
          </p>
        </div>
      </section>

      <section className="container-px py-6 sm:py-8">
        <OpportunityBrowser
          categories={["competition"]}
          searchPlaceholder="Search competitions, organisers or domains…"
          emptyTitle="No competitions on the field right now"
          emptyDescription="New competitions are listed here as soon as they open. Check back soon."
          noResultsTitle="No competitions match those filters"
          noResultsDescription="Try a wider search or clear the filters."
        />
      </section>
    </PageShell>
  );
}
