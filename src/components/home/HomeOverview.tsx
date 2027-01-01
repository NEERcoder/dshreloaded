import ExploreRail from "./ExploreRail";
import { lazy, Suspense, useEffect } from "react";
import { usePageMeta } from "../../hooks/usePageMeta";
import { matchingSections } from "../../lib/discoveryLinks";
import { Link } from "../../lib/router";
import Icon from "../Icon";
import FeaturedOpportunityTicker from "../FeaturedOpportunityTicker";
import HomePulsePreview from "./HomePulsePreview";
import { useSectionSearch } from "../../context/SectionSearchContext";

const MoreSearchResults = lazy(()=>import("./MoreSearchResults"));
export default function HomeOverview() {
  usePageMeta({});
  const [searchTerm, setSearchTerm] = useSectionSearch("Search all of JAVLIN");
  const searching = !!searchTerm.trim();
  useEffect(()=>{
    if(searching && matchMedia("(max-width:767px)").matches) window.scrollTo({top:0,behavior:"instant"});
  },[searching]);
  const matches = matchingSections(searchTerm);
  const listings = <FeaturedOpportunityTicker key="listings" searchTerm={searchTerm} />;
  const browse = (
    <section className={"home-overview__section home-overview__browse" + (!matches.length ? " no-sections" : "")} aria-labelledby="browse-by-type">
      <div className="home-overview__section-heading">
        <h2 id="browse-by-type">{!searching ? "Explore" : matches.length ? "Matching sections" : "Search sections"}</h2>
        <label className="topic-search">
          <Icon name="search" />
          <input aria-label="Search all of JAVLIN" type="search" value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)} placeholder="Search all of JAVLIN" />
        </label>
      </div>
      {!searching ? <ExploreRail/> : matches.length > 0 && <nav className="topic-links" aria-labelledby="browse-by-type">
        {matches.map(({href,label,icon}) => (
          <Link key={href} href={href}>
            <Icon name={icon} />
            <span className={href === "/pulse" ? "pulse-name" : undefined}>{label}</span>
          </Link>
        ))}
      </nav>}
    </section>
  );

  return (
    <div className="home-overview">
      <div className="home-overview__inner">
        <div className={searching ? "home-finder is-searching" : "home-finder"}>
          {!searching && listings}
          {browse}
          {searching && <Suspense fallback={null}><MoreSearchResults query={searchTerm}/></Suspense>}
          {searching && listings}
        </div>

        {!searching && <div className="home-overview__lower">
          <HomePulsePreview />
        </div>}
        <Link className="home-privacy" href="/privacy">Privacy &amp; analytics</Link>
      </div>
    </div>
  );
}
