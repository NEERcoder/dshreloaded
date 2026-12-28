export const campusLinks = [
  { href: "/colleges", label: "Colleges", icon: "building", terms: "campus directory university" },
  { href: "/college-videos", label: "College videos", icon: "play", terms: "campus tour reels" },
  { href: "/college-reviews", label: "College reviews", icon: "review", terms: "student ratings" },
  { href: "/mentors", label: "Meet mentors", icon: "mentor", terms: "guidance alumni" },
];

export const sections = [
  { href: "/opportunities/internships", label: "Internships", icon: "briefcase", terms: "jobs work stipend internship platform placement" },
  { href: "/opportunities/competitions", label: "Competitions", icon: "trophy", terms: "prizes contests competition platform" },
  { href: "/opportunities/certifications", label: "Certifications", icon: "award", terms: "courses certificates" },
  { href: "/opportunities/research", label: "Research", icon: "flask", terms: "labs papers" },
  { href: "/events", label: "Events", icon: "calendar", terms: "fests workshops" },
  { href: "/hackathons", label: "Hackathons", icon: "code", terms: "hack challenges" },
  { href: "/crew", label: "Find a team", icon: "handshake", terms: "crew teammates" },
  { href: "/applications", label: "My applications", icon: "book", terms: "applied status" },
  { href: "/assessments", label: "Assessments", icon: "checklist", terms: "tests quiz results interview" },
  { href: "/circle", label: "Circle", icon: "users", terms: "people connect students friends" },
  { href: "/pulse", label: "Pulse", icon: "pulse", terms: "news updates" },
  { href: "/explore", label: "College directory", icon: "compass", terms: "directory overview universities" },
  ...campusLinks,
];

export const exploreLinks = [
  { href:"/explore", label:"College directory", icon:"building" },
  ...["/opportunities/internships","/opportunities/certifications","/opportunities/competitions",
    "/opportunities/research","/events"].map(href=>sections.find(link=>link.href===href)!),
];

const pages = [
  { href:"/dashboard", label:"Dashboard", icon:"grid", terms:"profile saved skills work experience achievements records my teams registrations" },
  { href:"/circle/connections", label:"Connections", icon:"users", terms:"manage requests friends" },
  { href:"/notifications", label:"Notifications", icon:"bell", terms:"alerts inbox messages" },
  { href:"/resumes", label:"Resumes", icon:"book", terms:"resume cv builder" },
  { href:"/settings", label:"Settings", icon:"settings", terms:"account edit profile preferences" },
  { href:"/join", label:"Join JAVLIN", icon:"briefcase", terms:"careers openings" },
  { href:"/login", label:"Sign in", icon:"user", terms:"login log in" },
  { href:"/signup", label:"Sign up", icon:"user", terms:"register signup create account" },
  { href:"/terms", label:"Terms", icon:"book", terms:"conditions" },
  { href:"/privacy", label:"Privacy policy", icon:"book", terms:"personal data" },
];

export const searchKey = (value:string) => value.normalize("NFKD").toLowerCase()
  .replace(/[\u0300-\u036f’']/g,"").replace(/[^\p{L}\p{M}\p{N}]+/gu," ").trim();
export function searchWords(value:string) {
  return searchKey(value).split(" ").filter(Boolean).map(word=>
    word === "iternship" ? "internship" : ["compeittions","competitions"].includes(word) ? "competition" :
    ["internships","certifications","events","mentors","videos","reviews","colleges","students"].includes(word)
      ? word.slice(0,-1) : word);
}
export function matchingSections(search: string) {
  if(!search.trim()) return sections;
  const words = searchWords(search).filter(word=>word!=="javlin");
  if(!words.length) return [];
  return [...sections,...pages].filter(item => {
    const text = searchKey(item.label + " " + item.terms);
    return words.every(word => text.includes(word));
  });
}
