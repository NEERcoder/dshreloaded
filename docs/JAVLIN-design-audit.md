# JAVLIN design audit

The baseline is [2b97b94](https://github.com/NEERcoder/dshreloaded/tree/2b97b94fa34da48740100342f42437422d0a64f9). Line numbers below refer to that version unless a different revision is named. The file links open the original code, before the edits changed line numbers.

Impeccable 4.13.21 ran with Codex project scope on an isolated GitHub runner. The main branch includes the Apache-2.0 skill under `.agents/skills/impeccable` and the product brief in `PRODUCT.md`. Runner-specific hooks and agent configuration stay out of the application. The slash commands were unavailable, so the brief and polish pass followed the published playbooks directly.

## What changed

- Students can compare internships and competitions in the first two positions on Home. Secondary destinations sit below in a single list with separators. Quick actions stay within reach on phones.
- Headings use Barlow Semi Condensed. The body uses the operating system’s sans serif. JAVLIN blue identifies actions, orange emphasizes prizes and key steps, and navy, white and cool grays organize the rest.
- Removed stacked labels, decorative blooms, animated dots, glossy overlays, pointer tilt, automatic carousels and hover zooms. Phone navigation, next and previous controls, focus, save and loading feedback remain.
- Campus photography, opportunity posters, real deadlines, ratings, team progress, prizes, consent and test timing continue to come from the existing application.
- Legal text uses a shorter measure. Existing review warnings and unresolved legal placeholders remain visible. Changing legal terms was outside this design pass.

## How to read the results

[Initial workflow](https://github.com/NEERcoder/dshreloaded/actions/runs/52083546085) ran the project installer, `impeccable detect .`, a Chrome scan of https://javlin.space and the application build. The source scan reported 22 findings and 8 advisories. Chrome reported 11 findings and one advisory. The two scans can refer to the same issue.

Impeccable's static mode uses regular expressions on JS, CSS and TypeScript. A static pass alone cannot evaluate rendered contrast or layout. The second part of this audit uses Chrome against the built public pages, the local fallback data and the deployed homepage. Signed-in and administrator states were examined in source. Real account workflows, every possible uploaded poster, and every dynamic combination of data were outside browser coverage.

## Detector inventory at baseline

| Surface | File and line | Finding |
|---|---|---|
| Source | [docs/mockups/dashboard-redesign.html L729](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/docs/mockups/dashboard-redesign.html#L729) | undersized-ui-text · 10px functional text "Home" (below 11px floor) |
| Source | [docs/mockups/dashboard-redesign.html L730](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/docs/mockups/dashboard-redesign.html#L730) | undersized-ui-text · 10px functional text "Interns" (below 11px floor) |
| Source | [docs/mockups/dashboard-redesign.html L731](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/docs/mockups/dashboard-redesign.html#L731) | undersized-ui-text · 10px functional text "Certs" (below 11px floor) |
| Source | [docs/mockups/dashboard-redesign.html L732](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/docs/mockups/dashboard-redesign.html#L732) | undersized-ui-text · 10px functional text "Comps" (below 11px floor) |
| Source | [docs/mockups/dashboard-redesign.html L733](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/docs/mockups/dashboard-redesign.html#L733) | undersized-ui-text · 10px functional text "Research" (below 11px floor) |
| Source | [docs/mockups/dashboard-redesign.html L734](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/docs/mockups/dashboard-redesign.html#L734) | undersized-ui-text · 10px functional text "Circle" (below 11px floor) |
| Source | [docs/mockups/dashboard-redesign.html L735](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/docs/mockups/dashboard-redesign.html#L735) | undersized-ui-text · 10px functional text "Dashboard" (below 11px floor) |
| Source | [docs/mockups/dashboard-redesign.html L33](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/docs/mockups/dashboard-redesign.html#L33) | overused-font · Primary font was Inter |
| Source | [docs/mockups/dashboard-redesign.html L392](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/docs/mockups/dashboard-redesign.html#L392) | kicker-above-heading · kicker "Your dashboard" above h1 "Everything you entered, in one tight column" |
| Source | [src/assessments/assessment.css L531](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/assessments/assessment.css#L531) | side-tab · .ax-inline .ax-row.ax-card · border-left 4px stripe on a row or cell (left edge) |
| Source | [src/components/resume/resume.css L57](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/resume/resume.css#L57) | border-accent-on-rounded · border-bottom: 3px solid |
| Source | [src/components/resume/resume.css L17](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/resume/resume.css#L17) | overused-font · font-family: Inter |
| Source | [src/dashboard.css L241](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L241) | border-accent-on-rounded · border-top: 3px solid |
| Source | [src/dashboard.css L41](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L41) | overused-font · font-family: Inter |
| Source | [src/dashboard.css L3281](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L3281) | overused-font · font-family: Inter |
| Source | [src/dashboard.css L667](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L667) | side-tab · .dash-tile::before · absolute 4px pseudo-element stripe (left: 0) |
| Source | [src/index.css L3267](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L3267) | overused-font · font-family: Inter |
| Source | [src/index.css L4627](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L4627) | overused-font · font-family: Inter |
| Source | [src/index.css L835](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L835) | side-tab · .card-rail::before · absolute 3px pseudo-element stripe (top: 0) |
| Source | [src/index.css L889](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L889) | side-tab · .cat-tile::before · absolute 3px pseudo-element stripe (top: 0) |
| Source | [src/index.css L3964](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L3964) | side-tab · .home-overview__browse-card::before · absolute 3px pseudo-element stripe (top: 0) |
| Source | [src/pages/TeamPage.tsx L618](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/TeamPage.tsx#L618) | gray-on-color · text-slate-600 on bg-emerald-600 |
| Source | [Navbar.tsx L119](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/Navbar.tsx#L119) | bounce-easing · animate-bounce (Tailwind) |
| Source | [src/dashboard.css L3989](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L3989) | bounce-easing · cubic-bezier(0.2, 0.95, 0.25, 1.12) |
| Source | [src/dashboard.css L4091](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L4091) | bounce-easing · cubic-bezier(0.2, 1.45, 0.4, 1) |
| Source | [src/dashboard.css L4312](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L4312) | bounce-easing · cubic-bezier(0.2, 1.5, 0.4, 1) |
| Source | [src/dashboard.css L4387](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L4387) | bounce-easing · cubic-bezier(0.2, 1.5, 0.4, 1) |
| Source | [src/dashboard.css L109](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L109) | codex-grid-background · two-axis grid-line gradient background |
| Source | [src/index.css L4048](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L4048) | bounce-easing · cubic-bezier(0.34, 1.56, 0.64, 1) |
| Source | [src/index.css L5031](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L5031) | bounce-easing · cubic-bezier(.18, .83, .25, 1.12) |
| Homepage | [src/components/CollegeSearch.tsx L402](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/CollegeSearch.tsx#L402) | low-contrast · placeholder "Search your college..." 3.5:1 (need 4.5:1) · text #64748b on #dadde0 |
| Homepage | [src/components/home/HomeOverview.tsx L11](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/HomeOverview.tsx#L11) | undersized-ui-text · 10px functional text "Find a role" (below 11px floor) |
| Homepage | [src/components/home/HomeOverview.tsx L12](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/HomeOverview.tsx#L12) | undersized-ui-text · 10px functional text "Build skills" (below 11px floor) |
| Homepage | [src/components/home/HomeOverview.tsx L13](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/HomeOverview.tsx#L13) | undersized-ui-text · 10px functional text "Solo and team" (below 11px floor) |
| Homepage | [src/components/home/HomeOverview.tsx L14](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/HomeOverview.tsx#L14) | undersized-ui-text · 10px functional text "Join a lab" (below 11px floor) |
| Homepage | [src/components/home/HomeOverview.tsx L15](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/HomeOverview.tsx#L15) | undersized-ui-text · 10px functional text "Campus events" (below 11px floor) |
| Homepage | [src/components/home/HomeOverview.tsx L16](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/HomeOverview.tsx#L16) | undersized-ui-text · 10px functional text "Meet students" (below 11px floor) |
| Homepage | [src/index.css L4315](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L4315) | tiny-text · 10px body text |
| Homepage | [src/index.css L4330](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L4330) | undersized-ui-text · 10px functional text "Find teams" (below 11px floor) |
| Homepage | [src/index.css L3964](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L3964) | side-tab · .home-overview__browse-card::before · absolute 3px pseudo-element stripe (top: 0) |
| Homepage | [src/index.css L2031](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L2031) | pulsing-dot · .live-dot · 8x8px dot with infinite "javlin-dot-pulse" animation |
| Homepage | [src/index.css L4048](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L4048) | bounce-easing · cubic-bezier(0.34, 1.56, 0.64, 1) |

The six small Home descriptions shared styling in `src/index.css` lines 4101–4108, 4480–4482 and 4759–4761. The first two descriptions have larger text. The four secondary links now use just the destination name.


## Additional data-dependent findings

The [pre-release scan of the live homepage](https://github.com/NEERcoder/dshreloaded/actions/runs/52085494180) completed after Pulse had populated. It saw 17 findings and one advisory, including the original 11 findings and these six additional ones. They come from the shared [story component](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/HomePulsePreview.tsx#L87) at lines 87–90. In the table, each repeated label is a separate rendered occurrence.

| Original CSS | Finding | Change |
|---|---|---|
| [src/index.css L4391](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L4391) | 9px campus story label | 12px |
| [src/index.css L4412](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L4412) | 10px lead article summary | 16px |
| [src/index.css L4419](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L4419) | Two dates had 3.9 to 1 contrast against white | Darker secondary ink |
| [src/index.css L4420](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L4420) | 9px 21 Oct date | 12px |
| [src/index.css L4391](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L4391) | 9px announcement label | 12px |
| [src/index.css L4420](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L4420) | 9px 20 Oct date | 12px |

The story layout at [src/index.css L4342–4360](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L4342) now uses a lead story and dividers. Headlines at lines 4401 and 4512 use at least 16px. Suggested profiles at [src/index.css L4176](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L4176) also use dividers.

The mobile screenshot review caught a dark placeholder introduced by the shared input rule. The section search rules at [src/index.css L3199 and L4903](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L3199) now have a dedicated override on navy. The browser checks include visible placeholder text.

## Additional browser findings

[First rendered scan](https://github.com/NEERcoder/dshreloaded/actions/runs/52084439390) and [second rendered scan](https://github.com/NEERcoder/dshreloaded/actions/runs/52085099601). Shared findings are listed at the source component once per issue. Impeccable could see a rendered label but not its TSX location. The file mappings for live findings are from the source review.

| Source | Original lines | Browser check |
|---|---|---|
| [src/components/Footer.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/Footer.tsx#L50) | 50, 54 | Legibility of the footer links, sound switch and back-to-top control |
| [src/index.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L3082) | 3082, 3086, 3119, 3560 | Contrast of the selected desktop section tab |
| [src/pages/PrivacyPolicyPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/PrivacyPolicyPage.tsx#L40) | 40, 50, 73 | Legal reading width, body size and draft notice |
| [src/pages/TermsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/TermsPage.tsx#L39) | 39, 49, 72 | Legal reading width, body size and draft notice |
| [src/pages/SignupPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/SignupPage.tsx#L432) | 432, 438 | Sign-up terms and policy size, line wrap |
| [src/pages/CrewPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/CrewPage.tsx#L408) | 408, 411 | Empty-state icon tile and heading |
| [src/pages/CirclePage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/CirclePage.tsx#L545) | 545, 548 | Empty-state icon tile and heading |
| [src/pages/ExplorePage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/ExplorePage.tsx#L194) | 194, 198, 203, 216 | Section names and heading order in filtered views |
| [src/javlin-sections.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/javlin-sections.css#L205) | 205, 442, 491, 612, 750 | Listing filter groups, input wells and row dividers |
| [src/polish.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/polish.css#L45) | 45, 51, 73 | Review search contrast and spacing |
| [src/pages/JoinPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/JoinPage.tsx#L30) | 30, 75 | Join page heading and paragraph wrapping |

### Live review page check

The [first production check](https://github.com/NEERcoder/dshreloaded/actions/runs/52086824126) flagged the introductory text on `/college-reviews` during loading. At [src/polish.css lines 42 and 72](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/polish.css#L42) the last paragraph took the count style even when the count was still loading. This introduced 0.06em letter spacing on desktop and hid the description on phones. A sibling selector now limits the compact treatment to the count and keeps the introduction visible.

The [repeat production scan](https://github.com/NEERcoder/dshreloaded/actions/runs/52087526884) saw the loaded posters and flagged two cards touching the start of the Trending scroller. [src/discovery.css lines 3–13](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/discovery.css#L3) now give the first and last cards the same clearance as the gap between cards, with matching scroll padding for snapping. The row extends into the existing page gutter to preserve poster widths and arrow alignment.

## Verification before publication

[Final branch checks](https://github.com/NEERcoder/dshreloaded/actions/runs/52086302422) covered the production build, 50 UX tests and 59 security checks. The source scan and the 16 local rendered scans returned no findings or advisories.

The rendered routes were `/`, `/colleges`, `/college-reviews`, `/login`, `/signup`, `/events`, `/pulse`, `/circle`, `/opportunities/competitions`, `/crew`, `/privacy`, `/terms`, `/explore`, `/explore/acharya-narendra-dev-college`, `/opportunities/internships` and `/join`.

Separate Chromium checks covered 13 of those routes at widths of 320, 390 and 1280 CSS pixels. They found no horizontal page overflow or uncaught browser errors. The checks sampled long paragraphs and quotations over 48 characters for a 16px minimum. They also sampled DOM text and input hints for a contrast ratio of at least 4.5 to 1 against computed solid backgrounds. All 39 samples passed. These checks used the local fallback data and system fonts, with external requests blocked. They cannot measure text baked into images or replace a review with a screen reader.

## Intentional exceptions

- College galleries and live listings repeat a consistent layout because visitors compare similar records. The category navigation on Home is a grouped list.
- Labels, times, counts and compact actions use type below 16px where space is tight. The 16px target applies to prose. Print templates use point sizes to preserve page layout.
- The phone dock keeps its pill shape. It is a persistent navigation control. Dialogs and captions keep dark overlays above photography.
- Registration states, dates, access warnings, real prize and stipend information, and numbered questions and clauses remain visible.
- Progress indicators, disclosures, a successful save and controls that change the current item keep feedback. Keyboard focus and reduced-motion preferences are supported.

The audit excludes user-generated content, application exports, dependency code and third-party logos. It is a scoped review. It cannot certify every color combination or assistive technology.

## Manual inventory by check

Matching occurrences share a row per file. Line links point to the first location in that row. This list includes components inspected where the design was intentionally retained.

### 01 · Palette

Replaced the blue and violet surface, made the main blue darker and moved status and action colors to solid fills. Orange has a separate ink color for pale surfaces.

| File | Original lines |
|---|---|
| [src/assessments/assessment.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/assessments/assessment.css#L113) | 113, 509, 526 |
| [src/components/auth/auth.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/auth/auth.css#L13) | 13 |
| [src/components/college.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/college.css#L22) | 22 |
| [src/dashboard.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L28) | 28, 29, 3952, 3953 |
| [src/discovery.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/discovery.css#L111) | 111, 135, 174, 325 |
| [src/experience.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/experience.css#L185) | 185 |
| [src/index.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L515) | 515, 523 |
| [src/pages/directory.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/directory.css#L52) | 52, 53, 54, 134 |
| [src/pages/opportunity.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/opportunity.css#L16) | 16, 36, 119 |
| [src/pages/pulse.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/pulse.css#L37) | 37 |
| [src/pages/student.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/student.css#L9) | 9 |
| [tailwind.config.js](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/tailwind.config.js#L13) | 13, 15 |

### 02 · Typography

System sans for body copy, Barlow Semi Condensed for headings and native type for compact print layouts.

| File | Original lines |
|---|---|
| [src/components/resume/resume.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/resume/resume.css#L17) | 17, 59 |
| [src/dashboard.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L41) | 41, 3281 |
| [src/index.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L853) | 853, 2145, 2261, 2498, 3267, 4627 |
| [index.html](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/index.html#L54) | 54 |
| [tailwind.config.js](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/tailwind.config.js#L39) | 39, 40 |
| [docs/mockups/dashboard-redesign.html](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/docs/mockups/dashboard-redesign.html#L33) | 33 |

### 03 · Gradient lettering

No gradient text was identified.

### 04 · Labels above headings

Removed ornamental labels. Retained access, registration and availability states. Moved category and featured metadata below college listing titles.

| File | Original lines |
|---|---|
| [src/components/DuCampusNetwork.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/DuCampusNetwork.tsx#L51) | 51 |
| [src/components/HomeChoices.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/HomeChoices.tsx#L62) | 62, 150, 174, 201, 230 |
| [src/components/SectionHeading.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/SectionHeading.tsx#L29) | 29 |
| [src/components/admin/BadgeManager.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/admin/BadgeManager.tsx#L231) | 231, 249, 264 |
| [src/components/admin/InternshipApplicationsPanel.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/admin/InternshipApplicationsPanel.tsx#L49) | 49 |
| [src/components/admin/PulseAdmin.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/admin/PulseAdmin.tsx#L132) | 132 |
| [src/components/admin/SectionAdminPanels.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/admin/SectionAdminPanels.tsx#L197) | 197, 233, 392 |
| [src/components/circle/CircleYourProfile.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/circle/CircleYourProfile.tsx#L57) | 57 |
| [src/components/home/CirclePreview.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/CirclePreview.tsx#L204) | 204 |
| [src/components/home/CrewPreview.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/CrewPreview.tsx#L53) | 53 |
| [src/components/home/FieldPreview.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/FieldPreview.tsx#L29) | 29 |
| [src/components/home/JoinPreview.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/JoinPreview.tsx#L29) | 29 |
| [src/components/home/OrganizerCta.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/OrganizerCta.tsx#L20) | 20 |
| [src/components/home/PulsePreview.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/PulsePreview.tsx#L47) | 47, 102 |
| [src/components/home/ReviewsPreview.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/ReviewsPreview.tsx#L28) | 28 |
| [src/components/home/SectionHeader.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/SectionHeader.tsx#L49) | 49 |
| [src/components/opportunities/CompetitionRegistration.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/opportunities/CompetitionRegistration.tsx#L141) | 141 |
| [src/components/opportunities/ListingCards.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/opportunities/ListingCards.tsx#L426) | 426 |
| [src/components/opportunities/OpportunityCard.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/opportunities/OpportunityCard.tsx#L83) | 83 |
| [src/index.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L3292) | 3292 |
| [src/pages/AdminPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/AdminPage.tsx#L225) | 225, 1261, 1387, 1567, 1752, 1879, 1984, 2133 |
| [src/pages/CollegePage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/CollegePage.tsx#L117) | 117, 310 |
| [src/pages/CrewPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/CrewPage.tsx#L228) | 228, 493, 553 |
| [src/pages/FieldPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/FieldPage.tsx#L13) | 13 |
| [src/pages/JoinPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/JoinPage.tsx#L25) | 25, 42, 71, 135, 237, 340 |
| [src/pages/PrivacyPolicyPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/PrivacyPolicyPage.tsx#L52) | 52 |
| [src/pages/ResetPasswordPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/ResetPasswordPage.tsx#L161) | 161, 214 |
| [src/pages/SettingsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/SettingsPage.tsx#L73) | 73 |
| [src/pages/TermsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/TermsPage.tsx#L51) | 51 |

### 05 · Spotlight effects

Removed glows and decorative background patterns. The places where content changes remain distinguishable by contrast.

| File | Original lines |
|---|---|
| [src/assessments/assessment.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/assessments/assessment.css#L127) | 127 |
| [src/components/TiltCard.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/TiltCard.tsx#L44) | 44, 45 |
| [src/components/auth/auth.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/auth/auth.css#L4) | 4 |
| [src/components/dashboard/BadgesPanel.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/dashboard/BadgesPanel.tsx#L167) | 167 |
| [src/components/gallery.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/gallery.css#L4) | 4, 12 |
| [src/dashboard.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L44) | 44, 45, 93, 94, 109, 117, 118, 121, 129, 913, 1882, 2089, 2090, 3982, 3993, 4059, 4064, 4067, 4068, 4450, 4664 |
| [src/discovery.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/discovery.css#L367) | 367, 372 |
| [src/experience.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/experience.css#L40) | 40 |
| [src/index.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L865) | 865, 1438, 1581, 1593, 1616, 1820, 2738, 2739, 3279, 3798 |
| [src/javlin-sections.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/javlin-sections.css#L16) | 16 |
| [src/pages/directory.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/directory.css#L14) | 14, 125, 137 |
| [src/pages/opportunity.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/opportunity.css#L22) | 22 |
| [src/pages/pulse.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/pulse.css#L14) | 14 |
| [src/polish.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/polish.css#L87) | 87 |

### 06 · Translucent surfaces

Removed blur, including behind the phone dock. Kept dark scrims on dialogs and over photos for legibility and focus.

| File | Original lines |
|---|---|
| [src/components/CollegeSearch.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/CollegeSearch.tsx#L402) | 402 |
| [src/components/DuCampusNetwork.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/DuCampusNetwork.tsx#L80) | 80, 139, 152 |
| [src/components/MobileMenu.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/MobileMenu.tsx#L47) | 47 |
| [src/components/college.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/college.css#L130) | 130 |
| [src/components/gallery.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/gallery.css#L21) | 21, 32 |
| [src/components/resume/ResumeBuilder.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/resume/ResumeBuilder.tsx#L558) | 558 |
| [src/dashboard.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L3280) | 3280 |
| [src/discovery.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/discovery.css#L34) | 34 |
| [src/index.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L132) | 132, 1495, 1509, 1513, 1521, 2592, 2597, 2699, 2704, 3659, 4964, 5008 |
| [src/javlin-sections.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/javlin-sections.css#L32) | 32, 33 |
| [src/pages/CirclePage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/CirclePage.tsx#L544) | 544, 558 |
| [src/pages/ConnectionsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/ConnectionsPage.tsx#L157) | 157 |
| [src/pages/CrewPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/CrewPage.tsx#L407) | 407, 422 |
| [src/pages/EventsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/EventsPage.tsx#L168) | 168 |
| [src/pages/JoinPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/JoinPage.tsx#L22) | 22, 131, 488 |
| [src/pages/LoginPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/LoginPage.tsx#L486) | 486 |
| [src/pages/OpportunitySectionPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/OpportunitySectionPage.tsx#L164) | 164 |
| [src/pages/TeamPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/TeamPage.tsx#L636) | 636 |
| [src/pages/directory.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/directory.css#L142) | 142 |
| [Navbar.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/Navbar.tsx#L80) | 80, 81, 128 |

### 07 · Icon tiles

Placed icons alongside text or removed their backing. Icons in functional controls still show their touch target.

| File | Original lines |
|---|---|
| [src/components/home/EmptyState.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/EmptyState.tsx#L15) | 15 |
| [src/components/home/SectionHeader.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/SectionHeader.tsx#L36) | 36 |
| [src/index.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L4037) | 4037, 4051, 4080, 4747 |
| [src/pages/AdminPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/AdminPage.tsx#L1471) | 1471 |
| [src/pages/CirclePage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/CirclePage.tsx#L545) | 545 |
| [src/pages/ConnectionsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/ConnectionsPage.tsx#L91) | 91, 158 |
| [src/pages/CrewPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/CrewPage.tsx#L408) | 408 |
| [src/pages/StudentProfilePage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/StudentProfilePage.tsx#L53) | 53 |
| [src/polish.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/polish.css#L88) | 88 |

### 08 · Content grids

Prioritized internships and competitions on Home and the two joining pathways. Comparable colleges, projects and team openings still use consistent list or gallery geometry.

| File | Original lines |
|---|---|
| [src/components/admin/BadgeManager.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/admin/BadgeManager.tsx#L280) | 280 |
| [src/components/home/HomeOverview.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/HomeOverview.tsx#L60) | 60, 61 |
| [src/index.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L3932) | 3932, 4466, 4522, 4573, 4738 |
| [src/pages/CrewPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/CrewPage.tsx#L390) | 390, 433 |
| [src/pages/ExplorePage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/ExplorePage.tsx#L195) | 195, 204 |
| [src/pages/JoinPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/JoinPage.tsx#L37) | 37 |
| [src/pages/directory.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/directory.css#L34) | 34, 93 |
| [src/polish.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/polish.css#L52) | 52 |

### 09 · Nested panels

Flattened secondary links, review excerpts, title boxes, legal pages, footer actions and assessment rows. Kept the borders of input fields and real action controls.

| File | Original lines |
|---|---|
| [src/assessments/assessment.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/assessments/assessment.css#L531) | 531, 532 |
| [src/components/home/HomeOverview.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/HomeOverview.tsx#L65) | 65 |
| [src/components/opportunities/ListingCards.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/opportunities/ListingCards.tsx#L357) | 357 |
| [src/discovery.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/discovery.css#L293) | 293, 300, 308 |
| [src/experience.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/experience.css#L185) | 185, 200, 212 |
| [src/index.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L3938) | 3938, 3959, 4068, 4133, 4293, 4471, 4526, 4741, 4766, 4786 |
| [src/pages/PrivacyPolicyPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/PrivacyPolicyPage.tsx#L50) | 50 |
| [src/pages/TermsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/TermsPage.tsx#L49) | 49 |
| [src/pages/directory.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/directory.css#L141) | 141, 156 |
| [src/polish.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/polish.css#L28) | 28, 29, 30, 66, 67 |

### 10 · Card stripes

Removed top and side stripes, including pseudo-elements. Kept the thin dividers used to separate records.

| File | Original lines |
|---|---|
| [src/assessments/assessment.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/assessments/assessment.css#L531) | 531 |
| [src/components/resume/resume.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/resume/resume.css#L57) | 57 |
| [src/dashboard.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L241) | 241, 667 |
| [src/experience.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/experience.css#L28) | 28 |
| [src/index.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L835) | 835, 849, 889, 3964 |
| [src/pages/student.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/student.css#L32) | 32 |

### 11 · Unsupported hero numbers

No unsupported user-count hero was found. Prizes, stipends, seats, deadlines, ratings and personal counts inform real decisions.

### 12 · False sequences

No decorative numbered heading sequence was found. Numbering of rounds, questions, instructions and legal clauses describes a real order.

### 13 · Motion

Removed hover zoom, bouncing, idle pulsing, timer-driven browsing and pointer tilt. Kept manual carousel movement, user feedback, disclosure transitions and progress indicators.

| File | Original lines |
|---|---|
| [src/components/DuCampusNetwork.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/DuCampusNetwork.tsx#L127) | 127 |
| [src/components/FeaturedOpportunityTicker.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/FeaturedOpportunityTicker.tsx#L79) | 79 |
| [src/components/HomeChoices.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/HomeChoices.tsx#L96) | 96, 117, 163, 190 |
| [src/components/HomeSidebar.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/HomeSidebar.tsx#L117) | 117 |
| [src/components/MagneticButton.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/MagneticButton.tsx#L50) | 50, 59 |
| [src/components/MentorCard.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/MentorCard.tsx#L8) | 8 |
| [src/components/ProductCard.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/ProductCard.tsx#L11) | 11 |
| [src/components/PushNotificationSettings.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/PushNotificationSettings.tsx#L145) | 145 |
| [src/components/RoleCard.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/RoleCard.tsx#L11) | 11 |
| [src/components/TiltCard.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/TiltCard.tsx#L44) | 44, 45, 47, 61 |
| [src/components/VideoCard.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/VideoCard.tsx#L13) | 13 |
| [src/components/admin/ApplicationMethodEditor.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/admin/ApplicationMethodEditor.tsx#L65) | 65 |
| [src/components/admin/InternshipApplicationsPanel.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/admin/InternshipApplicationsPanel.tsx#L55) | 55 |
| [src/components/circle/StudentCard.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/circle/StudentCard.tsx#L143) | 143, 145, 146, 149, 150 |
| [src/components/dashboard/AvatarCropDialog.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/dashboard/AvatarCropDialog.tsx#L42) | 42, 87 |
| [src/components/home/CirclePreview.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/CirclePreview.tsx#L54) | 54, 198 |
| [src/components/home/OpportunityCarousel.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/OpportunityCarousel.tsx#L7) | 7 |
| [src/components/home/PulsePreview.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/PulsePreview.tsx#L96) | 96 |
| [src/components/home/TeamSeekCard.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/TeamSeekCard.tsx#L33) | 33 |
| [src/components/home/launcher/LauncherPreviews.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/launcher/LauncherPreviews.tsx#L56) | 56 |
| [src/components/opportunities/KeywordRail.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/opportunities/KeywordRail.tsx#L51) | 51 |
| [src/components/opportunities/OpportunityCard.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/opportunities/OpportunityCard.tsx#L54) | 54 |
| [src/dashboard.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L106) | 106, 130, 165, 208, 251, 677, 1612, 1618, 1622, 1887, 2190, 2197, 2557, 3989, 4040, 4065, 4071, 4077, 4091, 4124, 4312, 4354, 4387 |
| [src/experience.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/experience.css#L118) | 118 |
| [src/index.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L658) | 658, 680, 714, 737, 762, 815, 826, 898, 1409, 1486, 1996, 2024, 2031, 2033, 2039, 2041, 2046, 2612, 2633, 2639, 2834, 2840, 3288, 4013, 4029, 4048, 4051, 4052, 4080, 5031 |
| [src/pages/AdminPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/AdminPage.tsx#L164) | 164, 2008 |
| [src/pages/ConnectionsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/ConnectionsPage.tsx#L79) | 79 |
| [src/pages/InternshipApplyPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/InternshipApplyPage.tsx#L121) | 121 |
| [src/pages/JoinPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/JoinPage.tsx#L39) | 39, 68, 362, 380, 404 |
| [src/pages/MyApplicationsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/MyApplicationsPage.tsx#L66) | 66 |
| [src/pages/ResetPasswordPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/ResetPasswordPage.tsx#L134) | 134 |
| [src/pages/ResumesPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/ResumesPage.tsx#L147) | 147 |
| [src/pages/SettingsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/SettingsPage.tsx#L77) | 77 |
| [src/pages/StudentProfilePage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/StudentProfilePage.tsx#L187) | 187 |
| [src/pages/TeamPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/TeamPage.tsx#L259) | 259, 269, 378 |
| [src/pages/directory.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/directory.css#L153) | 153 |
| [docs/mockups/dashboard-redesign.html](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/docs/mockups/dashboard-redesign.html#L138) | 138 |
| [Navbar.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/Navbar.tsx#L109) | 109, 119, 175 |

### 14 · Copy

Rewrote general claims, fixed punctuation and shortened empty states. The normalization pattern in search still accepts a dash pasted by a user. Export formats were left intact.

| File | Original lines |
|---|---|
| [src/assessments/Admin.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/assessments/Admin.tsx#L1014) | 1014 |
| [src/components/AccountMenu.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/AccountMenu.tsx#L126) | 126, 132, 136 |
| [src/components/HomeChoices.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/HomeChoices.tsx#L56) | 56, 75, 145, 208, 220 |
| [src/components/PushNotificationSettings.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/PushNotificationSettings.tsx#L241) | 241 |
| [src/components/admin/BadgeManager.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/admin/BadgeManager.tsx#L269) | 269 |
| [src/components/admin/CompetitionRegistrationsPanel.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/admin/CompetitionRegistrationsPanel.tsx#L174) | 174, 296, 299, 311, 321 |
| [src/components/admin/InternshipApplicationsPanel.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/admin/InternshipApplicationsPanel.tsx#L52) | 52, 281 |
| [src/components/admin/PosterCropStudio.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/admin/PosterCropStudio.tsx#L144) | 144 |
| [src/components/admin/PulseAdmin.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/admin/PulseAdmin.tsx#L194) | 194 |
| [src/components/admin/PushBroadcastPanel.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/admin/PushBroadcastPanel.tsx#L73) | 73, 104 |
| [src/components/admin/SectionAdminPanels.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/admin/SectionAdminPanels.tsx#L202) | 202, 403, 404, 420 |
| [src/components/applications/SubmittedApplicationView.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/applications/SubmittedApplicationView.tsx#L23) | 23, 26 |
| [src/components/circle/CircleYourProfile.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/circle/CircleYourProfile.tsx#L142) | 142 |
| [src/components/dashboard/ProfileEditor.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/dashboard/ProfileEditor.tsx#L126) | 126, 158, 280, 301, 312, 342 |
| [src/components/dashboard/ProfileSummary.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/dashboard/ProfileSummary.tsx#L143) | 143, 178, 180 |
| [src/components/dashboard/SavedListingsPanel.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/dashboard/SavedListingsPanel.tsx#L74) | 74 |
| [src/components/home/CirclePreview.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/CirclePreview.tsx#L248) | 248 |
| [src/components/home/JoinPreview.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/JoinPreview.tsx#L34) | 34 |
| [src/components/home/ReviewSnippetCard.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/ReviewSnippetCard.tsx#L43) | 43 |
| [src/components/home/launcher/LauncherPreviews.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/launcher/LauncherPreviews.tsx#L401) | 401 |
| [src/components/opportunities/CompetitionRegistration.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/opportunities/CompetitionRegistration.tsx#L370) | 370 |
| [src/components/opportunities/OpportunityBrowser.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/opportunities/OpportunityBrowser.tsx#L458) | 458, 489 |
| [src/components/opportunities/OpportunityCard.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/opportunities/OpportunityCard.tsx#L100) | 100 |
| [src/components/opportunities/ShareOpportunity.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/opportunities/ShareOpportunity.tsx#L65) | 65, 91 |
| [src/components/profile/ProfileRecordManager.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/profile/ProfileRecordManager.tsx#L369) | 369, 475, 539 |
| [src/components/resume/ResumeBuilder.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/resume/ResumeBuilder.tsx#L393) | 393, 511 |
| [src/dashboard.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L2078) | 2078 |
| [src/index.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L550) | 550, 636, 787, 798, 858, 859, 877, 1386, 1490, 1546, 1553, 1632, 1652, 1675, 1730, 1787, 1798, 1826, 1864, 1897, 1967, 2094, 2100, 2129, 2482, 2493, 2510, 2545, 2558, 2562, 2649, 2685, 2693, 2714, 2727, 2752, 2768, 2769, 2819, 2854, 2900, 2902, 2939, 2957, 2989, 3132, 3230, 3346, 3379, 3528, 3589 |
| [src/pages/CirclePage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/CirclePage.tsx#L391) | 391, 548 |
| [src/pages/CollegePage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/CollegePage.tsx#L160) | 160 |
| [src/pages/CollegeReviewsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/CollegeReviewsPage.tsx#L91) | 91, 92, 170 |
| [src/pages/ConnectionsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/ConnectionsPage.tsx#L78) | 78, 88, 117, 245 |
| [src/pages/CrewPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/CrewPage.tsx#L222) | 222, 230, 556, 575 |
| [src/pages/DashboardPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/DashboardPage.tsx#L400) | 400, 407, 488, 822, 826, 830 |
| [src/pages/FieldPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/FieldPage.tsx#L7) | 7, 15 |
| [src/pages/InternshipApplyPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/InternshipApplyPage.tsx#L240) | 240, 294, 334, 342 |
| [src/pages/JoinPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/JoinPage.tsx#L30) | 30, 32, 46 |
| [src/pages/OpportunitySectionPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/OpportunitySectionPage.tsx#L52) | 52, 108 |
| [src/pages/StudentProfilePage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/StudentProfilePage.tsx#L247) | 247 |
| [src/pages/TeamPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/TeamPage.tsx#L425) | 425 |
| [src/pages/TermsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/TermsPage.tsx#L87) | 87, 123, 217 |
| [index.html](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/index.html#L11) | 11, 14, 18, 21, 27, 48 |
| [docs/mockups/dashboard-redesign.html](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/docs/mockups/dashboard-redesign.html#L6) | 6, 307, 344, 394, 445 |
| [src/assessments/api.ts](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/assessments/api.ts#L152) | 152 |
| [src/lib/dataAccess.ts](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/lib/dataAccess.ts#L2294) | 2294, 2347 |
| [src/lib/seo.ts](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/lib/seo.ts#L6) | 6, 8, 19, 27, 34 |

### 15 · Cream and oversized serif

No cream hero with oversized italic serif text was identified. Switched display faces and removed italic styling from the footer tagline.

| File | Original lines |
|---|---|
| [src/experience.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/experience.css#L176) | 176 |

### 16 · Body and UI sizes

Raised small functional labels and increased the size of body text. Form controls, captions, nav labels, dates, chips, counts and printable resume content have a separate scale.

| File | Original lines |
|---|---|
| [src/components/AccountMenu.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/AccountMenu.tsx#L161) | 161 |
| [src/components/HomeSidebar.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/HomeSidebar.tsx#L86) | 86 |
| [src/components/NotificationBell.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/NotificationBell.tsx#L71) | 71 |
| [src/components/auth/auth.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/auth/auth.css#L43) | 43, 49 |
| [src/components/circle/CircleDirectorySearch.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/circle/CircleDirectorySearch.tsx#L103) | 103 |
| [src/components/circle/CircleYourProfile.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/circle/CircleYourProfile.tsx#L89) | 89, 101 |
| [src/components/college.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/college.css#L74) | 74 |
| [src/components/home/CirclePreview.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/home/CirclePreview.tsx#L60) | 60, 71 |
| [src/components/opportunities/ListingCards.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/opportunities/ListingCards.tsx#L114) | 114 |
| [src/components/opportunities/PosterFrame.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/opportunities/PosterFrame.tsx#L59) | 59 |
| [src/components/resume/ResumeDescriptor.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/resume/ResumeDescriptor.tsx#L12) | 12 |
| [src/dashboard.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L263) | 263, 618, 982, 1044, 1116, 1420, 1438, 1448, 1532, 1727, 1776, 1942, 2339, 3012, 3181, 3558, 3574, 3698, 3721, 3730, 3755, 3763, 3770, 3773, 3814, 3836, 3841, 3860, 4188, 4408, 4574, 4729, 4783 |
| [src/discovery.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/discovery.css#L117) | 117, 150, 198, 235, 304, 317, 347 |
| [src/experience.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/experience.css#L33) | 33, 84 |
| [src/index.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L232) | 232, 1078, 1131, 1182, 1279, 1298, 1299, 1301, 1312, 1844, 2171, 3096, 3104, 3296, 4104, 4208, 4219, 4238, 4312, 4315, 4330, 4391, 4412, 4420, 4481, 4503, 4707, 4760, 4770 |
| [src/pages/LoginPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/LoginPage.tsx#L532) | 532 |
| [src/pages/SignupPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/SignupPage.tsx#L431) | 431 |
| [src/pages/directory.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/directory.css#L64) | 64, 65, 76, 111, 144, 146, 158 |
| [src/pages/opportunity.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/opportunity.css#L56) | 56, 76, 93, 94, 107 |
| [src/pages/pulse.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/pulse.css#L52) | 52, 53, 94, 95 |
| [src/polish.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/polish.css#L66) | 66, 67 |
| [docs/mockups/dashboard-redesign.html](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/docs/mockups/dashboard-redesign.html#L73) | 73, 234 |

### 17 · Contrast and spacing

Updated recurring gray values and placeholders, separated reading sections from controls, and reduced line lengths on policies. Browser evidence appears in the verification section above.

| File | Original lines |
|---|---|
| [src/components/CollegeSearch.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/CollegeSearch.tsx#L402) | 402 |
| [src/components/DuCampusNetwork.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/DuCampusNetwork.tsx#L105) | 105 |
| [src/components/Footer.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/Footer.tsx#L53) | 53 |
| [src/components/resume/resume.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/components/resume/resume.css#L79) | 79 |
| [src/dashboard.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/dashboard.css#L34) | 34, 687 |
| [src/discovery.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/discovery.css#L287) | 287 |
| [src/experience.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/experience.css#L179) | 179, 181, 183, 184, 190, 191, 209, 216, 218 |
| [src/index.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/index.css#L231) | 231, 335, 452, 517, 863, 1107, 2363, 2969, 2970, 3841, 3871, 3902, 3911, 3921, 4103, 4218, 4261, 4272, 4411, 4728, 4732, 4735 |
| [src/pages/ExplorePage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/ExplorePage.tsx#L145) | 145 |
| [src/pages/MyApplicationsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/MyApplicationsPage.tsx#L55) | 55 |
| [src/pages/PrivacyPolicyPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/PrivacyPolicyPage.tsx#L40) | 40, 50 |
| [src/pages/SettingsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/SettingsPage.tsx#L145) | 145 |
| [src/pages/TermsPage.tsx](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/TermsPage.tsx#L39) | 39, 49 |
| [src/pages/directory.css](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/src/pages/directory.css#L21) | 21, 92, 138 |
| [tailwind.config.js](https://github.com/NEERcoder/dshreloaded/blob/2b97b94fa34da48740100342f42437422d0a64f9/tailwind.config.js#L26) | 26, 27 |

