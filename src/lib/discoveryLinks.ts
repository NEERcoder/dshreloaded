export const campusLinks = [
  { href: "/colleges", label: "Colleges", icon: "building", terms: "campus directory university" },
  { href: "/college-videos", label: "College videos", icon: "play", terms: "campus tour reels" },
  { href: "/college-reviews", label: "College reviews", icon: "review", terms: "student ratings" },
  { href: "/mentors", label: "Meet mentors", icon: "mentor", terms: "guidance alumni" },
];

export const sections = [
  { href: "/opportunities/internships", label: "Internships", icon: "briefcase", terms: "jobs work stipend" },
  { href: "/opportunities/competitions", label: "Competitions", icon: "trophy", terms: "prizes contests" },
  { href: "/opportunities/certifications", label: "Certifications", icon: "award", terms: "courses certificates" },
  { href: "/opportunities/research", label: "Research", icon: "flask", terms: "labs papers" },
  { href: "/events", label: "Events", icon: "calendar", terms: "fests workshops" },
  { href: "/hackathons", label: "Hackathons", icon: "code", terms: "hack challenges" },
  { href: "/crew", label: "Find a team", icon: "handshake", terms: "crew teammates" },
  { href: "/applications", label: "My applications", icon: "book", terms: "applied status" },
  { href: "/assessments", label: "Assessments", icon: "checklist", terms: "tests quiz results interview" },
  { href: "/circle", label: "Circle", icon: "users", terms: "people connect students friends" },
  { href: "/pulse", label: "Pulse", icon: "pulse", terms: "news updates" },
  { href: "/explore", label: "Campus guide", icon: "compass", terms: "directory overview universities" },
  ...campusLinks,
];

export function matchingSections(search: string) {
  const words = search.trim().toLowerCase().split(/\s+/);
  return sections.filter(item => {
    const text = (item.label + " " + item.terms).toLowerCase();
    return words.every(word => text.includes(word));
  });
}
