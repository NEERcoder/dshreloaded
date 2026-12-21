import { useEffect } from "react";
import { useLocation } from "../lib/router";
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  THEME_COLOR,
  canonicalUrl,
  normalizePath,
  pageMetaForPath,
} from "../lib/seo";
import { serializeJsonLd, webPageJsonLd } from "../lib/jsonLd";

const PAGE_JSON_LD_ID = "jv-page-jsonld";

function upsertMeta(attribute: "name" | "property", key: string, content: string) {
  const selector = `meta[${attribute}="${key}"]`;
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attribute, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href: string) {
  let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.rel = "canonical";
    document.head.appendChild(canonical);
  }
  canonical.href = href;
}

/**
 * Keeps title, description, canonical and social tags in sync with the active
 * route, and adds the page's WebPage JSON-LD when the route has authored meta.
 */
export function usePageMeta({
  title,
  description,
}: {
  title?: string;
  description?: string;
}) {
  const { path } = useLocation();

  useEffect(() => {
    const normalized = normalizePath(path);
    const routeMeta = pageMetaForPath(normalized);
    const finalTitle = title ?? routeMeta?.title ?? DEFAULT_TITLE;
    const finalDescription = description ?? routeMeta?.description ?? DEFAULT_DESCRIPTION;
    const url = canonicalUrl(normalized);

    document.title = finalTitle;
    upsertMeta("name", "description", finalDescription);
    upsertMeta("property", "og:title", finalTitle);
    upsertMeta("property", "og:description", finalDescription);
    // Never include query or fragment: recovery links can carry credentials there.
    upsertMeta("property", "og:url", url);
    upsertMeta("property", "og:type", "website");
    upsertMeta("property", "og:site_name", "JAVLIN");
    upsertMeta("name", "twitter:card", "summary");
    upsertMeta("name", "twitter:title", finalTitle);
    upsertMeta("name", "twitter:description", finalDescription);
    upsertMeta("name", "theme-color", THEME_COLOR);
    upsertCanonical(url);

    const pageJsonLd = webPageJsonLd(normalized);
    let script = document.getElementById(PAGE_JSON_LD_ID) as HTMLScriptElement | null;
    if (pageJsonLd) {
      if (!script) {
        script = document.createElement("script");
        script.id = PAGE_JSON_LD_ID;
        script.type = "application/ld+json";
        document.head.appendChild(script);
      }
      script.textContent = serializeJsonLd(pageJsonLd);
    } else if (script) {
      script.remove();
    }
  }, [path, title, description]);
}
