# JAVLIN website improvement backlog

Observations collected while rebuilding the five JAVLIN pages (Internships,
Certifications, Competitions, Research, Circle), the footer and the brand.
Nothing here was changed in that task; items are proposals for the next pass.

## Brand and cleanup
- `src/pages/AdminPage.tsx` still shows the placeholder `admin@dusciencehub.in`.
  Replace with an admin contact on the JAVLIN domain once one exists.
- `package.json` is still named `du-science-hub`; renaming the package is
  harmless for the build but should be done deliberately.
- Root-level legacy files (`App.tsx`, `DashboardPage.tsx`, `LoginPage.tsx`,
  `MobileMenu.tsx`, `Navbar.tsx`, `ResetPasswordPage.tsx`, `SignupPage.tsx`,
  `authErrors.ts`, `dataAccess.ts`) are not imported by the active
  `src/main.tsx` flow. Confirm nothing external links to them, then remove.
- `public/DSH_FAVICON.png`, `public/DSH_NEW_LOGO_..png` and
  `public/DSH_OFFICIAL_LOGO.png` are old-brand assets. Check push-notification
  icons and the web manifest before deleting them.

## Pages outside the five-page scope
- Home, Events, Hackathons, College Reviews, My Applications, Admin and Pulse
  still use the older card and heading styles; migrate them to the `jv-` tokens
  in `src/javlin-sections.css` so the site reads as one product.
- Check each page for one `h1`, logical heading order, descriptive link text
  and alt text on decorative vs meaningful images.

## SEO
- The app is a client-rendered SPA. Per-route title/description/canonical/OG and
  WebPage JSON-LD are applied in the browser by `usePageMeta`. Search engines
  that execute JavaScript will see them; social scrapers that do not execute
  JavaScript will see the base `index.html` metadata only.
- Recommended next step: a small build-time prerender of the public static
  routes (Vite SSR build with a prerender step, deployed as static HTML under
  the same Cloudflare Pages setup) so crawlers and link previews get the
  per-route head without JavaScript. This needs a hosting/build change and was
  intentionally not done in the UI task.
- After deploy, measure with Google Search Console (coverage, rich-result
  validity for Organization/WebSite) and Core Web Vitals; rankings are not
  promised by any of this.
- `SITE_URL` in `src/lib/seo.ts`, `public/sitemap.xml`, `public/robots.txt` and
  `index.html` use `https://dusciencehub.in`. If the production host changes to
  a JAVLIN domain, update all four together.

## Data and product
- Saved listings live only in `localStorage` (`src/lib/savedListings.ts`).
  Cross-device syncing would need a table and RLS — see
  `docs/PROPOSED_BACKEND_CHANGES.sql.md`.
- Listing pages show real totals from the existing queries; filtered views
  intentionally show "X of Y shown" rather than inventing a count.
- Check empty, error and slow-network states on Events, Hackathons and College
  Reviews for the same honesty rules used on the five pages.
