import { type CSSProperties, FormEvent, useState } from "react";
import { Link } from "../../lib/router";
import Icon from "../Icon";
import PackIcon from "../ui/Icon";
import FeaturedOpportunityTicker from "../FeaturedOpportunityTicker";
import HomePeoplePreview from "./HomePeoplePreview";
import HomePulsePreview from "./HomePulsePreview";
import { useSectionSearch } from "../../context/SectionSearchContext";

const BROWSE_CATEGORIES = [
  { label: "Internships", description: "Paid and unpaid roles", href: "/opportunities/internships", pack: "internships", tone: "blue" },
  { label: "Certifications", description: "Skills that get noticed", href: "/opportunities/certifications", pack: "certifications", tone: "orange" },
  { label: "Competitions", description: "Solo and team", href: "/opportunities/competitions", pack: "competitions", tone: "navy" },
  { label: "Research", description: "Work with professors", href: "/opportunities/research", pack: "research", tone: "blue" },
  { label: "Events", description: "Hackathons and more", href: "/events", pack: "events", tone: "orange" },
  { label: "Circle", description: "Meet other students", href: "/circle", pack: "circle", tone: "navy" },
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
            <h2 id="browse-by-type">Browse by type</h2>
          </div>
          <div className="home-overview__browse-grid">
            {BROWSE_CATEGORIES.map((category, index) => (
              <Link
                key={category.label}
                href={category.href}
                className={`home-overview__browse-card home-overview__browse-card--${category.tone}`}
                style={{ "--browse-index": index } as CSSProperties}
              >
                <span className="home-overview__browse-icon">
                  <PackIcon name={category.pack} filled size={20} className="home-overview__browse-glyph" />
                </span>
                <span className="home-overview__browse-copy">
                  <span className="home-overview__browse-title">{category.label}</span>
                  <span className="home-overview__browse-description">{category.description}</span>
                </span>
                <Icon name="arrow" className="home-overview__browse-arrow h-4 w-4 shrink-0" />
              </Link>
            ))}
          </div>

          <nav className="home-overview__quick-actions" aria-label="Quick actions">
            <Link href="/dashboard"><Icon name="grid" className="h-4 w-4" />Dashboard</Link>
            <Link href="/opportunities"><Icon name="briefcase" className="h-4 w-4" />All opportunities</Link>
            <Link href="/applications"><Icon name="book" className="h-4 w-4" />My applications</Link>
          </nav>
        </section>

        <div className="home-overview__lower">
          <div className="home-overview__people-column">
            <HomePeoplePreview />
            <aside className="home-overview__crew">
              <div>
                <h2>Looking for teammates?</h2>
                <p>Find teammates for your next competition.</p>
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
