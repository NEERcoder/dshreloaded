import {useId,useSyncExternalStore} from "react";
import {chooseUsage,subscribeChoice,usageChoice} from "../lib/usageChoice";
import {Link} from "../lib/router";
import "./usage-choice.css";

export default function UsageChoice({onPolicy=false}:{onPolicy?:boolean}) {
  const choice=useSyncExternalStore(subscribeChoice,usageChoice);
  const id=useId();
  const message={
    unset:"Off until you allow it.",
    allow:"On for this browser. You can decline at any time.",
    decline:"Off for this browser.",
    unavailable:"Off for this visit. Your browser couldn’t save the choice. Clear site data to remove any earlier choice."
  }[choice];
  return <section className="usage-choice" aria-labelledby={id}>
    <h2 id={id}>Optional analytics</h2>
    <p>Allow Google Analytics to count public section visits and successful event registrations.
      You can use every feature either way. {!onPolicy && <Link href="/privacy">Privacy details</Link>}</p>
    <div role="group" aria-label="Optional analytics">
      <button type="button" aria-pressed={choice==="decline"} onClick={()=>chooseUsage("decline")}>Decline</button>
      <button type="button" aria-pressed={choice==="allow"} onClick={()=>chooseUsage("allow")}>Allow analytics</button>
    </div>
    <p role="status">{message}</p>
  </section>;
}
