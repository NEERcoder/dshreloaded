import { lazy, Suspense, useEffect, useState } from "react";
import { RouterProvider, useLocation } from "./lib/router";
import { CursorProvider } from "./context/CursorContext";
import { AuthProvider } from "./context/AuthContext";
import PageTransition from "./components/PageTransition";
import PushForeground from "./components/PushForeground";
import { SectionShellContext } from "./components/PageShell";
import { isFeedScrollRoot, isSectionPath, isSectionTabPath } from "./lib/sidebarNav";
import { useIsDesktop } from "./hooks/useIsDesktop";
import Navbar from "./components/Navbar";
import HomeSidebar from "./components/HomeSidebar";
import SectionTabs from "./components/SectionTabs";
import Hero from "./components/Hero";
import FeaturedOpportunityTicker from "./components/FeaturedOpportunityTicker";
import Footer from "./components/Footer";
import InteractiveDotGrid from "./components/InteractiveDotGrid";
import FieldPreview from "./components/home/FieldPreview";
import CrewPreview from "./components/home/CrewPreview";
import CirclePreview from "./components/home/CirclePreview";
import MarkPreview from "./components/home/MarkPreview";
import PulsePreview from "./components/home/PulsePreview";
import ReviewsPreview from "./components/home/ReviewsPreview";
import OrganizerCta from "./components/home/OrganizerCta";
import JoinPreview from "./components/home/JoinPreview";
import { isOpportunityCategoryParam } from "./lib/opportunityRoute";
const ExplorePage = lazy(() => import("./pages/ExplorePage"));
const CollegePage = lazy(() => import("./pages/CollegePage"));
const JoinPage = lazy(() => import("./pages/JoinPage"));
const OpportunityDetailPage = lazy(() => import("./pages/OpportunityDetailPage"));
const FieldPage = lazy(() => import("./pages/FieldPage"));
const CrewPage = lazy(() => import("./pages/CrewPage"));
const CirclePage = lazy(() => import("./pages/CirclePage"));
const ConnectionsPage = lazy(() => import("./pages/ConnectionsPage"));
const StudentProfilePage = lazy(() => import("./pages/StudentProfilePage"));
const MarkPage = lazy(() => import("./pages/MarkPage"));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage"));
const PulsePage = lazy(() => import("./pages/PulsePage"));
const OpportunitySectionPage = lazy(() => import("./pages/OpportunitySectionPage"));
const EventsPage = lazy(() => import("./pages/EventsPage"));
const CollegeReviewsPage = lazy(() => import("./pages/CollegeReviewsPage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const SignupPage = lazy(() => import("./pages/SignupPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const TeamPage = lazy(() => import("./pages/TeamPage"));
const TermsPage = lazy(() => import("./pages/TermsPage"));
const PrivacyPolicyPage = lazy(() => import("./pages/PrivacyPolicyPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const ResumesPage = lazy(() => import("./pages/ResumesPage"));
const InternshipApplyPage = lazy(() => import("./pages/InternshipApplyPage"));
const MyApplicationsPage = lazy(() => import("./pages/MyApplicationsPage"));

function HomeRedirect() {
  const { navigate } = useLocation();
  useEffect(() => navigate("/", { replace: true }), [navigate]);
  return null;
}

function InternshipsRedirect() {
  const { navigate } = useLocation();
  useEffect(() => navigate("/opportunities/internships", { replace: true }), [navigate]);
  return null;
}

/**
 * The homepage feed. It is the shell's content whenever no section is picked,
 * and it is the only place these pillars are composed.
 */
function HomeFeed() {
  return (
    <>
      {/* 1. HERO — the front door and the six-area launcher */}
      <Hero />

      {/* 2. TRENDING — what is happening right now */}
      <FeaturedOpportunityTicker />

      {/* 3. Content islands — one per pillar, each on its own surface */}
      <FieldPreview />
      <CirclePreview />
      <CrewPreview />
      <MarkPreview />
      <PulsePreview />
      <ReviewsPreview />
      <OrganizerCta />
      <JoinPreview />
    </>
  );
}

/**
 * Route → component, the single mapping both layouts use. `/` resolves to the
 * homepage feed so the shell and the standalone router never disagree.
 */
function RouteContent({ path }: { path: string }) {
  let page: React.ReactNode;

  if (path === "/dot-grid") page = <InteractiveDotGrid />;
  else if (path === "/field") page = <FieldPage />;
  else if (path === "/crew") page = <CrewPage />;
  else if (path === "/circle") page = <CirclePage />;
  // Before the /circle/:id match, or "connections" is read as a user id.
  else if (path === "/circle/connections") page = <ConnectionsPage />;
  else if (path.startsWith("/circle/")) page = <StudentProfilePage userId={path.replace("/circle/", "").replace(/\/$/, "")} />;
  else if (path === "/mark") page = <MarkPage />;
  else if (path === "/notifications") page = <NotificationsPage />;
  else if (path === "/pulse") page = <PulsePage />;
  // Dedicated destinations for the two areas the redesign adds. The nested form
  // is matched too so a future `/events/<id>` link can only ever land here — the
  // tab above marks itself active for the same prefix (see `activeSectionTab`).
  else if (path === "/events" || path.startsWith("/events/")) page = <EventsPage />;
  else if (path === "/hackathons" || path.startsWith("/hackathons/"))
    page = <OpportunitySectionPage section="hackathons" />;
  else if (path === "/college-reviews") page = <CollegeReviewsPage />;
  else if (path === "/explore") page = <ExplorePage />;
  else if (path.startsWith("/explore/")) page = <CollegePage slug={path.replace("/explore/", "").replace(/\/$/, "")} />;
  else if (path === "/join") page = <JoinPage />;
  else if (path.startsWith("/join/")) page = <JoinPage roleId={path.replace("/join/", "").replace(/\/$/, "")} />;
  else if (path === "/aim") {
    page = <HomeRedirect />;
  }
  else if (path === "/opportunities") page = <InternshipsRedirect />;
  else if (path.startsWith("/opportunities/")) {
    // One path, two meanings: the four known slugs are category filters, and
    // anything else on this path is an opportunity id — which keeps the
    // category route intact while making a pasted detail link refreshable.
    const param = path.replace("/opportunities/", "").replace(/\/$/, "");
    page = isOpportunityCategoryParam(param) ? (
      <OpportunitySectionPage section={param} />
    ) : (
      <OpportunityDetailPage opportunityId={param} />
    );
  }
  else if (path === "/admin") page = <AdminPage />;
  else if (path === "/login" || path === "/signin") page = <LoginPage />;
  else if (path === "/signup" || path === "/register") page = <SignupPage />;
  else if (path === "/reset-password") page = <ResetPasswordPage />;
  else if (path === "/dashboard") page = <DashboardPage />;
  else if (path.startsWith("/teams/")) page = <TeamPage teamId={path.replace("/teams/", "").replace(/\/$/, "")} />;
  else if (path === "/terms" || path === "/terms-and-conditions") page = <TermsPage />;
  else if (path === "/privacy" || path === "/privacy-policy") page = <PrivacyPolicyPage />;
  else if (path === "/settings") page = <SettingsPage />;
  // Resume Builder / External Resume management — reached from the Internships section.
  else if (path.startsWith("/apply/")) {
    // Apply with JAVLIN: only internships an admin set to that mode ever link here.
    const id = path.replace("/apply/", "").replace(/\/$/, "");
    page = (
      <Suspense fallback={null}>
        <InternshipApplyPage key={id} internshipId={id} />
      </Suspense>
    );
  } else if (path === "/applications") {
    page = (
      <Suspense fallback={null}>
        <MyApplicationsPage />
      </Suspense>
    );
  } else if (path === "/resumes") page = (
    <Suspense fallback={null}>
      <ResumesPage />
    </Suspense>
  );
  else page = <HomeFeed />;

  return (
    <Suspense fallback={<div className="container-px mx-auto max-w-5xl py-10 text-sm text-ink-500" aria-busy="true">Loading page…</div>}>
      {page}
    </Suspense>
  );
}

/**
 * The desktop shell: navbar and rail mounted once, the selected section swapped
 * inside `<main>`. A rail destination renders the real page component — same
 * queries, guards and loading states — with `SectionShellContext` on so its own
 * PageShell drops the duplicate navbar/canvas/footer and keeps only the
 * fixed-navbar clearance. Only the content container animates, so the sidebar
 * and top bar never move.
 *
 * `/` always renders here. On phones the rail is `display:none` inside its own
 * component, so that is the homepage markup exactly as it was before; every
 * other destination only joins the shell at the rail's own `lg` breakpoint and
 * keeps its standalone page below it.
 */
function SectionShell({ path }: { path: string }) {
  // The desktop rail is open by default; the navbar hamburger collapses it and
  // the content reclaims the gutter. Phones use the drawer instead, so this
  // state only ever affects lg+.
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const isHome = path === "/";
  const hasTabs = isSectionTabPath(path);
  // Seven of the eight sections paint the feed inside a fixed-height shell so
  // the card column is the only thing that scrolls. CIRCLE is excluded, and with
  // it goes the footer suppression below — its directory still ends in the
  // footer, which is why the footer is conditional rather than deleted.
  const feedLocked = isFeedScrollRoot(path);

  return (
    <div
      className={`${isHome ? "homepage-canvas" : "page-canvas"} relative flex min-h-screen flex-col ${
        hasTabs ? "shell-sections navy-canvas" : ""
      }${feedLocked ? " shell-locked feed-locked" : ""}${path === "/circle" ? " circle-root" : ""} ${
        sidebarOpen ? "rail-open" : "rail-closed"
      }`}
    >
      {/* The dot field is one CSS radial-gradient on this wrapper. The canvas
          particle grid is deliberately not mounted here: it costs an animation
          frame on every scroll for decoration a background paint gives free. */}
      <Navbar sidebarOpen={sidebarOpen} onToggleSidebar={() => setSidebarOpen((v) => !v)} />
      {/* The eight section tabs, above the rail-and-content row so the shell
          reads taskbar → tabs → sidebar + page. `PageShell` renders the same row
          for a section page that is standing alone (phones, nested profile
          routes), and both ask `isSectionTabPath`, so exactly one appears. */}
      {hasTabs ? <SectionTabs /> : null}
      <div
        className={`relative z-10 mx-auto flex w-full max-w-[1400px] flex-1 gap-6 lg:px-6 ${
          sidebarOpen ? "lg:pl-64" : ""
        }${hasTabs ? " shell-row" : ""}`}
      >
        {sidebarOpen && <HomeSidebar />}
        <main className={`min-w-0 flex-1${hasTabs ? " section-navy" : ""}`}>
          <PageTransition variant="section">
            <SectionShellContext.Provider value={true}>
              <RouteContent path={path} />
            </SectionShellContext.Provider>
          </PageTransition>
        </main>
      </div>
      {feedLocked ? null : <Footer />}
    </div>
  );
}

function AppRouter() {
  const { path } = useLocation();
  const isDesktop = useIsDesktop();

  // Home always lives in the shell; the rail's other destinations join it on
  // desktop only. Everything else — details, profiles, auth, admin, legal —
  // keeps its standalone page and the full-route transition.
  const inShell = path === "/" || (isDesktop && isSectionPath(path));

  if (inShell) return <SectionShell path={path} />;

  return <PageTransition><RouteContent path={path} /></PageTransition>;
}

export default function App() {
  return (
    <RouterProvider>
      <AuthProvider>
        <CursorProvider>
          <PushForeground />
          <AppRouter />
        </CursorProvider>
      </AuthProvider>
    </RouterProvider>
  );
}