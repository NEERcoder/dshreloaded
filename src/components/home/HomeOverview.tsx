import { FormEvent, useState } from "react";
import { Link } from "../../lib/router";
import Icon from "../Icon";
import FeaturedOpportunityTicker from "../FeaturedOpportunityTicker";
import HomePeoplePreview from "./HomePeoplePreview";
import HomePulsePreview from "./HomePulsePreview";

const OPPORTUNITY_TYPES = [
  { label: "All", href: "/opportunities", icon: "grid" },
  { label: "Internships", href: "/opportunities/internships", icon: "briefcase" },
  { label: "Certifications", href: "/opportunities/certifications", icon: "award" },
  { label: "Competitions", href: "/opportunities/competitions", icon: "trophy" },
  { label: "Research", href: "/opportunities/research", icon: "flask" },
  { label: "Events", href: "/events", icon: "calendar" },
  { label: "Circle", href: "/circle", icon: "users" },
] as const;

const BROWSE_CATEGORIES = [
  { label: "Internships", description: "Paid and unpaid roles", href: "/opportunities/internships", icon: "briefcase" },
  { label: "Certifications", description: "Skills that get noticed", href: "/opportunities/certifications", icon: "award" },
  { label: "Competitions", description: "Solo and team", href: "/opportunities/competitions", icon: "trophy" },
  { label: "Research", description: "Work with professors", href: "/opportunities/research", icon: "flask" },
  { label: "Events", description: "Hackathons and more", href: "/events", icon: "calendar" },
  { label: "Circle", description: "Meet other students", href: "/circle", icon: "users" },
] as const;

export default function HomeOverview() {
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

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
        <header className="home-overview__header">
          <div className="flex items-center justify-between gap-4">
            <h1 className="home-overview__title">Home</h1>
          </div>

          <form className="home-overview__search" role="search" onSubmit={submitSearch}>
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

          <nav className="home-overview__type-nav" aria-label="Opportunity types">
            {OPPORTUNITY_TYPES.map((type, index) => (
              <Link
                key={type.label}
                href={type.href}
                aria-current={index === 0 ? "page" : undefined}
                className={`home-overview__type-link ${index === 0 ? "is-active" : ""}`}
                title={type.label}
              >
                <Icon name={type.icon} className="h-4 w-4 shrink-0" />
                <span className="max-sm:sr-only">{type.label}</span>
              </Link>
            ))}
          </nav>
        </header>

        <FeaturedOpportunityTicker searchTerm={searchTerm} />

        <section className="home-overview__section home-overview__browse" aria-labelledby="browse-by-type">
          <div className="home-overview__section-heading">
            <h2 id="browse-by-type">Browse by type</h2>
          </div>
          <div className="home-overview__browse-grid">
            {BROWSE_CATEGORIES.map((category) => (
              <Link key={category.label} href={category.href} className="home-overview__browse-card">
                <span className="home-overview__browse-icon">
                  <Icon name={category.icon} className="h-5 w-5" />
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
                <p>Find a team for your next hackathon or competition with Crew.</p>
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
