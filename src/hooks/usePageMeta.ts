import { useEffect } from "react";
import { detailPath } from "../lib/detailRoute";
import { useLocation } from "../lib/router";
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  THEME_COLOR,
  canonicalUrl,
  normalizePath,
  pageMetaForPath,
  publicImage,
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
  image, schema, noIndex,
}: {
  title?: string;
  description?: string;
  image?:string|null;
  schema?:object;
  noIndex?:boolean;
}) {
  const location = useLocation();
  const path = detailPath(location.path, location.search);

  useEffect(() => {
    const normalized = normalizePath(path);
    const routeMeta = pageMetaForPath(normalized);
    const finalTitle = routeMeta?.title ?? title ?? DEFAULT_TITLE;
    const finalDescription = routeMeta?.description ?? description ?? DEFAULT_DESCRIPTION;
    const url = canonicalUrl(normalized);

    const embedded = document.getElementById(PAGE_JSON_LD_ID);
    // While fetching a detail page, retain the canonical server-rendered snapshot.
    if (embedded?.dataset.url === url && !schema && !noIndex && !routeMeta) return;
    const imageUrl = publicImage(image);
    upsertMeta("name", "robots", noIndex || (!routeMeta && !schema) ? "noindex,follow" : "index,follow,max-image-preview:large");
    upsertMeta("property","og:image",imageUrl);
    upsertMeta("name","twitter:image",imageUrl);
    const alt=imageUrl===publicImage() ? "JAVLIN internships, competitions and college reviews" : finalTitle;
    upsertMeta("property","og:image:alt",alt);
    upsertMeta("name","twitter:image:alt",alt);
    document.title = finalTitle;
    upsertMeta("name", "description", finalDescription);
    upsertMeta("property", "og:title", finalTitle);
    upsertMeta("property", "og:description", finalDescription);
    // Never include query or fragment: recovery links can carry credentials there.
    upsertMeta("property", "og:url", url);
    upsertMeta("property", "og:type", schema && "@type" in schema && schema["@type"]==="Article" ? "article" : "website");
    upsertMeta("property", "og:site_name", "JAVLIN");
    upsertMeta("name", "twitter:card", "summary_large_image");
    upsertMeta("name", "twitter:title", finalTitle);
    upsertMeta("name", "twitter:description", finalDescription);
    upsertMeta("name", "theme-color", THEME_COLOR);
    upsertCanonical(url);

    if (embedded?.dataset.url === url && routeMeta) return;
    const pageJsonLd = noIndex ? null : schema ?? webPageJsonLd(normalized);
    let script = document.getElementById(PAGE_JSON_LD_ID) as HTMLScriptElement | null;
    if (pageJsonLd) {
      if (!script) {
        script = document.createElement("script");
        script.id = PAGE_JSON_LD_ID;
        script.type = "application/ld+json";
        document.head.appendChild(script);
      }
      script.removeAttribute("data-url");
      script.textContent = serializeJsonLd(pageJsonLd);
    } else if (script) {
      script.remove();
    }
  }, [path, title, description, image, schema, noIndex]);
}
