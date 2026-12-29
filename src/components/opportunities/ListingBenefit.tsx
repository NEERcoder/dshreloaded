import type { ListingFact } from "../../lib/opportunityFacts";
import Icon from "../Icon";

/** Use the original amount and period, without inferring pay from benefits or fees. */
export default function ListingBenefit({ fact }: { fact?: ListingFact }) {
  if (!fact) return null;
  const cash = fact.key === "prize";
  const paid = fact.tone === "pay" && /[1-9]/.test(fact.value);
  return (
    <span className={`listing-benefit${cash ? " is-prize" : paid ? " is-paid" : ""}`}>
      <Icon name={cash||paid?"banknote":fact.icon} className="h-4 w-4 shrink-0" />
      <span><small>{fact.label}</small><strong>{fact.value}</strong></span>
    </span>
  );
}
