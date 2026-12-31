/**
 * Data access for the JAVLIN-mode internship application system.
 *
 * DATABASE OBJECTS EXPECTED (supabase_manual/migrations/034–038):
 *   opportunities.application_mode                        034
 *   internship_questions (admin read) + RPC
 *     admin_replace_internship_questions                  035
 *   internship_applications, internship_application_status_history, RPCs
 *     get_internship_application_form, submit_internship_application,
 *     withdraw_internship_application                     036
 *   RPCs admin_set_application_status, admin_internship_application_stats,
 *     admin_list_internship_applications                  037
 *   RPC admin_export_internship_applications              038
 *
 * Rules (same as dataAccess.ts / resumeAccess.ts):
 *   - No user id, admin flag or status is ever sent from the client: the database reads
 *     auth.uid() and checks admin_users itself. These functions are convenience, not security.
 *   - explicit columns, never select("*"); never throw; a missing migration is reported
 *     as `setupMissing`, not a raw database error.
 */
import { supabase, isSupabaseConfigured, type ViewerCheck } from "./supabase";
import {
  draftsToRpc,
  normalizeQa,
  type AnswerMap,
  type DraftQuestion,
  type FormQuestion,
  type QaSnapshotItem,
  type QuestionType,
  isQuestionType,
} from "./applications/questions";
import { normalizeResume, isExternalProvider, isTemplateId, type ExternalProvider, type ResumeContent, type TemplateId } from "./resume/schema";

export type AppResult<T> = { data: T; error: string | null; setupMissing: boolean; code?: string };

export type ApplicationStatus = "submitted" | "under_review" | "shortlisted" | "selected" | "rejected" | "withdrawn";
export const APPLICATION_STATUSES: { id: ApplicationStatus; label: string }[] = [
  { id: "submitted", label: "Submitted" },
  { id: "under_review", label: "Under review" },
  { id: "shortlisted", label: "Shortlisted" },
  { id: "selected", label: "Selected" },
  { id: "rejected", label: "Rejected" },
  { id: "withdrawn", label: "Withdrawn" },
];
export const ADMIN_SETTABLE_STATUSES = APPLICATION_STATUSES.filter((s) => s.id !== "withdrawn");
export const statusLabel = (s: string) => APPLICATION_STATUSES.find((x) => x.id === s)?.label ?? s;
const isStatus = (v: unknown): v is ApplicationStatus => APPLICATION_STATUSES.some((s) => s.id === v);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string) => UUID.test(v);

function ok<T>(data: T): AppResult<T> { return { data, error: null, setupMissing: false }; }
function fail<T>(data: T, error: unknown): AppResult<T> {
  const e = (error ?? {}) as { code?: string; message?: string };
  const m = typeof e.message === "string" ? e.message : "";
  const setupMissing =
    e.code === "42P01" || e.code === "PGRST205" || e.code === "PGRST202" || e.code === "42883" ||
    /relation .* does not exist|schema cache|could not find the function/i.test(m);
  let text = "Something went wrong. Please try again.";
  if (setupMissing) text = "Applications are not set up on this JAVLIN database yet.";
  else if (/not_javlin_mode/.test(m)) text = "This internship now applies on the company website.";
  else if (/closed:/.test(m)) text = "This internship is no longer accepting applications.";
  else if (/profile_incomplete/.test(m)) text = "Complete your JAVLIN profile before applying.";
  else if (/resume_not_found/.test(m)) text = "That resume could not be found. Pick another one.";
  else if (/invalid_answer/.test(m)) text = "One of your answers is not valid. Please check your answers.";
  else if (e.code === "42501") text = "You do not have permission to do that.";
  else if (/no longer be withdrawn/.test(m)) text = "This application can no longer be withdrawn.";
  else if (/withdrawn application cannot be changed/i.test(m)) text = "A withdrawn application cannot be changed.";
  else if (/Failed to fetch|NetworkError/i.test(m)) text = "Network problem. Check your connection and try again.";
  else if (e.code === "23503" || /foreign key/i.test(m)) text = "This internship has applications and cannot be deleted. Close or archive it instead.";
  return { data, error: text, setupMissing, code: e.code };
}
const notReady = <T,>(data: T, why: string): AppResult<T> => ({ data, error: why, setupMissing: false });
const offline = <T,>(data: T) => notReady(data, "Sign in is not available in this environment.");

// ---------------------------------------------------------------------------
// Student
// ---------------------------------------------------------------------------

export type ApplicationForm = {
  internship: { id: string; title: string; organization: string; accepting: boolean };
  existingApplication: { id: string; status: ApplicationStatus; submittedAt: string } | null;
  questions: FormQuestion[];
};

export async function getApplicationForm(internshipId: string): Promise<AppResult<ApplicationForm | null>> {
  if (!supabase || !isSupabaseConfigured) return offline(null);
  if (!isUuid(internshipId)) return notReady(null, "This internship is not available.");
  const { data, error } = await supabase.rpc("get_internship_application_form", { p_internship_id: internshipId });
  if (error) {
    const r = fail<ApplicationForm | null>(null, error);
    if (/not_javlin_mode/.test(error.message ?? "")) r.code = "not_javlin_mode";
    return r;
  }
  const d = (data ?? {}) as Record<string, unknown>;
  const i = (d.internship ?? {}) as Record<string, unknown>;
  const ex = d.existingApplication as Record<string, unknown> | null;
  return ok({
    internship: { id: String(i.id), title: String(i.title ?? ""), organization: String(i.organization ?? ""), accepting: i.accepting === true },
    existingApplication: ex && isStatus(ex.status) ? { id: String(ex.id), status: ex.status, submittedAt: String(ex.submittedAt) } : null,
    questions: (Array.isArray(d.questions) ? d.questions : []).flatMap((q: Record<string, unknown>) =>
      isQuestionType(q.type)
        ? [{ id: String(q.id), type: q.type, text: String(q.text ?? ""), required: q.required === true, options: Array.isArray(q.options) ? q.options.map(String) : null }]
        : []),
  });
}

export type SubmitResult = { result: "created" | "duplicate_request" | "already_applied"; applicationId: string; status: ApplicationStatus; submittedAt: string };

/**
 * `requestId` must be generated ONCE per attempt (when the student reaches Submit) and
 * reused on every retry; the database returns the original application for a repeat.
 */
export async function submitApplication(input: {
  internshipId: string; resumeId: string; answers: AnswerMap; sharePhone: boolean; requestId: string;
}): Promise<AppResult<SubmitResult | null>> {
  if (!supabase || !isSupabaseConfigured) return offline(null);
  if (!isUuid(input.internshipId) || !isUuid(input.resumeId) || !isUuid(input.requestId)) return notReady(null, "Something went wrong. Please try again.");
  const { data, error } = await supabase.rpc("submit_internship_application", {
    p_internship_id: input.internshipId,
    p_resume_id: input.resumeId,
    p_answers: input.answers,
    p_share_phone: input.sharePhone,
    p_request_id: input.requestId,
  });
  if (error) return fail(null, error);
  const d = (data ?? {}) as Record<string, unknown>;
  if (!isStatus(d.status) || typeof d.applicationId !== "string") return notReady(null, "Something went wrong. Please try again.");
  const result = d.result === "duplicate_request" || d.result === "already_applied" ? d.result : "created";
  return ok({ result, applicationId: d.applicationId, status: d.status, submittedAt: String(d.submittedAt ?? "") });
}

export async function withdrawApplication(applicationId: string): Promise<AppResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) return offline(false);
  if (!isUuid(applicationId)) return notReady(false, "Application not found.");
  const { error } = await supabase.rpc("withdraw_internship_application", { p_application_id: applicationId });
  return error ? fail(false, error) : ok(true);
}

// ---- stored application records ------------------------------------------------

export type ApplicantSnapshot = {
  fullName: string; email: string; college: string; course: string;
  yearOfStudy: number | null; graduationYear: number | null; phone: string | null; phoneShared: boolean;
};
export type ResumeSnapshot =
  | { kind: "builder"; title: string; template: TemplateId; content: ResumeContent }
  | { kind: "external"; title: string; provider: ExternalProvider; url: string };

export type ApplicationRecord = {
  id: string;
  internshipId: string;
  internshipTitle: string;
  organization: string;
  status: ApplicationStatus;
  submittedAt: string;
  statusUpdatedAt: string;
  resumeType: "builder" | "external";
  resumeTitle: string;
  externalResumeUrl: string | null;
  applicant: ApplicantSnapshot;
  resume: ResumeSnapshot;
  qa: QaSnapshotItem[];
};

const APPLICATION_COLUMNS =
  "id, internship_id, internship_title, organization, status, submitted_at, status_updated_at, resume_type, resume_title, external_resume_url, applicant_snapshot, resume_snapshot, qa_snapshot";

export function mapApplication(row: Record<string, unknown>): ApplicationRecord {
  const a = (row.applicant_snapshot ?? {}) as Record<string, unknown>;
  const rs = (row.resume_snapshot ?? {}) as Record<string, unknown>;
  const resumeType = row.resume_type === "external" ? "external" : "builder";
  const resume: ResumeSnapshot = resumeType === "builder"
    ? { kind: "builder", title: String(rs.title ?? row.resume_title ?? ""), template: isTemplateId(rs.template) ? rs.template : "minimal", content: normalizeResume(rs.content) }
    : { kind: "external", title: String(rs.title ?? row.resume_title ?? ""), provider: isExternalProvider(rs.provider) ? rs.provider : "other", url: String(rs.url ?? row.external_resume_url ?? "") };
  return {
    id: String(row.id),
    internshipId: String(row.internship_id),
    internshipTitle: String(row.internship_title ?? ""),
    organization: String(row.organization ?? ""),
    status: isStatus(row.status) ? row.status : "submitted",
    submittedAt: String(row.submitted_at ?? ""),
    statusUpdatedAt: String(row.status_updated_at ?? ""),
    resumeType,
    resumeTitle: String(row.resume_title ?? ""),
    externalResumeUrl: row.external_resume_url ? String(row.external_resume_url) : null,
    applicant: {
      fullName: String(a.fullName ?? ""), email: String(a.email ?? ""), college: String(a.college ?? ""), course: String(a.course ?? ""),
      yearOfStudy: typeof a.yearOfStudy === "number" ? a.yearOfStudy : null,
      graduationYear: typeof a.graduationYear === "number" ? a.graduationYear : null,
      phone: typeof a.phone === "string" ? a.phone : null, phoneShared: a.phoneShared === true,
    },
    resume,
    qa: normalizeQa(row.qa_snapshot),
  };
}

/** The signed-in student's own applications (RLS returns only theirs; the filter is belt-and-braces). */
export async function listMyApplications(viewerCheck?: ViewerCheck): Promise<AppResult<ApplicationRecord[]>> {
  if (!supabase || !isSupabaseConfigured) return offline([]);
  const { data: u, error: authError } = await (viewerCheck ?? supabase.auth.getUser());
  if (authError) return fail([], authError);
  if (!u.user) return notReady([], "Sign in to see your applications.");
  const { data, error } = await supabase
    .from("internship_applications").select(APPLICATION_COLUMNS)
    .eq("student_id", u.user.id).order("submitted_at", { ascending: false }).limit(100);
  if (error) return fail([], error);
  return ok((data ?? []).map((r) => mapApplication(r as Record<string, unknown>)));
}

// ---------------------------------------------------------------------------
// Admin (every one of these is re-checked server-side against admin_users)
// ---------------------------------------------------------------------------

export type AdminQuestion = { id: string; type: QuestionType; text: string; required: boolean; options: string[] | null; active: boolean; displayOrder: number };

export async function adminGetQuestions(internshipId: string): Promise<AppResult<AdminQuestion[]>> {
  if (!supabase || !isSupabaseConfigured) return offline([]);
  if (!isUuid(internshipId)) return ok([]);
  const { data, error } = await supabase
    .from("internship_questions")
    .select("id, question_type, question_text, is_required, options, is_active, display_order")
    .eq("internship_id", internshipId).order("display_order", { ascending: true });
  if (error) return fail([], error);
  return ok((data ?? []).flatMap((r) => isQuestionType(r.question_type) ? [{
    id: String(r.id), type: r.question_type, text: String(r.question_text), required: r.is_required === true,
    options: Array.isArray(r.options) ? r.options.map(String) : null, active: r.is_active !== false, displayOrder: Number(r.display_order),
  }] : []));
}

export async function adminReplaceQuestions(internshipId: string, drafts: DraftQuestion[]): Promise<AppResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) return offline(false);
  if (!isUuid(internshipId)) return notReady(false, "Save the internship first.");
  const { error } = await supabase.rpc("admin_replace_internship_questions", { p_internship_id: internshipId, p_questions: draftsToRpc(drafts) });
  return error ? fail(false, error) : ok(true);
}

export type InternshipStats = {
  internshipId: string; title: string; organization: string; applicationMode: "external" | "javlin"; status: string;
  total: number; active: number; submitted: number; underReview: number; shortlisted: number; selected: number; rejected: number; withdrawn: number;
};

export async function adminGetStats(): Promise<AppResult<InternshipStats[]>> {
  if (!supabase || !isSupabaseConfigured) return offline([]);
  const { data, error } = await supabase.rpc("admin_internship_application_stats");
  if (error) return fail([], error);
  return ok((Array.isArray(data) ? data : []).map((r: Record<string, unknown>) => ({
    internshipId: String(r.internshipId), title: String(r.title ?? ""), organization: String(r.organization ?? ""),
    applicationMode: r.applicationMode === "javlin" ? "javlin" : "external", status: String(r.status ?? ""),
    total: Number(r.total ?? 0), active: Number(r.active ?? 0), submitted: Number(r.submitted ?? 0), underReview: Number(r.underReview ?? 0),
    shortlisted: Number(r.shortlisted ?? 0), selected: Number(r.selected ?? 0), rejected: Number(r.rejected ?? 0), withdrawn: Number(r.withdrawn ?? 0),
  })));
}

export type ApplicantRow = {
  id: string; status: ApplicationStatus; submittedAt: string; resumeType: "builder" | "external"; resumeTitle: string;
  applicantName: string; applicantEmail: string; applicantCollege: string;
};

export async function adminListApplications(input: {
  internshipId: string; status: ApplicationStatus | null; search: string; newestFirst: boolean; limit: number; offset: number;
}): Promise<AppResult<{ total: number; rows: ApplicantRow[] }>> {
  const empty = { total: 0, rows: [] as ApplicantRow[] };
  if (!supabase || !isSupabaseConfigured) return offline(empty);
  if (!isUuid(input.internshipId)) return ok(empty);
  const { data, error } = await supabase.rpc("admin_list_internship_applications", {
    p_internship_id: input.internshipId, p_status: input.status, p_search: input.search.trim() || null,
    p_newest_first: input.newestFirst, p_limit: input.limit, p_offset: input.offset,
  });
  if (error) return fail(empty, error);
  const d = (data ?? {}) as { total?: number; rows?: Record<string, unknown>[] };
  return ok({
    total: Number(d.total ?? 0),
    rows: (d.rows ?? []).map((r) => ({
      id: String(r.id), status: isStatus(r.status) ? r.status : "submitted", submittedAt: String(r.submittedAt ?? ""),
      resumeType: r.resumeType === "external" ? "external" : "builder", resumeTitle: String(r.resumeTitle ?? ""),
      applicantName: String(r.applicantName ?? ""), applicantEmail: String(r.applicantEmail ?? ""), applicantCollege: String(r.applicantCollege ?? ""),
    })),
  });
}

/** One application in full — from the stored snapshots, never from live profile/resume/question data. */
export async function adminGetApplication(id: string): Promise<AppResult<ApplicationRecord | null>> {
  if (!supabase || !isSupabaseConfigured) return offline(null);
  if (!isUuid(id)) return ok(null);
  const { data, error } = await supabase.from("internship_applications").select(APPLICATION_COLUMNS).eq("id", id).maybeSingle();
  if (error) return fail(null, error);
  return ok(data ? mapApplication(data as Record<string, unknown>) : null);
}

export type StatusHistoryEntry = { id: string; fromStatus: string | null; toStatus: string; changedByRole: "student" | "admin"; note: string | null; changedAt: string };

export async function adminGetHistory(applicationId: string): Promise<AppResult<StatusHistoryEntry[]>> {
  if (!supabase || !isSupabaseConfigured) return offline([]);
  if (!isUuid(applicationId)) return ok([]);
  const { data, error } = await supabase
    .from("internship_application_status_history").select("id, from_status, to_status, changed_by_role, note, changed_at")
    .eq("application_id", applicationId).order("changed_at", { ascending: true });
  if (error) return fail([], error);
  return ok((data ?? []).map((r) => ({
    id: String(r.id), fromStatus: r.from_status ? String(r.from_status) : null, toStatus: String(r.to_status),
    changedByRole: r.changed_by_role === "student" ? "student" : "admin", note: r.note ? String(r.note) : null, changedAt: String(r.changed_at),
  })));
}

export async function adminSetStatus(applicationId: string, status: ApplicationStatus, note: string): Promise<AppResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) return offline(false);
  if (!isUuid(applicationId)) return notReady(false, "Application not found.");
  const { error } = await supabase.rpc("admin_set_application_status", { p_application_id: applicationId, p_status: status, p_note: note.trim() || null });
  return error ? fail(false, error) : ok(true);
}

export type ExportCursor = { at: string | null; id: string | null };
export type ExportRow = ApplicationRecord;

/** One keyset page (≤100) of full applications for the export. The server verifies admin on every call. */
export async function adminExportPage(internshipId: string, cursor: ExportCursor, limit = 50): Promise<AppResult<ExportRow[]>> {
  if (!supabase || !isSupabaseConfigured) return offline([]);
  if (!isUuid(internshipId)) return ok([]);
  const { data, error } = await supabase.rpc("admin_export_internship_applications", {
    p_internship_id: internshipId, p_after_submitted_at: cursor.at, p_after_id: cursor.id, p_limit: limit,
  });
  if (error) return fail([], error);
  return ok((Array.isArray(data) ? data : []).map((r: Record<string, unknown>) => mapApplication({
    id: r.id, internship_id: r.internshipId, internship_title: r.internshipTitle, organization: r.organization, status: r.status,
    submitted_at: r.submittedAt, status_updated_at: r.statusUpdatedAt, resume_type: r.resumeType, resume_title: r.resumeTitle,
    external_resume_url: r.externalResumeUrl, applicant_snapshot: r.applicant, resume_snapshot: r.resume, qa_snapshot: r.qa,
  })));
}