/**
 * Excel / CSV / ZIP export of one internship's JAVLIN applications.
 *
 * Everything is generated in the admin's browser from the immutable snapshots returned
 * by admin_export_internship_applications (which verifies admin on the server). Nothing
 * is uploaded or stored; there is no bucket and no temporary file.
 *
 * Guarantees this module is tested for (scripts/application-export-check.mjs):
 *   - questions and answers are exported from each application's OWN snapshot;
 *   - multiple-choice and long-text answers are kept whole;
 *   - external resumes are exported as their original URL, never downloaded;
 *   - a resume that cannot be turned into a PDF is reported, never silently dropped;
 *   - CSV is RFC-4180 quoted and formula-injection guarded;
 *   - batches are small and the run can be aborted; an over-large export fails loudly;
 *   - a failure throws — it never yields a file that looks successful.
 *
 * Pure module (no DOM, no Supabase): the page fetch is injected.
 */
import { buildWorkbookBytes, buildZip, encodeText, sanitizeCellText, type SheetSpec, type SheetRow, type ZipEntry } from "../xlsx";
import { buildResumePdf } from "../resume/pdfBytes";
import { PROVIDER_LABEL } from "../resume/schema";
import { formatAnswer, type QaSnapshotItem } from "./questions";
import type { ApplicationRecord, ExportCursor } from "../applicationAccess";

export const EXPORT_BATCH_SIZE = 50;
/** Hard ceiling: the whole export is assembled in browser memory (stored ZIP, ~5 KB/PDF ≈ 25 MB at the cap). */
export const EXPORT_MAX_APPLICATIONS = 5000;

export class ExportError extends Error {
  constructor(message: string) { super(message); this.name = "ExportError"; }
}

const STATUS_LABEL: Record<string, string> = {
  submitted: "Submitted", under_review: "Under Review", shortlisted: "Shortlisted", selected: "Selected", rejected: "Rejected", withdrawn: "Withdrawn",
};

/** `2026-11-30 14:05 IST` — how admins read a time. */
export function istTimestamp(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(ms));
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${g("year")}-${g("month")}-${g("day")} ${g("hour") === "24" ? "00" : g("hour")}:${g("minute")} IST`;
}

/** ASCII-only, filesystem-safe stem. */
export function safeStem(value: string, fallback: string, max = 50): string {
  const s = value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, max);
  return s || fallback;
}

export function exportStem(internshipTitle: string, now: Date = new Date()): string {
  const d = now.toISOString().slice(0, 10);
  return `JAVLIN_${safeStem(internshipTitle, "Internship", 50)}_Applications_${d}`;
}

/** `Asha_Kapoor_1a2b3c4d.pdf`; the application id fragment makes it unique, a counter covers fragment clashes. */
export function resumeFileName(applicantName: string, applicationId: string, used: Set<string>): string {
  const base = `${safeStem(applicantName, "Applicant", 40)}_${applicationId.replace(/[^0-9a-f]/gi, "").slice(0, 8) || "app"}`;
  let name = `${base}.pdf`;
  for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base}_${i}.pdf`;
  used.add(name.toLowerCase());
  return name;
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------
const FORMULA_LEAD = /^[=+\-@\t\r]/;

/** RFC 4180 field. A leading = + - @ tab or CR gets an apostrophe so a spreadsheet shows text, not a formula. */
export function csvField(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (typeof value !== "number" && FORMULA_LEAD.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCsv(headers: string[], rows: SheetRow[]): string {
  // BOM so Excel opens UTF-8 names correctly; CRLF per RFC 4180.
  return "\uFEFF" + [headers, ...rows].map((r) => r.map(csvField).join(",")).join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------------------
// Sheets
// ---------------------------------------------------------------------------
export type ResumeOutcome = { file: string | null; note: string };

const FIXED_HEADERS = [
  "Internship", "Internship ID", "Application ID", "Applicant name", "Email", "Phone (only if the student chose to share it)",
  "College", "Course", "Year of study", "Graduation year", "Submitted at (IST)", "Status",
  "Resume type", "Resume title", "External resume URL", "External resume provider", "Resume file in ZIP",
];

type QuestionColumn = { key: string; header: string };

/** One column per distinct (question id, text) across every snapshot, in first-seen order. */
export function questionColumns(apps: ApplicationRecord[]): QuestionColumn[] {
  const seen = new Map<string, QuestionColumn>();
  const headerCount = new Map<string, number>();
  for (const a of apps) {
    for (const q of a.qa) {
      const key = `${q.questionId}\u0000${q.text}`;
      if (seen.has(key)) continue;
      const n = (headerCount.get(q.text) ?? 0) + 1;
      headerCount.set(q.text, n);
      seen.set(key, { key, header: n === 1 ? q.text : `${q.text} (${n})` });
    }
  }
  return [...seen.values()];
}

const cap = (s: string) => (s.length > 32000 ? `${s.slice(0, 32000)} … [truncated: ${s.length} characters in total]` : s);

export function buildApplicationSheets(
  apps: ApplicationRecord[],
  resumeOutcomes: Map<string, ResumeOutcome>,
  generatedAt: Date,
  internshipTitle: string
) {
  const qcols = questionColumns(apps);
  const headers = [...FIXED_HEADERS, ...qcols.map((c) => c.header)];
  const rows: SheetRow[] = apps.map((a) => {
    const byKey = new Map(a.qa.map((q) => [`${q.questionId}\u0000${q.text}`, q]));
    const outcome = resumeOutcomes.get(a.id);
    const resumeCell = a.resumeType === "external"
      ? "External link — not downloaded (see URL)"
      : outcome?.file ?? `NOT GENERATED: ${outcome?.note ?? "no PDF was requested"}`;
    return [
      a.internshipTitle, a.internshipId, a.id, a.applicant.fullName, a.applicant.email,
      a.applicant.phoneShared ? a.applicant.phone ?? "" : "",
      a.applicant.college, a.applicant.course, a.applicant.yearOfStudy ?? "", a.applicant.graduationYear ?? "",
      istTimestamp(a.submittedAt), STATUS_LABEL[a.status] ?? a.status,
      a.resumeType === "builder" ? "JAVLIN Resume Builder" : "External link", a.resumeTitle,
      a.resumeType === "external" ? a.externalResumeUrl ?? "" : "",
      a.resume.kind === "external" ? PROVIDER_LABEL[a.resume.provider] : "",
      resumeCell,
      ...qcols.map((c) => { const q = byKey.get(c.key); return q ? cap(formatAnswer(q)) : ""; }),
    ];
  });

  const answerRows: SheetRow[] = apps.flatMap((a) =>
    a.qa.map((q: QaSnapshotItem) => [
      a.id, a.applicant.fullName, q.questionId, q.text, q.type, q.required ? "Yes" : "No", q.options ? q.options.join("; ") : "", cap(formatAnswer(q)),
    ])
  );

  const applications: SheetSpec = { name: "Applications", headers, rows };
  const answers: SheetSpec = {
    name: "Answers",
    headers: ["Application ID", "Applicant name", "Question ID", "Question (as asked)", "Type", "Required", "Options offered", "Answer"],
    rows: answerRows,
  };
  const notes: SheetSpec = {
    name: "Notes",
    headers: ["Note"],
    rows: [
      [`Internship: ${internshipTitle}`],
      [`Generated: ${istTimestamp(generatedAt.toISOString())}`],
      [`Applications in this file: ${apps.length}`],
      ["Questions and answers are exactly as each student saw and submitted them; later edits to the questions do not change them."],
      ["External resume links are the URLs students submitted. JAVLIN did not download them and cannot guarantee they are still shared or unchanged."],
      ["Outbound clicks on company-website internships are not applications and are not in this file."],
    ],
  };
  return { applications, answers, notes, csv: toCsv(headers, rows), questionColumnCount: qcols.length };
}

// ---------------------------------------------------------------------------
// README for the ZIP
// ---------------------------------------------------------------------------
export function buildReadme(p: {
  internshipTitle: string; generatedAt: Date; total: number; builderPdfs: number; external: number; issues: string[]; pdfFiles: number;
}): string {
  const lines = [
    "JAVLIN — internship applications export",
    "======================================",
    "",
    `Internship : ${p.internshipTitle}`,
    `Generated  : ${istTimestamp(p.generatedAt.toISOString())}`,
    `Applications: ${p.total}`,
    "",
    "Contents",
    "--------",
    "Applications.xlsx   One row per application, with each question as a column. A second sheet, Answers,",
    "                    lists every answer in long form linked by Application ID.",
    "Applications.csv    The same Applications sheet as UTF-8 CSV.",
    `Resumes/            ${p.pdfFiles} PDF file(s), one per application that used a JAVLIN Resume Builder resume.`,
    "                    Each PDF is generated from the resume exactly as it was when the student applied.",
    "",
    "External resumes",
    "----------------",
    `${p.external} application(s) used an external resume link (Google Drive, Google Docs, Canva or another site).`,
    "Those documents were NOT downloaded and are not in this ZIP. The original link each student submitted is in",
    "the 'External resume URL' column. They remain hosted by their original providers: the student controls",
    "sharing, so a link can be private, changed or deleted after they applied. JAVLIN cannot verify it.",
    "",
    "Notes",
    "-----",
    "* PDFs use standard fonts. Characters outside the Latin alphabet (for example Devanagari) appear as '?' in the",
    "  PDF; the full text is in the spreadsheet.",
    "* Statuses are as of the generation time above.",
    "* Outbound clicks on company-website internships are not applications and are not included.",
    "* Nothing in this export is stored by JAVLIN. It was generated in your browser and is not retained.",
    "",
    "Problems with this export",
    "-------------------------",
    ...(p.issues.length ? p.issues.map((i) => `* ${i}`) : ["None. Every builder resume was converted to a PDF and every application is listed."]),
    "",
  ];
  return lines.join("\r\n");
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------
export type ExportProgress = { fetched: number; phase: "fetching" | "building" };
export type ExportOutput = {
  xlsx: Uint8Array;
  zip: Uint8Array | null;
  csv: string;
  counts: { applications: number; pdfs: number; external: number; issues: number };
  issues: string[];
  stem: string;
};

type PageFetcher = (cursor: ExportCursor, limit: number) => Promise<{ data: ApplicationRecord[]; error: string | null }>;

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

export async function runApplicationExport(opts: {
  internshipTitle: string;
  fetchPage: PageFetcher;
  includeZip: boolean;
  onProgress?: (p: ExportProgress) => void;
  signal?: { aborted: boolean };
  batchSize?: number;
  maxApplications?: number;
  now?: Date;
  /** Injectable for tests (to force a PDF failure). */
  makePdf?: typeof buildResumePdf;
}): Promise<ExportOutput> {
  const now = opts.now ?? new Date();
  const batch = opts.batchSize ?? EXPORT_BATCH_SIZE;
  const max = opts.maxApplications ?? EXPORT_MAX_APPLICATIONS;
  const makePdf = opts.makePdf ?? buildResumePdf;
  const apps: ApplicationRecord[] = [];
  const outcomes = new Map<string, ResumeOutcome>();
  const entries: ZipEntry[] = [];
  const issues: string[] = [];
  const usedNames = new Set<string>();
  let cursor: ExportCursor = { at: null, id: null };
  let pdfs = 0;
  let external = 0;

  for (;;) {
    if (opts.signal?.aborted) throw new ExportError("The export was cancelled.");
    const page = await opts.fetchPage(cursor, batch);
    if (page.error) throw new ExportError(`The export failed while loading applications: ${page.error} No file was created.`);
    if (!page.data.length) break;
    if (apps.length + page.data.length > max) {
      throw new ExportError(`This internship has more than ${max.toLocaleString()} applications, which is more than can be exported safely in one go. No file was created.`);
    }

    for (const a of page.data) {
      apps.push(a);
      if (a.resumeType === "external") {
        external++;
        if (!a.externalResumeUrl || !/^https:\/\//.test(a.externalResumeUrl)) {
          issues.push(`Application ${a.id}: the external resume link is missing or invalid.`);
        }
        continue;
      }
      if (!opts.includeZip) { outcomes.set(a.id, { file: null, note: "ZIP not requested" }); continue; }
      try {
        if (a.resume.kind !== "builder") throw new Error("the stored resume snapshot is not a builder resume");
        const pdf = makePdf(a.resume.content, a.resume.template, a.resume.title);
        const file = resumeFileName(a.applicant.fullName, a.id, usedNames);
        entries.push({ name: `Resumes/${file}`, data: pdf.bytes });
        outcomes.set(a.id, { file: `Resumes/${file}`, note: "" });
        pdfs++;
        if (pdf.replacedChars > 0) issues.push(`Application ${a.id} (${a.applicant.fullName}): ${pdf.replacedChars} non-Latin character(s) shown as '?' in the PDF; the full text is in the spreadsheet.`);
      } catch (err) {
        const reason = err instanceof Error ? err.message : "unknown error";
        outcomes.set(a.id, { file: null, note: reason });
        issues.push(`Application ${a.id} (${a.applicant.fullName}): PDF could not be generated (${reason}).`);
      }
    }
    opts.onProgress?.({ fetched: apps.length, phase: "fetching" });
    const last = page.data[page.data.length - 1];
    cursor = { at: last.submittedAt, id: last.id };
    if (page.data.length < batch) break;
    await tick(); // keep the tab responsive between batches
  }

  opts.onProgress?.({ fetched: apps.length, phase: "building" });
  const sheets = buildApplicationSheets(apps, outcomes, now, opts.internshipTitle);
  const xlsx = buildWorkbookBytes([sheets.applications, sheets.answers, sheets.notes]);
  const stem = exportStem(opts.internshipTitle, now);

  let zip: Uint8Array | null = null;
  if (opts.includeZip) {
    zip = buildZip([
      { name: "Applications.xlsx", data: xlsx },
      { name: "Applications.csv", data: encodeText(sheets.csv) },
      { name: "README.txt", data: encodeText(buildReadme({ internshipTitle: opts.internshipTitle, generatedAt: now, total: apps.length, builderPdfs: pdfs, external, issues, pdfFiles: pdfs })) },
      ...entries,
    ]);
  }
  return { xlsx, zip, csv: sheets.csv, counts: { applications: apps.length, pdfs, external, issues: issues.length }, issues, stem };
}

/** Re-exported so sanitising stays in one place for any caller that builds ad-hoc cells. */
export { sanitizeCellText };
