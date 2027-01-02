// Coarse public sections only. Never interpolate a route, identifier, query,
// document title or free-form label into an analytics payload.
const sections=new Map([
  ["/","home"], ["/events","events"], ["/pulse","pulse"],
  ["/colleges","colleges"], ["/explore","colleges"], ["/college-videos","college-videos"],
  ["/college-reviews","college-reviews"], ["/mentors","mentors"], ["/hackathons","hackathons"],
  ["/opportunities/internships","internships"], ["/opportunities/competitions","competitions"],
  ["/opportunities/research","research"], ["/opportunities/certifications","certifications"],
]);

// The router maps a valid event/story detail to its section before this call.
export function publicSection(path:string) {
  return sections.get(path) ?? null;
}
