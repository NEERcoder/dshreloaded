import Icon from "../components/Icon";
import OpportunityDetail from "../components/opportunities/OpportunityDetail";
import PageShell from "../components/PageShell";
import { Link } from "../lib/router";

export default function OpportunityDetailPage({ opportunityId }: { opportunityId: string }) {
  return (
    <PageShell
      title="Opportunity | JAVLIN"
      description="Full details, eligibility and application link for this verified opportunity."
      backgroundPreset="opportunities"
    >
      <div className="container-px max-w-[62rem] mx-auto py-5 sm:py-7">
        <Link
          href="/opportunities/internships"
          className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-brand-blue hover:underline"
        >
          <Icon name="arrow-left" className="h-4 w-4" />
          Back to internships
        </Link>

        <div className="mt-4 card overflow-hidden">
          <OpportunityDetail opportunityId={opportunityId} />
        </div>
      </div>
    </PageShell>
  );
}
