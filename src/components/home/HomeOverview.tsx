import { FormEvent, useState } from "react";
import { Link } from "../../lib/router";
import Icon from "../Icon";
import PackIcon from "../ui/Icon";
import FeaturedOpportunityTicker from "../FeaturedOpportunityTicker";
import HomePeoplePreview from "./HomePeoplePreview";
import HomePulsePreview from "./HomePulsePreview";
import { useSectionSearch } from "../../context/SectionSearchContext";

const BROWSE_CATEGORIES = [
  { label: "Internships", description: "Compare openings", href: "/opportunities/internships", pack: "internships" },
  { label: "Competitions", description: "Solo or team entries", href: "/opportunities/competitions", pack: "competitions" },
  { label: "Certifications", description: "Build skills", href: "/opportunities/certifications", pack: "certifications" },
  { label: "Research", description: "Join a lab", href: "/opportunities/research", pack: "research" },
  { label: "Events", description: "Campus events", href: "/events", pack: "events" },
  { label: "Circle", description: "Meet students", href: "/circle", pack: "circle" },
] as const;

export default function HomeOverview() {
  // The shared section bar owns this query on phones; the desktop form below
  // keeps its type-then-submit behaviour against the same state.
  const [searchTerm, setSearchTerm] = useSectionSearch("Search internships, certifications...");
  const [searchInput, setSearchInput] = useState("");

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearchTerm(searchInput.trim());
  }

  function clearSearch() {
    setSearchInput("");
    setSearchTerm("");
  }

  return (
    <div className="home-overview">
      <div className="home-overview__inner">
        <form className="home-overview__search jv-hide-mobile" role="search" onSubmit={submitSearch}>
          <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search internships, certifications..."
            aria-label="Search opportunities"
          />
          {searchInput && (
            <button type="button" onClick={clearSearch} aria-label="Clear opportunity search">
              <Icon name="close" className="h-4 w-4" />
            </button>
          )}
        </form>

        <FeaturedOpportunityTicker searchTerm={searchTerm} />

        <section className="home-overview__section home-overview__browse" aria-labelledby="browse-by-type">
          <div className="home-overview__section-heading">
            <h2 id="browse-by-type">Explore opportunities</h2>
          </div>
          <nav className="topic-links" aria-labelledby="browse-by-type">
            {BROWSE_CATEGORIES.map((category, index) => (
              <Link key={category.href} href={category.href} className={index < 2 ? "topic-primary" : undefined}>
                <PackIcon name={category.pack} size={22} />
                <span>{category.label}{index < 2 && <small>{category.description}</small>}</span>
              </Link>
            ))}
          </nav>

          <nav className="home-overview__quick-actions" aria-label="Quick actions">
            <Link href="/explore"><Icon name="building" className="h-4 w-4" />Colleges</Link>
            <Link href="/college-reviews"><Icon name="star" className="h-4 w-4" />Reviews</Link>
            <Link href="/applications"><Icon name="book" className="h-4 w-4" />Applications</Link>
          </nav>
        </section>

        <div className="home-overview__lower">
          <div className="home-overview__people-column">
            <HomePeoplePreview />
            <aside className="home-overview__crew">
              <div>
                <h2>Looking for teammates?</h2>
                <p>Join an open team or invite classmates.</p>
              </div>
              <Link href="/crew" className="home-overview__crew-link">
                Find teams <Icon name="arrow" className="h-4 w-4" />
              </Link>
            </aside>
          </div>
          <HomePulsePreview />
        </div>
      </div>
    </div>
  );
}
