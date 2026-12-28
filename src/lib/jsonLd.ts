import {
  DEFAULT_DESCRIPTION,
  SITE_LOGO_PATH,
  SITE_NAME,
  SITE_URL,
  absoluteAssetUrl,
  canonicalUrl,
  normalizePath,
  pageMetaForPath,
} from "./seo.ts";

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    logo: absoluteAssetUrl(SITE_LOGO_PATH),
    email: "hello@javlin.space",
    sameAs: [
      "https://www.instagram.com/javlin.space/",
      "https://www.linkedin.com/company/javlin-shoot-your-shot",
    ],
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    description: DEFAULT_DESCRIPTION,
  };
}

/**
 * WebPage structured data for a route with authored metadata. It only states
 * what the page itself declares — no invented counts, ratings or listings.
 */
export function webPageJsonLd(path: string) {
  const normalized = normalizePath(path);
  const meta = pageMetaForPath(normalized);
  if (!meta) return null;
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: meta.title,
    description: meta.description,
    url: canonicalUrl(normalized),
    isPartOf: {
      "@type": "WebSite",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
    },
  };
}

/** JSON safe to embed in an inline `<script type="application/ld+json">`. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function collegeJsonLd(college:{slug:string;name:string;location:string;about:string|null},
  image:string|undefined,ratings:number[]) {
  const url = canonicalUrl("/explore/"+college.slug);
  const values = ratings.filter(n=>Number.isFinite(n) && n>=1 && n<=5);
  const entity = {
    "@type":"CollegeOrUniversity", "@id":url+"#college", name:college.name,
    description:college.about || undefined, image, address:college.location || undefined,
    aggregateRating: values.length ? {
      "@type":"AggregateRating",ratingValue:Number((values.reduce((a,b)=>a+b,0)/values.length).toFixed(1)),
      ratingCount:values.length, bestRating:5, worstRating:1,
    } : undefined,
  };
  return {
    "@context":"https://schema.org","@type":"WebPage",name:college.name,url,
    mainEntity:entity, isPartOf:{"@type":"WebSite",url:SITE_URL+"/",name:SITE_NAME},
    breadcrumb:{"@type":"BreadcrumbList",itemListElement:[
      {"@type":"ListItem",position:1,name:SITE_NAME,item:SITE_URL+"/"},
      {"@type":"ListItem",position:2,name:"College directory",item:canonicalUrl("/explore")},
      {"@type":"ListItem",position:3,name:college.name,item:url},
    ]},
  };
}
