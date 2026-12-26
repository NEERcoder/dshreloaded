// Cloudflare Pages serves extensionless detail URLs from these HTML files.
// Use the same public data and compiled app entry point as the browser.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { loadEnv } from "vite";
import { createClient } from "@supabase/supabase-js";

const env = loadEnv("production", process.cwd(), "VITE_");
const base = await readFile("dist/index.html", "utf8");
const gallery = JSON.parse(await readFile("src/data/campusPhotos.json","utf8"));
const origin = new URL(base.match(/<link rel="canonical" href="([^"]+)"/)[1]).origin;
function collegeImage(college) {
  const entry = gallery[college.slug];
  const current = college.hero_image_url;
  if (current && current !== entry?.initial) return current;
  const cover = entry?.photos.find(([,source]) => source || current);
  return cover ? origin + "/campuses/" + cover[0] + ".webp" : current;
}
const escape = (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

function render({ path, title, subtitle, text, image }) {
  const url = origin + path;
  const name = [title, subtitle, "JAVLIN"].filter(Boolean).join(" | ");
  const description = [[title, subtitle].filter(Boolean).join(" · "), text]
    .filter(Boolean).join(". ").replace(/\s+/g, " ").slice(0, 158);
  const meta = {
    description, "og:title": name, "og:description": description, "og:url": url,
    "og:image": /^https:\/\//i.test(image) ? image : origin + "/brand/javlin-logo.png",
    "twitter:title": name,
  };
  const data = JSON.stringify({ "@context": "https://schema.org", "@type": "WebPage", name, description, url })
    .replaceAll("<", "\\u003c");
  const body = [subtitle, text].filter(Boolean).map((s) => `<p>${escape(s)}</p>`).join("");
  return base
    .replace(/<title>.*?<\/title>/, () => `<title>${escape(name)}</title>`)
    .replace(/<link rel="canonical" href="[^"]+"\s*\/>/, () => `<link rel="canonical" href="${escape(url)}" />`)
    .replace(/<meta\s+(name|property)="([^"]+)"\s+content="[^"]*"\s*\/>/g, (tag, attr, key) =>
      Object.hasOwn(meta, key) ? `<meta ${attr}="${key}" content="${escape(meta[key])}" />` : tag)
    .replace("</head>", () => `<script type="application/ld+json" id="jv-page-jsonld">${data}</script></head>`)
    .replace('<div id="root"></div>', () => `<div id="root"><main><h1>${escape(title)}</h1>${body}</main></div>`);
}

async function buildPages() {
  const db = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  async function readRows(table, columns) {
    const rows = [];
    for (;;) {
      const query = db.from(table).select(columns).order("id").range(rows.length, rows.length + 499);
      if (table === "opportunities") {
        query.eq("status", "published").or(`deadline_effective.is.null,deadline_effective.gt.${new Date().toISOString()}`);
      }
      const { data, error } = await query;
      if (error) throw new Error(`Could not build public ${table} pages: ${error.message}`);
      rows.push(...data);
      if (data.length < 500) return rows;
    }
  }
  const [colleges, listings] = await Promise.all([
    readRows("colleges", "id,slug,name,location,short_description,hero_image_url,created_at"),
    readRows("opportunities", "id,title,organization,description,image_url,updated_at"),
  ]);
  const pages = [
    ...colleges.filter((c) => c.slug).map((c) => ({
      path: "/explore/" + c.slug, title: c.name, subtitle: c.location, text: c.short_description,
      image: collegeImage(c), date: c.created_at,
    })),
    ...listings.map((o) => ({
      path: "/opportunities/" + o.id, title: o.title, subtitle: o.organization, text: o.description,
      image: o.image_url, date: o.updated_at,
    })),
  ];
  await mkdir("dist/explore", { recursive: true });
  await mkdir("dist/opportunities", { recursive: true });
  const sitemap = await readFile("public/sitemap.xml", "utf8");
  const entries = [];
  for (const page of pages.sort((a, b) => a.path.localeCompare(b.path))) {
    if (!/^\/(explore|opportunities)\/[a-z0-9_-]+$/i.test(page.path)) continue;
    await writeFile("dist" + page.path + ".html", render(page));
    const modified = page.date ? `<lastmod>${new Date(page.date).toISOString()}</lastmod>` : "";
    entries.push(`<url><loc>${origin}${page.path}</loc>${modified}</url>`);
  }
  await writeFile("dist/sitemap.xml", sitemap.replace("</urlset>", entries.join("\n") + "\n</urlset>"));
  console.log(`Generated ${entries.length} public detail pages and updated the sitemap.`);
}

if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) await buildPages();
