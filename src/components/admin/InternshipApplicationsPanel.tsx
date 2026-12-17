import { useCallback, useEffect, useRef, useState } from "react";
import ResumeModal from "../resume/ResumeModal";
import StatusBadge from "../applications/StatusBadge";
import SubmittedApplicationView from "../applications/SubmittedApplicationView";
import {
  ADMIN_SETTABLE_STATUSES, APPLICATION_STATUSES, adminExportPage, adminGetApplication, adminGetHistory, adminGetStats,
  adminListApplications, adminSetStatus, statusLabel,
  type ApplicantRow, type ApplicationRecord, type ApplicationStatus, type InternshipStats, type StatusHistoryEntry,
} from "../../lib/applicationAccess";
import { ExportError, runApplicationExport, type ExportOutput } from "../../lib/applications/exportBuilder";
import { downloadBlob } from "../../lib/xlsx";

const PAGE_SIZE = 20;
const fmt = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
};

/**
 * Admin → Applications. Real JAVLIN applications only. Outbound clicks on company-website
 * internships are not recorded anywhere, so they cannot appear here or be mistaken for
 * applications. Every read goes through admin-checked RPCs/RLS; hiding this tab is not the control.
 */
export default function InternshipApplicationsPanel({ onMessage }: { onMessage: (m: string) => void }) {
  const [stats, setStats] = useState<InternshipStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<InternshipStats | null>(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const r = await adminGetStats();
      setStats(r.data); setError(r.error);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not load internship application statistics.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void loadStats(); }, [loadStats]);

  if (selected) {
    return <ApplicantsView internship={selected} onBack={() => { setSelected(null); void loadStats(); }} onMessage={onMessage} />;
  }

  return (
    <div>
      <p className="eyebrow">Internships</p>
      <h2 className="mt-2 text-2xl font-extrabold text-ink-900">Applications</h2>
      <p className="mt-1 max-w-2xl text-sm text-ink-500">
        Applications submitted through “Apply with JAVLIN”. Internships that apply on the company website are not applications here — JAVLIN does not record those clicks.
      </p>
      {error && <p role="alert" className="mt-4 rounded-lg bg-brand-red-soft px-3 py-2 text-[13px] text-brand-red-ink">{error}</p>}
      {loading ? <div className="mt-6 h-32 animate-pulse rounded-xl bg-surface-pale" aria-busy="true" /> : stats.length === 0 && !error ? (
        <div className="card mt-6 p-8 text-center text-sm text-ink-600">No internship uses “Apply with JAVLIN” yet. Choose that application method when editing an internship.</div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-surface-border bg-white">
          <table className="w-full min-w-[640px] text-left text-[13px]">
            <thead className="bg-surface-soft text-[11.5px] font-extrabold uppercase tracking-wider text-ink-500">
              <tr><th className="px-3 py-2.5">Internship</th><th className="px-3 py-2.5">Method</th><th className="px-3 py-2.5 text-right">Applications</th><th className="px-3 py-2.5 text-right">Under review</th><th className="px-3 py-2.5 text-right">Shortlisted</th><th className="px-3 py-2.5 text-right">Selected</th><th className="px-3 py-2.5 text-right">Rejected</th><th className="px-3 py-2.5" /></tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {stats.map((s) => (
                <tr key={s.internshipId}>
                  <td className="px-3 py-2.5"><p className="font-bold text-ink-900">{s.title}</p><p className="text-[12px] text-ink-500">{s.organization}</p></td>
                  <td className="px-3 py-2.5">{s.applicationMode === "javlin" ? "JAVLIN" : <span title="Switched to the company website; past applications are kept">Company site (history)</span>}</td>
                  <td className="px-3 py-2.5 text-right font-bold">{s.total}</td>
                  <td className="px-3 py-2.5 text-right">{s.underReview}</td><td className="px-3 py-2.5 text-right">{s.shortlisted}</td>
                  <td className="px-3 py-2.5 text-right">{s.selected}</td><td className="px-3 py-2.5 text-right">{s.rejected}</td>
                  <td className="px-3 py-2.5 text-right"><button type="button" onClick={() => setSelected(s)} className="btn-outline-blue btn-xs min-h-[36px] px-3 text-[12.5px] font-bold">Open</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ApplicantsView({ internship, onBack, onMessage }: { internship: InternshipStats; onBack: () => void; onMessage: (m: string) => void }) {
  const [status, setStatus] = useState<ApplicationStatus | "">("");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [newestFirst, setNewestFirst] = useState(true);
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<ApplicantRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ app: ApplicationRecord; history: StatusHistoryEntry[] } | null>(null);
  const [exporting, setExporting] = useState<null | { kind: "xlsx" | "zip"; fetched: number }>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportDone, setExportDone] = useState<ExportOutput | null>(null);
  const abort = useRef({ aborted: false });

  useEffect(() => { const t = setTimeout(() => { setDebounced(search); setPage(0); }, 300); return () => clearTimeout(t); }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await adminListApplications({ internshipId: internship.internshipId, status: status || null, search: debounced, newestFirst, limit: PAGE_SIZE, offset: page * PAGE_SIZE });
      setRows(r.data.rows); setTotal(r.data.total); setError(r.error);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not load internship applications.");
    } finally {
      setLoading(false);
    }
  }, [internship.internshipId, status, debounced, newestFirst, page]);
  useEffect(() => { void load(); }, [load]);

  async function open(id: string) {
    try {
      const [a, h] = await Promise.all([adminGetApplication(id), adminGetHistory(id)]);
      if (a.error || !a.data) { setError(a.error ?? "Application not found."); return; }
      if (h.error) setError(h.error);
      setDetail({ app: a.data, history: h.data });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not open this application.");
    }
  }

  async function runExport(kind: "xlsx" | "zip") {
    if (exporting) return;
    setExportError(null); setExportDone(null);
    abort.current = { aborted: false };
    setExporting({ kind, fetched: 0 });
    try {
      const out = await runApplicationExport({
        internshipTitle: internship.title,
        includeZip: kind === "zip",
        signal: abort.current,
        onProgress: (p) => setExporting({ kind, fetched: p.fetched }),
        fetchPage: (cursor, limit) => adminExportPage(internship.internshipId, cursor, limit).then((r) => ({ data: r.data, error: r.error })),
      });
      const bytes = kind === "zip" ? out.zip : out.xlsx;
      if (!bytes) throw new ExportError("The export produced no file.");
      downloadBlob(new Blob([bytes as unknown as BlobPart], { type: kind === "zip" ? "application/zip" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${out.stem}.${kind}`);
      setExportDone(out);
      onMessage(`Exported ${out.counts.applications} application${out.counts.applications === 1 ? "" : "s"}.`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "The export failed. No file was created.");
    } finally {
      setExporting(null);
    }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <button type="button" onClick={onBack} className="text-xs font-black uppercase tracking-wider text-brand-blue hover:underline">← All internships</button>
      <h2 className="mt-2 text-2xl font-extrabold text-ink-900">{internship.title}</h2>
      <p className="text-sm text-ink-500">{internship.organization} · {internship.total} application{internship.total === 1 ? "" : "s"} · {internship.applicationMode === "javlin" ? "Apply with JAVLIN" : "Now applies on the company website (history kept)"}</p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void runExport("xlsx")} disabled={!!exporting} className="btn-outline-blue min-h-[44px] px-4 text-[13px] font-bold disabled:opacity-60">Download Excel</button>
        <button type="button" onClick={() => void runExport("zip")} disabled={!!exporting} className="btn-primary min-h-[44px] px-4 text-[13px] font-bold disabled:opacity-60">Download ZIP</button>
        {exporting && (
          <span role="status" className="flex items-center gap-2 text-[12.5px] text-ink-700">
            Preparing {exporting.kind === "zip" ? "ZIP" : "Excel"}… {exporting.fetched} application{exporting.fetched === 1 ? "" : "s"} processed
            <button type="button" onClick={() => { abort.current.aborted = true; }} className="font-bold text-brand-red-ink hover:underline">Cancel</button>
          </span>
        )}
      </div>
      <p className="mt-1 text-[12px] text-ink-500">Generated in your browser from the submitted copies. Nothing is stored. Builder resumes become PDFs; external resumes are listed as links, not downloaded.</p>
      {exportError && <p role="alert" className="mt-3 rounded-lg bg-brand-red-soft px-3 py-2 text-[13px] text-brand-red-ink">{exportError}</p>}
      {exportDone && (
        <div role="status" className="mt-3 rounded-lg bg-brand-blue-pale px-3 py-2 text-[13px] text-ink-800">
          Downloaded {exportDone.counts.applications} application{exportDone.counts.applications === 1 ? "" : "s"}
          {exportDone.zip ? ` · ${exportDone.counts.pdfs} resume PDF${exportDone.counts.pdfs === 1 ? "" : "s"} · ${exportDone.counts.external} external link${exportDone.counts.external === 1 ? "" : "s"}` : ""}.
          {exportDone.issues.length > 0 && (
            <details className="mt-1"><summary className="cursor-pointer font-bold text-brand-red-ink">{exportDone.issues.length} issue{exportDone.issues.length === 1 ? "" : "s"} to review (also listed in the file)</summary>
              <ul className="mt-1 list-disc pl-5 text-[12.5px]">{exportDone.issues.slice(0, 20).map((i) => <li key={i}>{i}</li>)}{exportDone.issues.length > 20 && <li>…and {exportDone.issues.length - 20} more</li>}</ul>
            </details>
          )}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-end gap-3">
        <div className="min-w-[200px] flex-1">
          <label htmlFor="app-search" className="field-label">Search</label>
          <input id="app-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, email or college" className="field-input" />
        </div>
        <div>
          <label htmlFor="app-status" className="field-label">Status</label>
          <select id="app-status" value={status} onChange={(e) => { setStatus(e.target.value as ApplicationStatus | ""); setPage(0); }} className="field-input">
            <option value="">All statuses</option>
            {APPLICATION_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </div>
        <button type="button" onClick={() => { setNewestFirst((v) => !v); setPage(0); }} className="btn-ghost min-h-[44px] px-3 text-[13px] font-bold">{newestFirst ? "Newest first ↓" : "Oldest first ↑"}</button>
      </div>

      {error && <p role="alert" className="mt-4 rounded-lg bg-brand-red-soft px-3 py-2 text-[13px] text-brand-red-ink">{error}</p>}
      <div className="mt-4 overflow-x-auto rounded-xl border border-surface-border bg-white">
        <table className="w-full min-w-[640px] text-left text-[13px]">
          <thead className="bg-surface-soft text-[11.5px] font-extrabold uppercase tracking-wider text-ink-500">
            <tr><th className="px-3 py-2.5">Applicant</th><th className="px-3 py-2.5">Applied</th><th className="px-3 py-2.5">Resume</th><th className="px-3 py-2.5">Status</th><th className="px-3 py-2.5" /></tr>
          </thead>
          <tbody className="divide-y divide-surface-border">
            {loading ? <tr><td colSpan={5} className="px-3 py-6 text-center text-ink-500">Loading…</td></tr> : rows.length === 0 ? (
              <tr><td colSpan={5} className="px-3 py-8 text-center text-ink-500">{total === 0 && !debounced && !status ? "No applications yet." : "No applications match."}</td></tr>
            ) : rows.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2.5"><p className="font-bold text-ink-900">{r.applicantName}</p><p className="text-[12px] text-ink-500">{r.applicantEmail}{r.applicantCollege ? ` · ${r.applicantCollege}` : ""}</p></td>
                <td className="px-3 py-2.5 whitespace-nowrap">{fmt(r.submittedAt)}</td>
                <td className="px-3 py-2.5">{r.resumeType === "builder" ? "JAVLIN resume" : "External link"}<p className="text-[12px] text-ink-500">{r.resumeTitle}</p></td>
                <td className="px-3 py-2.5"><StatusBadge status={r.status} /></td>
                <td className="px-3 py-2.5 text-right"><button type="button" onClick={() => void open(r.id)} className="btn-outline-blue btn-xs min-h-[36px] px-3 text-[12.5px] font-bold">View</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-between text-[13px] text-ink-600">
        <span>{total} application{total === 1 ? "" : "s"}</span>
        <span className="flex items-center gap-2">
          <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="btn-ghost min-h-[40px] px-3 font-bold disabled:opacity-40">Previous</button>
          Page {page + 1} of {pages}
          <button type="button" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)} className="btn-ghost min-h-[40px] px-3 font-bold disabled:opacity-40">Next</button>
        </span>
      </div>

      {detail && (
        <DetailModal
          key={detail.app.id} app={detail.app} history={detail.history}
          onClose={() => setDetail(null)}
          onChanged={async (msg) => { onMessage(msg); await load(); await open(detail.app.id); }}
        />
      )}
    </div>
  );
}

function DetailModal({ app, history, onClose, onChanged }: { app: ApplicationRecord; history: StatusHistoryEntry[]; onClose: () => void; onChanged: (msg: string) => Promise<void> }) {
  const [status, setStatus] = useState<ApplicationStatus>(app.status === "withdrawn" ? "submitted" : app.status);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const withdrawn = app.status === "withdrawn";

  async function save() {
    setSaving(true); setError(null);
    try {
      const r = await adminSetStatus(app.id, status, note);
      if (r.error) setError(r.error); else { setNote(""); await onChanged(`Status set to ${statusLabel(status)}.`); }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not update the application status.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ResumeModal title={`${app.applicant.fullName} · ${app.internshipTitle}`} wide onClose={onClose}>
      <div className="mb-5 rounded-xl border border-surface-border p-3">
        <div className="flex flex-wrap items-end gap-3">
          <div><p className="text-[11.5px] text-ink-500">Current status</p><StatusBadge status={app.status} /></div>
          {withdrawn ? <p className="text-[12.5px] text-ink-600">Withdrawn by the student. It can no longer be changed.</p> : (
            <>
              <div>
                <label htmlFor="set-status" className="field-label">Change status</label>
                <select id="set-status" value={status} onChange={(e) => setStatus(e.target.value as ApplicationStatus)} className="field-input">
                  {ADMIN_SETTABLE_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </div>
              <div className="min-w-[160px] flex-1">
                <label htmlFor="status-note" className="field-label">Note (optional, admins only)</label>
                <input id="status-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className="field-input" />
              </div>
              <button type="button" disabled={saving || status === app.status} onClick={() => void save()} className="btn-primary min-h-[44px] px-4 text-[13px] font-bold disabled:opacity-50">{saving ? "Saving…" : "Update"}</button>
            </>
          )}
        </div>
        {error && <p role="alert" className="mt-2 text-[12.5px] font-medium text-brand-red-ink">{error}</p>}
        {history.length > 0 && (
          <details className="mt-3 text-[12.5px] text-ink-700"><summary className="cursor-pointer font-bold">Status history ({history.length})</summary>
            <ul className="mt-1.5 grid gap-1">{history.map((h) => (
              <li key={h.id}>{fmt(h.changedAt)} — {h.fromStatus ? `${statusLabel(h.fromStatus)} → ` : ""}{statusLabel(h.toStatus)} <span className="text-ink-500">({h.changedByRole})</span>{h.note ? ` — “${h.note}”` : ""}</li>
            ))}</ul>
          </details>
        )}
      </div>
      <SubmittedApplicationView app={app} />
    </ResumeModal>
  );
}
