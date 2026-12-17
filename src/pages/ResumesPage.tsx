import { useCallback, useEffect, useMemo, useState } from "react";
import PageShell from "../components/PageShell";
import Icon from "../components/Icon";
import ResumeBuilder from "../components/resume/ResumeBuilder";
import ExternalResumeForm from "../components/resume/ExternalResumeForm";
import ResumeModal from "../components/resume/ResumeModal";
import { ResumeSheet } from "../components/resume/ResumeTemplates";
import { DefaultBadge, resumeTypeLabel } from "../components/resume/ResumeDescriptor";
import { useAuth } from "../context/AuthContext";
import { Link, useLocation } from "../lib/router";
import { sanitizeExternalUrl } from "../lib/urlSafety";
import {
  deleteResume,
  listMyResumes,
  pickDefaultResume,
  setDefaultResume,
  type ResumeRecord,
} from "../lib/resumeAccess";
import { printResume } from "../lib/resume/print";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

/**
 * Student resume management, reached from the Internships section.
 *   /resumes                      the list
 *   /resumes?new=builder|external create
 *   /resumes?edit=<id>            edit one
 * `&return=<opportunityId>` sends the student back to that internship's application
 * after saving. Only a UUID is accepted there, so it cannot be used as an
 * open redirect.
 */
export default function ResumesPage() {
  const { user, loading: authLoading } = useAuth();
  const { search, navigate } = useLocation();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const newKind = params.get("new");
  const editId = params.get("edit");
  const rawReturn = params.get("return");
  const returnTo = rawReturn && UUID.test(rawReturn) ? rawReturn : null;

  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [setupMissing, setSetupMissing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [preview, setPreview] = useState<ResumeRecord | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const r = await listMyResumes();
      setResumes(r.data);
      setSetupMissing(r.setupMissing);
      setError(r.error);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not load your resumes. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    void reload();
  }, [authLoading, user, reload]);

  const effectiveDefault = pickDefaultResume(resumes);
  const editing = editId ? resumes.find((r) => r.id === editId) ?? null : null;

  const afterSave = async (saved: ResumeRecord) => {
    setNotice(null);
    if (returnTo) {
      navigate(`/apply/${returnTo}`);
      return;
    }
    // Refresh first so the list never flashes the pre-save state.
    await reload();
    navigate("/resumes");
    setNotice(`“${saved.title}” saved.`);
  };
  const closeEditor = () => navigate(returnTo ? `/apply/${returnTo}` : "/resumes");

  async function makeDefault(r: ResumeRecord) {
    setBusyId(r.id);
    try {
      const res = await setDefaultResume(r.id);
      if (res.error) setError(res.error);
      else {
        setNotice(`“${r.title}” is now your default resume.`);
        await reload();
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not update your default resume.");
    } finally {
      setBusyId(null);
    }
  }
  async function remove(r: ResumeRecord) {
    setBusyId(r.id);
    try {
      const res = await deleteResume(r.id);
      setConfirmDelete(null);
      if (res.error) setError(res.error);
      else {
        setNotice(`“${r.title}” deleted.`);
        await reload();
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not delete this resume.");
    } finally {
      setBusyId(null);
    }
  }

  async function downloadPdf(r: ResumeRecord) {
    if (!r.content || !r.template) return;
    setError(null);
    try {
      await printResume(r.content, r.template, r.title);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not open the PDF print view.");
    }
  }

  const shell = (children: React.ReactNode, title = "My resumes | JAVLIN") => (
    <PageShell title={title} description="Build a JAVLIN resume or add an existing one, then apply to internships faster." backgroundPreset="opportunities">
      <div className="container-px mx-auto max-w-5xl py-6 sm:py-10">
        <Link href="/opportunities/internships" className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-brand-blue hover:underline">
          <Icon name="arrow-left" className="h-4 w-4" /> Internships
        </Link>
        {children}
      </div>
    </PageShell>
  );

  if (authLoading || loading) {
    return shell(<div className="mt-6 h-40 animate-pulse rounded-2xl bg-surface-pale" aria-busy="true" aria-label="Loading resumes" />);
  }

  if (!user) {
    return shell(
      <div className="card mt-6 p-6 text-center">
        <h1 className="text-xl font-extrabold text-ink-900">Sign in to manage your resumes</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-ink-600">Create your resume once and reuse it on every internship. Shoot your shot.</p>
        <Link href="/login" className="btn-primary mt-4 inline-flex min-h-[44px] justify-center px-5 text-sm font-bold">Log in</Link>
      </div>
    );
  }

  if (setupMissing) {
    return shell(
      <div className="card mt-6 p-6">
        <h1 className="text-xl font-extrabold text-ink-900">Resumes are not switched on yet</h1>
        <p className="mt-2 text-sm text-ink-600">The database tables for resumes have not been set up on this JAVLIN project. Internship applications still work through the official links.</p>
      </div>
    );
  }

  // ----- Editors -----
  if (newKind === "builder" || (editing && editing.kind === "builder")) {
    return shell(
      <>
        <h1 className="mt-4 text-2xl font-extrabold text-ink-900">{editing ? "Edit resume" : "Create your JAVLIN resume"}</h1>
        <p className="mt-1 text-sm text-ink-600">Fill it in once. We save it and reuse it every time you apply.</p>
        <div className="mt-5">
          <ResumeBuilder key={editing?.id ?? "new"} initial={editing} onSaved={afterSave} onCancel={closeEditor} />
        </div>
      </>,
      "Resume builder | JAVLIN"
    );
  }
  if (newKind === "external" || (editing && editing.kind === "external")) {
    return shell(
      <>
        <h1 className="mt-4 text-2xl font-extrabold text-ink-900">{editing ? "Replace resume link" : "Use an existing resume"}</h1>
        <p className="mt-1 text-sm text-ink-600">Add a link to a resume you already have. Nothing is uploaded to JAVLIN.</p>
        <div className="mt-5 card p-4 sm:p-6">
          <ExternalResumeForm key={editing?.id ?? "new"} initial={editing} onSaved={afterSave} onCancel={closeEditor} />
        </div>
      </>,
      "Add resume link | JAVLIN"
    );
  }
  if (editId && !editing) {
    return shell(
      <div className="card mt-6 p-6">
        <h1 className="text-xl font-extrabold text-ink-900">Resume not found</h1>
        <Link href="/resumes" className="btn-outline-blue mt-4 inline-flex min-h-[44px] px-4 text-sm font-bold">Back to my resumes</Link>
      </div>
    );
  }

  const withReturn = (q: string) => `/resumes?${q}${returnTo ? `&return=${returnTo}` : ""}`;

  // ----- List -----
  return shell(
    <>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">My resumes</h1>
          <p className="mt-1 text-sm text-ink-600">Create it once, then apply to internships in a couple of taps.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={withReturn("new=builder")} className="btn-primary min-h-[44px] px-4 text-[13px] font-bold">Create JAVLIN resume</Link>
          <Link href={withReturn("new=external")} className="btn-outline-blue min-h-[44px] px-4 text-[13px] font-bold">Use existing resume</Link>
        </div>
      </div>

      {effectiveDefault && (
        <p className="mt-4 rounded-xl bg-brand-blue-pale px-4 py-2.5 text-[13px] text-ink-700">
          <strong className="text-ink-900">Apply with JAVLIN suggests “{effectiveDefault.title}”</strong> unless you pick another one when you apply.
        </p>
      )}
      {notice && <p role="status" className="mt-3 rounded-lg bg-brand-blue-pale px-3 py-2 text-[13px] font-medium text-brand-blue-dark">{notice}</p>}
      {error && <p role="alert" className="mt-3 rounded-lg bg-brand-red-soft px-3 py-2 text-[13px] font-medium text-brand-red-ink">{error}</p>}

      {error && resumes.length === 0 ? null : resumes.length === 0 ? (
        <div className="card mt-5 p-8 text-center">
          <p className="text-base font-extrabold text-ink-900">No resume yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-ink-600">Build one in a few minutes, or paste a link to the one you already have. No PDF upload needed.</p>
        </div>
      ) : (
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {resumes.map((r) => {
            const safe = sanitizeExternalUrl(r.externalUrl);
            const isDefault = effectiveDefault?.id === r.id;
            return (
              <li key={r.id} className="card flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="break-words text-[15px] font-extrabold text-ink-900">{r.title}</h2>
                    <p className="mt-0.5 text-[12.5px] text-ink-600">{resumeTypeLabel(r)}</p>
                    <p className="text-[11.5px] text-ink-500">Updated {fmtDate(r.updatedAt)}</p>
                  </div>
                  {isDefault && <DefaultBadge />}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {r.kind === "builder" ? (
                    <>
                      <button type="button" onClick={() => setPreview(r)} className="btn-outline-blue btn-xs min-h-[40px] px-3 text-[12.5px] font-bold">Preview</button>
                      <button type="button" onClick={() => void downloadPdf(r)} className="btn-outline-blue btn-xs min-h-[40px] px-3 text-[12.5px] font-bold">Download PDF</button>
                    </>
                  ) : (
                    safe && <a href={safe} target="_blank" rel="noopener noreferrer" className="btn-outline-blue btn-xs min-h-[40px] px-3 text-[12.5px] font-bold">Open link <Icon name="external" className="h-3.5 w-3.5" /></a>
                  )}
                  <Link href={`/resumes?edit=${r.id}`} className="btn-ghost btn-xs min-h-[40px] px-3 text-[12.5px] font-bold">{r.kind === "builder" ? "Edit" : "Replace link"}</Link>
                  {!isDefault && (
                    <button type="button" disabled={busyId === r.id} onClick={() => void makeDefault(r)} className="btn-ghost btn-xs min-h-[40px] px-3 text-[12.5px] font-bold">Set default</button>
                  )}
                  {confirmDelete === r.id ? (
                    <span className="flex items-center gap-1.5">
                      <button type="button" disabled={busyId === r.id} onClick={() => void remove(r)} className="btn-danger btn-xs min-h-[40px] px-3 text-[12.5px] font-bold">Confirm delete</button>
                      <button type="button" onClick={() => setConfirmDelete(null)} className="btn-ghost btn-xs min-h-[40px] px-2 text-[12.5px] font-bold">Keep</button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setConfirmDelete(r.id)} className="btn-ghost btn-xs min-h-[40px] px-3 text-[12.5px] font-bold text-brand-red-ink">Delete</button>
                  )}
                </div>
                {confirmDelete === r.id && (
                  <p className="mt-2 text-[11.5px] text-ink-500">Applications you already made keep their own copy of this resume.</p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-8 text-[13px] text-ink-600">
        Applied through JAVLIN? See the status of your submissions in{" "}
        <Link href="/applications" className="font-bold text-brand-blue hover:underline">My applications</Link>.
      </p>

      {preview?.content && preview.template && (
        <ResumeModal title={preview.title} wide onClose={() => setPreview(null)}>
          <ResumeSheet content={preview.content} template={preview.template} />
        </ResumeModal>
      )}
    </>
  );
}
