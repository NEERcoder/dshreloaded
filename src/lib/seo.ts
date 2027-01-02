import { canonicalizePath } from "./javlinRoute.ts";

export const SITE_NAME = "JAVLIN";
export const SITE_URL = "https://javlin.space";
export const THEME_COLOR = "#071A33";
export const DEFAULT_TITLE = "JAVLIN | Student Internships, Competitions & College Reviews";
export const DEFAULT_DESCRIPTION =
  "Find internships and competitions for students in India. Compare college courses, campus photos and student reviews, join a team and apply on JAVLIN.";
export const SITE_LOGO_PATH = "/brand/javlin-logo.png";

export type PageMeta = {
  title: string;
  description: string;
};

export const PAGE_META: Record<string, PageMeta> = {
  "/": { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION },
  "/explore": {
    title: "College Directory in India | Courses & Reviews | JAVLIN",
    description: "Explore colleges in India by city, campus and course. View campus photos, read student reviews, watch college videos and find mentors on JAVLIN.",
  },
  "/colleges": {
    title: "Search Colleges in India by Course and City | JAVLIN",
    description: "Browse the college list by campus, academic area, college type or location. Open a college to compare programmes, campus photos and student feedback.",
  },
  "/college-reviews": {
    title: "College Reviews and Student Ratings in India | JAVLIN",
    description: "Find your college to read student reviews and ratings, or share your own experience of the courses, teachers and campus.",
  },
  "/college-videos": {
    title: "College Videos, Campus Tours & Interviews | JAVLIN",
    description: "Watch college videos, campus tours and student interviews. Search by college, subject or video title.",
  },
  "/mentors": {
    title: "Find a College Mentor by Course or Expertise | JAVLIN",
    description: "Meet student mentors on JAVLIN. Search by college, course or expertise to find someone who can answer your campus and career questions.",
  },
  "/pulse": {
    title: "Pulse | Campus News and Student Stories | JAVLIN",
    description: "Read campus news, college announcements and stories from students on JAVLIN Pulse.",
  },
  "/events": {
    title: "College Events, Workshops and Fests | JAVLIN",
    description: "Explore student events, workshops and college fests by city and format. Check dates, venues and ticket details before registering.",
  },
  "/hackathons": {
    title: "Student Hackathons and Team Challenges | JAVLIN",
    description: "Find hackathons for college students, compare challenges and team sizes, and check registration deadlines and awards.",
  },
  "/crew": {
    title: "Find Teammates for Student Competitions | JAVLIN",
    description: "Look for an open competition team, invite teammates or form a team for a student challenge on JAVLIN.",
  },
  "/join": {title:"Join the JAVLIN Team | Open Roles",description:"Explore roles with the JAVLIN team and learn how to apply."},
  "/terms": {title:"Terms and Conditions | JAVLIN",description:"Read the terms for using JAVLIN, participating in opportunities and sharing student content."},
  "/privacy": {title:"Privacy Policy | JAVLIN",description:"Review how JAVLIN uses profile details, messages, event registrations and assessment recordings. Manage optional analytics in this browser."},
  "/opportunities/internships": {
    title: "JAVLIN Internship Platform for Students in India",
    description: "Find student internships by field, location and work mode on JAVLIN. Compare stipends, eligibility, duration and deadlines before applying.",
  },
  "/opportunities/certifications": {
    title: "Certifications for Students | JAVLIN",
    description: "Find certification programmes for students, filtered by field, duration, mode and provider.",
  },
  "/opportunities/competitions": {
    title: "JAVLIN | Student Competition Platform in India",
    description: "Explore college competitions, check eligibility and prize money, find teammates and register for individual or team rounds on JAVLIN.",
  },
  "/opportunities/research": {
    title: "Research Opportunities for Students | JAVLIN",
    description: "Browse research assistantships, lab projects and fellowships open to students, by area and institution.",
  },
  "/circle": {
    title: "Circle · Student Directory | JAVLIN",
    description: "Discover students, shared interests and people building something alongside you.",
  },
};

/** Canonical path used for routing, canonical URLs and sitemap entries. */
export function normalizePath(path: string): string {
  if (!path) return "/";
  const withoutQuery = path.split(/[?#]/, 1)[0] || "/";
  const canonical = canonicalizePath(withoutQuery);
  return canonical.length > 1 ? canonical.replace(/\/+$/, "") : "/";
}

export function pageMetaForPath(path: string): PageMeta | null {
  return PAGE_META[normalizePath(path)] ?? null;
}

export function canonicalUrl(path: string, origin = SITE_URL): string {
  const normalized = normalizePath(path);
  return `${origin.replace(/\/+$/, "")}${normalized}`;
}

export function absoluteAssetUrl(assetPath: string, origin = SITE_URL): string {
  return `${origin.replace(/\/+$/, "")}/${assetPath.replace(/^\/+/, "")}`;
}

const compact = (text: string) => text.replace(/\s+/g, " ").trim();
function snippet(text: string) {
  const line = compact(text);
  return line.length <= 160 ? line : line.slice(0,157).replace(/\s+\S*$/, "").replace(/[.,:;]$/,"")+"…";
}

export function collegeMeta(college:{name:string;location:string;courses:string[];campus:string}, reviews:number):PageMeta {
  const {name,location,campus,courses}=college;
  const place = location || campus;
  const suffix = name.length > 45 ? " | JAVLIN" : name.length > 31 ? " Reviews | JAVLIN" : " Courses & Reviews | JAVLIN";
  return {
    title: name + suffix,
    description: snippet([
      name + (place ? " in " + place : "") + ".",
      reviews ? "Read student reviews and see campus photos." : "Explore the campus and share a student review.",
      courses.length ? "Courses include "+courses.slice(0,3).join(", ")+"." : "Check academic areas and college details on JAVLIN.",
    ].join(" ")),
  };
}

export function opportunityMeta(o:{title:string; organization:string; category:string;description:string}):PageMeta {
  return {
    title: compact(o.title+" | "+o.organization+" | JAVLIN"),
    description: snippet(o.title+" from "+o.organization+" · "+o.category+". "+o.description),
  };
}

export function publicImage(image?:string|null) {
  if (image && /^\/campuses\/[\w-]+\.webp$/i.test(image)) return absoluteAssetUrl(image);
  if (image && /^https:\/\//i.test(image)) {
    try {
      const url=new URL(image);
      // Signed storage links can expire or reveal access credentials to crawlers.
      if (!url.username && !url.password && !/\/object\/sign\//i.test(url.pathname)
        && !Array.from(url.searchParams.keys()).some(key=>/token|signature|credential|^sig$|^key$|api[-_]key/i.test(key))) {
        url.hash="";
        return url.href;
      }
    } catch { /* Use the public brand image when an editor supplied an invalid URL. */ }
  }
  return absoluteAssetUrl("/brand/javlin-share.png");
}

type PublicEvent = {id:string;title:string;organizer:string;city?:string|null;venue?:string|null;
  description?:string|null;startsAt?:string|null;endsAt?:string|null;imageUrl?:string|null};

export function eventPage(event:PublicEvent) {
  const title=compact([event.title,event.organizer,SITE_NAME].filter(Boolean).join(" | "));
  const description=snippet([event.title,event.city,event.organizer,event.description].filter(Boolean).join(" · "));
  const url=canonicalUrl("/events/"+event.id);
  const image=event.imageUrl;
  // Only describe a physical event to search engines if a start and venue are known.
  const mainEntity = event.startsAt && event.city && event.venue ? {
    "@type":"Event", name:event.title, url, startDate:event.startsAt, endDate:event.endsAt || undefined,
    image: image ? publicImage(image) : undefined, description,
    location:{"@type":"Place",name:event.venue,address:{"@type":"PostalAddress",addressLocality:event.city}},
    organizer:event.organizer ? {"@type":"Organization",name:event.organizer} : undefined,
  } : undefined;
  return {title,description,image,schema:{"@context":"https://schema.org","@type":"WebPage",name:title,url,description,mainEntity}};
}

type PublicStory={id:string;title:string;summary:string;content:string;publishedAt:string|null;updatedAt:string;imageUrl:string|null};
export function storyPage(post: PublicStory) {
  const title=compact(post.title+" | JAVLIN Pulse");
  const description=snippet(post.summary?.trim() || post.content || post.title);
  const url=canonicalUrl("/pulse/"+post.id);
  const image=post.imageUrl;
  return {title,description,image,schema:{"@context":"https://schema.org","@type":"Article",
    headline:post.title,url,description,image:publicImage(image),
    datePublished:post.publishedAt || undefined,dateModified:post.updatedAt || undefined,
    publisher:{"@type":"Organization",name:SITE_NAME,url:SITE_URL+"/"}}};
}
