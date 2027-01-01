import { lazy, Suspense, useContext, useEffect, useState } from "react";
import SectionBoundary from "./components/SectionBoundary";
import { RouteFocus, SkipLink } from "./components/NavigationAccess";
import { Link, RouterProvider, useLocation } from "./lib/router";
import { CursorProvider } from "./context/CursorContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { markRedirectPath } from "./lib/markRedirect";
import PageTransition from "./components/PageTransition";
import { NotificationProvider } from "./components/NotificationBell";
import PushForeground from "./components/PushForeground";
import PageShell, { SectionShellContext } from "./components/PageShell";
import {
  isFeedScrollRoot,
  selectedEventId,
  isSectionCanvasRoot,
  isSectionPath,
  isSectionTabPath,
} from "./lib/sidebarNav";
import { useIsDesktop } from "./hooks/useIsDesktop";
import Navbar from "./components/Navbar";
import HomeSidebar from "./components/HomeSidebar";
import SectionTabs from "./components/SectionTabs";
import MobileSectionBar from "./components/MobileSectionBar";
import { useSectionSwipe } from "./hooks/useSectionSwipe";
import { SectionSearchProvider } from "./context/SectionSearchContext";
import Footer from "./components/Footer";
import HomeOverview from "./components/home/HomeOverview";
import { isOpportunityCategoryParam } from "./lib/opportunityRoute";
import { isJavlinPage } from "./lib/javlinRoute";
const ExplorePage = lazy(() => import("./pages/ExplorePage"));
const CollegePage = lazy(() => import("./pages/CollegePage"));
const JoinPage = lazy(() => import("./pages/JoinPage"));
const AssessmentPage = lazy(() => import("./assessments/Page"));
const OpportunityDetailPage = lazy(() => import("./pages/OpportunityDetailPage"));
const FieldPage = lazy(() => import("./pages/FieldPage"));
const CrewPage = lazy(() => import("./pages/CrewPage"));
const CirclePage = lazy(() => import("./pages/CirclePage"));
const ConnectionsPage = lazy(() => import("./pages/ConnectionsPage"));
const StudentProfilePage = lazy(() => import("./pages/StudentProfilePage"));
const PulsePage = lazy(() => import("./pages/PulsePage"));
const OpportunitySectionPage = lazy(() => import("./pages/OpportunitySectionPage"));
const EventsPage = lazy(() => import("./pages/EventsPage"));
const CollegeReviewsPage = lazy(() => import("./pages/CollegeReviewsPage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const SignupPage = lazy(() => import("./pages/SignupPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const Tickets=lazy(()=>import("./pages/Passes"));
const StudentTools=lazy(()=>import("./pages/StudentTools"));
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

function MarkRedirect() {
  const { navigate } = useLocation();
  const { user, loading } = useAuth();
  useEffect(() => {
    // Old MARK links become profile links: signed-in students land on their own
    // profile (where the record workspace now lives); signed-out visitors go to
    // sign-in, as the old page's gate did.
    if (loading) return;
    navigate(markRedirectPath(user?.id), { replace: true });
  }, [navigate, user, loading]);
  return null;
}

/**
 * The homepage feed. It is the shell's content whenever no section is picked,
 * and it is the only place these pillars are composed.
 */
function HomeFeed() {
  return <HomeOverview />;
}

/**
 * Route → component, the single mapping both layouts use. `/` resolves to the
 * homepage feed so the shell and the standalone router never disagree.
 */
function RouteContent({ path }: { path: string }) {
  const inShell = useContext(SectionShellContext);
  // The desktop footer is already mounted while the dashboard bundle downloads.
  const loading = <div className={`container-px mx-auto max-w-5xl py-10 text-base text-ink-700${path === "/dashboard" ? " min-h-screen" : ""}`} role="status">Loading page…</div>;
  let page: React.ReactNode;

  if (path === "/assessments" || path === "/admin/assessments" || path.startsWith("/assessment/")) page = <AssessmentPage key={path} path={path} />;
  else if (path === "/field") page = <FieldPage />;
  else if (path === "/crew") page = <CrewPage />;
  else if (path === "/circle") page = <CirclePage />;
  // Before the /circle/:id match, or "connections" is read as a user id.
  else if (path === "/circle/connections") page = <ConnectionsPage />;
  else if (path.startsWith("/circle/")) page = <StudentProfilePage key={path} userId={path.replace("/circle/", "").replace(/\/$/, "")} />;
  else if (path === "/mark") page = <MarkRedirect />;
  else if (path === "/pulse") page = <PulsePage />;
  // The Events destination also matches future detail paths; those nested paths
  // deliberately do not show the primary section row.
  else if (path === "/events" || path.startsWith("/events/")) page = <EventsPage />;
  else if (path === "/hackathons" || path.startsWith("/hackathons/"))
    page = <OpportunitySectionPage section="hackathons" />;
  else if (path === "/college-reviews") page = <CollegeReviewsPage />;
  else if (["/explore", "/colleges", "/college-videos", "/mentors"].includes(path)) page = <ExplorePage key={path} path={path} />;
  else if (path.startsWith("/explore/")) page = <CollegePage key={path} slug={path.replace("/explore/", "").replace(/\/$/, "")} />;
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
  else if (["/messages","/certificates"].includes(path)||path.startsWith("/certificate/")) page=<StudentTools key={path} path={path}/>;
  else if(path==="/tickets")page=<Tickets/>;
  else if (path === "/dashboard") page = <DashboardPage />;
  else if (path.startsWith("/teams/")) page = <TeamPage teamId={path.replace("/teams/", "").replace(/\/$/, "")} />;
  else if (path === "/terms" || path === "/terms-and-conditions") page = <TermsPage />;
  else if (path === "/privacy" || path === "/privacy-policy") page = <PrivacyPolicyPage />;
  else if (path === "/settings") page = <SettingsPage />;
  // Resume Builder / External Resume management — reached from the Internships section.
  else if (path.startsWith("/apply/")) {
    // Apply with JAVLIN: only internships an admin set to that mode ever link here.
    const id = path.replace("/apply/", "").replace(/\/$/, "");
    page = <InternshipApplyPage key={id} internshipId={id} />;
  } else if (path === "/applications") page = <MyApplicationsPage />;
  else if (path === "/resumes") page = <ResumesPage />;
  else if (path === "/") page = <HomeFeed />;
  else page = (
    <PageShell title="Page not found | JAVLIN" description="Find a college, browse events or return home." noIndex>
      <section className="missing-page">
        <p>404</p>
        <h1>Page not found</h1>
        <p>This link may be out of date. Try one of these pages.</p>
        <nav aria-label="Find a page">
          <Link href="/">Home</Link><Link href="/explore">Find a college</Link><Link href="/events">Events</Link>
        </nav>
      </section>
    </PageShell>
  );

  return (
    <Suspense fallback={inShell ? loading : <main id="main-content" tabIndex={-1}>{loading}</main>}>
      <RouteFocus path={path} />
      <SectionBoundary key={path} area="page">{page}</SectionBoundary>
    </Suspense>
  );
}

/**
 * The shared shell keeps the navbar, primary section row and desktop rail in
 * place while route content changes. A page rendered here gets
 * `SectionShellContext` so its own PageShell drops duplicate chrome and keeps
 * only any required navbar clearance.
 *
 * The seven primary browse pages use this shell at every width; the rail stays
 * hidden on phones. Other rail destinations join the shell on desktop only.
 */
function SectionShell({ path }: { path: string }) {
  // The desktop rail is open by default; the navbar hamburger collapses it and
  // the content reclaims the gutter. Phones use the drawer instead, so this
  // state only ever affects lg+.
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const isHome = path === "/";
  const { search } = useLocation();
  const hasTabs = isSectionTabPath(path);
  const eventDetail = path === "/events" && !!selectedEventId(search);
  const navySection = isSectionCanvasRoot(path);
  const jvPage = isJavlinPage(path);
  const browseHeader = hasTabs && !isHome;
  // Feed sections use a fixed-height shell so the card column is the only thing
  // that scrolls. Circle remains a long page with its footer.
  const feedLocked = isFeedScrollRoot(path, search) && !jvPage;
  useSectionSwipe();

  return (
    <div
      className={`${isHome ? "homepage-canvas" : "page-canvas"} relative flex min-h-screen flex-col ${
        navySection ? "shell-sections navy-canvas" : ""
      }${feedLocked ? " shell-locked feed-locked" : ""}${path === "/circle" ? " circle-root" : ""}${
        jvPage ? " jv-shell" : ""} ${browseHeader ? "browse-header" : ""
      } ${eventDetail ? "event-detail-page" : ""} ${sidebarOpen ? "rail-open" : "rail-closed"}`}
    >
      <Navbar sidebarOpen={sidebarOpen} onToggleSidebar={() => setSidebarOpen((v) => !v)} />
      <div
        className={`relative z-10 mx-auto flex w-full max-w-[1400px] flex-1 gap-6 lg:px-6 ${
          sidebarOpen ? "lg:pl-64" : ""
        }${hasTabs ? " shell-row" : ""}`}
      >
        {sidebarOpen && <HomeSidebar />}
        <main id="main-content" tabIndex={-1} className={`min-w-0 flex-1${navySection ? " section-navy" : ""}`}>
          <SectionSearchProvider path={path}>
            {hasTabs && !eventDetail ? <SectionTabs /> : null}
            <PageTransition variant="section">
              <SectionShellContext.Provider value={true}>
                <RouteContent path={path} />
              </SectionShellContext.Provider>
            </PageTransition>
          </SectionSearchProvider>
        </main>
      </div>
      {isHome || feedLocked ? null : <Footer />}
    </div>
  );
}

function AppRouter() {
  const { path } = useLocation();
  const isDesktop = useIsDesktop();

  // The seven primary browse pages share one persistent shell at every width.
  // Legacy rail destinations still join it on desktop; details, profiles, auth,
  // admin and legal routes keep their standalone layout.
  const inShell = isSectionTabPath(path) || (isDesktop && isSectionPath(path));

  if (path === "/notifications") return <SectionShell path="/" />;
  if (inShell) return <SectionShell path={path} />;

  return <PageTransition><RouteContent path={path} /></PageTransition>;
}

export default function App() {
  return (
    <RouterProvider>
      <AuthProvider>
        <CursorProvider>
          <NotificationProvider>
            <SkipLink />
            <PushForeground />
            <AppRouter />
            <MobileSectionBar />
          </NotificationProvider>
        </CursorProvider>
      </AuthProvider>
    </RouterProvider>
  );
}