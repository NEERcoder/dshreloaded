import { lazy, Suspense } from "react";
import { usePageMeta } from "../hooks/usePageMeta";
import { useAuth } from "../context/AuthContext";
import Student, { List } from "./Student";
import "./assessment.css";
const Admin = lazy(() => import("./Admin"));
export default function Page({ path }: { path: string }) {
  const { user, isAdmin, loading } = useAuth();
  const admin = path === "/admin/assessments";
  usePageMeta({
    title: admin ? "Manage assessments | JAVLIN" :
      path === "/assessments" ? "My assessments | JAVLIN" : "Assessment | JAVLIN",
    description: admin ? "Create assessments and review submissions." :
      "Check assessment eligibility, complete a test or review your submission.",
    noIndex: true,
  });
  return (
    <main id="main-content" tabIndex={-1} className="ax-root">
      <div className="ax">
        <header className="ax-row">
          <img src="/brand/javlin-logo-transparent.png" alt="JAVLIN" />
          <a href={admin ? "/admin" : "/dashboard"}>
            {admin ? "Admin" : "Dashboard"} →
          </a>
        </header>
        {loading ? (
          <p role="status">Checking account…</p>
        ) : !user ? (
          <section className="ax-card">
            <h1>Assessments</h1>
            <a
              href={
                admin ? "/admin" : "/login?next=" + encodeURIComponent(path)
              }
            >
              Sign in to continue →
            </a>
          </section>
        ) : admin ? (
          isAdmin ? (
            <Suspense fallback="Loading assessments…">
              <Admin />
            </Suspense>
          ) : (
            <p>Admin access required.</p>
          )
        ) : path === "/assessments" ? (
          <List />
        ) : (
          <Student key={user.id + path} id={path.split("/")[2]} />
        )}
      </div>
    </main>
  );
}
