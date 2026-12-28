import { useState } from "react";
import OpportunityDetail from "../components/opportunities/OpportunityDetail";
import PageShell from "../components/PageShell";
import { canonicalUrl, opportunityMeta } from "../lib/seo";
import type { OpportunityRecord } from "../lib/dataAccess";
import "./opportunity.css";

export default function OpportunityDetailPage({ opportunityId }: { opportunityId: string }) {
  const [listing, setListing] = useState<OpportunityRecord | null>();
  const meta = listing ? opportunityMeta(listing) : { title:"Opportunity | JAVLIN",description:"Eligibility, application information and key dates." };
  return (
    <PageShell
      {...meta}
      noIndex={listing===null || (listing && listing.status!=="published")}
      image={listing?.imageUrl}
      schema={listing ? {"@context":"https://schema.org","@type":"WebPage",name:meta.title,
        description:meta.description,url:canonicalUrl("/opportunities/"+opportunityId)} : undefined}
      backgroundPreset="opportunities"
    >
      <OpportunityDetail key={opportunityId} opportunityId={opportunityId} onLoaded={setListing} />
    </PageShell>
  );
}
