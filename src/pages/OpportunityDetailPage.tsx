
import OpportunityDetail from "../components/opportunities/OpportunityDetail";
import PageShell from "../components/PageShell";
import "./opportunity.css";

export default function OpportunityDetailPage({ opportunityId }: { opportunityId: string }) {
  return (
    <PageShell
      title="Opportunity | JAVLIN"
      description="Full details, eligibility and application link for this verified opportunity."
      backgroundPreset="opportunities"
    >
      <OpportunityDetail key={opportunityId} opportunityId={opportunityId} />
    </PageShell>
  );
}
