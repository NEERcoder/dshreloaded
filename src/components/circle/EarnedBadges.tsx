import { useState } from "react";
import PackIcon from "../ui/Icon";
import Icon from "../Icon";
import type { BadgeRecord } from "../../lib/badges";

export function EarnedBadgesSection({ badges }: { badges: readonly BadgeRecord[] }) {
  const [expanded,setExpanded] = useState(false);
  if (!badges.length) return null;
  const extra = badges.length - 2;
  return <section className="student-section student-awards" aria-labelledby="public-badges-title">
    <div className="awards-heading">
      <h2 id="public-badges-title">Badges</h2>
      {extra > 0 && <button type="button" aria-expanded={expanded} aria-controls="earned-badges"
        aria-label={expanded ? "Show fewer badges" : "Show "+extra+" more badges"}
        onClick={()=>setExpanded(!expanded)}>
        {expanded ? "Show fewer" : "+"+extra}<Icon name="chevron-down" />
      </button>}
    </div>
    <ul id="earned-badges">
      {(expanded ? badges : badges.slice(0,2)).map(badge=><li key={badge.id}>
        {badge.imageUrl ?
          <img alt="" width={32} height={32} src={badge.imageUrl} loading="lazy" decoding="async"/> :
          <PackIcon name="achievements" size={26}/>}
        <div><strong>{badge.name}</strong>
          {badge.description && <p>{badge.description}</p>}
        </div>
      </li>)}
    </ul>
  </section>;
}
