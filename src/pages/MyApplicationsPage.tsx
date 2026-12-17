import { useCallback, useEffect, useState } from "react";
import PageShell from "../components/PageShell";
import Icon from "../components/Icon";
import ResumeModal from "../components/resume/ResumeModal";
import StatusBadge from "../components/applications/StatusBadge";
import SubmittedApplicationView from "../components/applications/SubmittedApplicationView";
import { useAuth } from "../context/AuthContext";
import { Link } from "../lib/router";
import { listMyApplications, withdrawApplication, type ApplicationRecord } from "../lib/applicationAccess";

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

/** /applications — the student's real JAVLIN applications (never external redirects) and their status. */
export default function MyApplicationsPage() {
  const { user, loading: authLoading } = useAuth();
  const [apps, setApps] = useState<ApplicationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [setupMissing, setSetupMissing] = useState(false);
  const [view, setView] = useState<ApplicationRecord | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const r = await listMyApplications();
      setApps(r.data); setError(r.error); setSetupMissing(r.setupMissing);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not load your applications. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { if (authLoading) return; if (!user) { setLoading(false); return; } void reload(); }, [authLoading, user, reload]);

  async function withdraw(a: ApplicationRecord) {
    setBusy(a.id);
    try {
      const r = await withdrawApplication(a.id);
      setConfirm(null);
      if (r.error) setError(r.error); else { setError(null); await reload(); }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not withdraw this application.");
    } finally {
      setBusy(null);
    }
  }

  const shell = (children: React.ReactNode) => (
    <PageShell title="My applications | JAVLIN" description="Internships you applied to through JAVLIN and their status." backgroundPreset="opportunities">
      <div className="container-px mx-auto max-w-3xl py-6 sm:py-10">
        <Link href="/opportunities/internships" className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-brand-blue hover:underline">
          <Icon name="arrow-left" className="h-4 w-4" /> Internships
        </Link>
        <h1 className="mt-4 text-2xl font-extrabold text-ink-900">My applications</h1>
        <p className="mt-1 text-sm text-ink-600">Applications you submitted through JAVLIN. Internships that apply on the company’s own website are not listed here.</p>
        {children}
      </div>
    </PageShell>
  );

  if (authLoading || loading) return shell(<div className="mt-6 h-32 animate-pulse rounded-2xl bg-surface-pale" aria-busy="true" />);
  if (!user) return shell(<div className="card mt-6 p-6 text-center"><Link href="/login?next=%2Fapplications" className="btn-primary inline-flex min-h-[44px] px-5 text-sm font-bold">Log in to see your applications</Link></div>);
  if (setupMissing) return shell(<div className="card mt-6 p-6 text-sm text-ink-600">Applications are not switched on for this JAVLIN project yet.</div>);

  return shell(
    <>
      {error && <p role="alert" className="mt-4 rounded-lg bg-brand-red-soft px-3 py-2 text-[13px] text-brand-red-ink">{error}</p>}
      {error && apps.length === 0 ? null : apps.length === 0 ? (
        <div className="card mt-6 p-8 text-center">
          <p className="font-extrabold text-ink-900">No applications yet</p>
          <p className="mt-1 text-sm text-ink-600">When you apply to an internship with JAVLIN, it shows up here with its status.</p>
          <Link href="/opportunities/internships" className="btn-primary mt-4 inline-flex min-h-[44px] px-4 text-[13px] font-bold">Browse internships</Link>
        </div>
      ) : (
        <ul className="mt-5 grid gap-3">
          {apps.map((a) => (
            <li key={a.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="break-words text-[15px] font-extrabold text-ink-900">{a.internshipTitle}</h2>
                  <p className="text-[13px] text-ink-600">{a.organization}</p>
                  <p className="mt-1 text-[12.5px] text-ink-600">Submitted {fmtDate(a.submittedAt)} · Resume: {a.resumeTitle} ({a.resumeType === "builder" ? "JAVLIN resume" : "link"})</p>
                </div>
                <StatusBadge status={a.status} />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button type="button" onClick={() => setView(a)} className="btn-outline-blue btn-xs min-h-[40px] px-3 text-[12.5px] font-bold">View submitted application</button>
                {["submitted", "under_review", "shortlisted"].includes(a.status) && (confirm === a.id ? (
                  <span className="flex items-center gap-1.5">
                    <button type="button" disabled={busy === a.id} onClick={() => void withdraw(a)} className="btn-danger btn-xs min-h-[40px] px-3 text-[12.5px] font-bold">Confirm withdraw</button>
                    <button type="button" onClick={() => setConfirm(null)} className="btn-ghost btn-xs min-h-[40px] px-2 text-[12.5px] font-bold">Keep</button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setConfirm(a.id)} className="btn-ghost btn-xs min-h-[40px] px-3 text-[12.5px] font-bold text-brand-red-ink">Withdraw</button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      {view && (
        <ResumeModal title={`Submitted · ${view.internshipTitle}`} wide onClose={() => setView(null)}>
          <p className="mb-4 rounded-lg bg-brand-blue-pale px-3 py-2 text-[12.5px] text-ink-700">This is exactly what you submitted. Changing your resume or the internship’s questions later does not change it.</p>
          <SubmittedApplicationView app={view} />
        </ResumeModal>
      )}
    </>
  );
}
