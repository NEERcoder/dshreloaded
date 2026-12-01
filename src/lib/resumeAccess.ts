/**
 * Resume data access — JAVLIN Resume Builder, External Resume, Quick Apply.
 *
 * DATABASE OBJECTS THIS FILE EXPECTS (supabase_manual/prerequisite_resume_tables/001–002):
 *   public.student_resumes                    owner-only RLS table
 *
 * Applications are NOT handled here any more: see applicationAccess.ts (internship_applications).
 *
 * Rules kept from src/lib/dataAccess.ts:
 *   - user_id is ALWAYS taken from the auth session, never from a caller.
 *   - explicit column lists, no select("*").
 *   - every function returns DataResult and never throws.
 *   - a missing table (migrations not run yet) is reported as `setupMissing`
 *     rather than a raw database error, so the UI can say what to do.
 *
 * This module does not touch Supabase Storage and never fetches a student's
 * external URL.
 */
import { supabase, isSupabaseConfigured } from "./supabase";
import type { DataResult } from "./dataAccess";
import {
  isExternalProvider,
  isTemplateId,
  normalizeResume,
  pruneResume,
  resumeProblems,
  validateExternalResumeUrl,
  type ExternalProvider,
  type ResumeContent,
  type TemplateId,
} from "./resume/schema";

export type ResumeRecord = {
  id: string;
  title: string;
  kind: "builder" | "external";
  template: TemplateId | null;
  content: ResumeContent | null;
  externalProvider: ExternalProvider | null;
  externalUrl: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ResumeDataResult<T> = DataResult<T> & { setupMissing: boolean };

const RESUME_COLUMNS =
  "id, title, kind, template, content, external_provider, external_url, is_default, created_at, updated_at";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ok = <T>(data: T): ResumeDataResult<T> => ({ data, error: null, configured: true, setupMissing: false });

function fail<T>(data: T, error: unknown): ResumeDataResult<T> {
  const e = (error ?? {}) as { code?: string; message?: string };
  const message = typeof e.message === "string" ? e.message : "";
  // 42P01 = undefined_table (Postgres); PGRST205/PGRST202 = table/function not in PostgREST schema cache.
  const setupMissing =
    e.code === "42P01" || e.code === "PGRST205" || e.code === "PGRST202" ||
    /relation .* does not exist|schema cache/i.test(message);
  let text = "Something went wrong. Please try again.";
  if (setupMissing) text = "Resumes are not set up on this JAVLIN database yet.";
  else if (e.code === "23514" || /at most 10 resumes/i.test(message)) text = /at most 10/i.test(message) ? "You can keep at most 10 resumes. Delete one first." : "That resume could not be saved. Check the details and try again.";
  else if (e.code === "42501") text = "You do not have permission to do that.";
  else if (e.code === "P0002") text = /not open/i.test(message) ? "That internship is not open for applications." : "That resume could not be found.";
  else if (/Failed to fetch|NetworkError/i.test(message)) text = "Network problem. Check your connection and try again.";
  return { data, error: text, configured: isSupabaseConfigured, setupMissing };
}

const notReady = <T,>(data: T, why: string): ResumeDataResult<T> => ({
  data, error: why, configured: isSupabaseConfigured, setupMissing: false,
});

async function sessionUserId(): Promise<string | null> {
  if (!supabase || !isSupabaseConfigured) return null;
  try {
    const { data } = await supabase.auth.getUser();
    return data.user?.id ?? null;
  } catch {
    return null;
  }
}

const mapResume = (row: Record<string, unknown>): ResumeRecord => {
  const kind = row.kind === "external" ? "external" : "builder";
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    kind,
    template: isTemplateId(row.template) ? row.template : null,
    content: kind === "builder" ? normalizeResume(row.content) : null,
    externalProvider: isExternalProvider(row.external_provider) ? row.external_provider : null,
    externalUrl: row.external_url ? String(row.external_url) : null,
    isDefault: row.is_default === true,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
};

/** The resume Quick Apply will use: the flagged default, else the most recent. */
export function pickDefaultResume(resumes: ResumeRecord[]): ResumeRecord | null {
  return resumes.find((r) => r.isDefault) ?? resumes[0] ?? null;
}

const cleanTitle = (title: string): string => title.trim().slice(0, 80);

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export async function listMyResumes(): Promise<ResumeDataResult<ResumeRecord[]>> {
  if (!supabase || !isSupabaseConfigured) return notReady([], "Sign in is not available in this environment.");
  const userId = await sessionUserId();
  if (!userId) return notReady([], "Sign in to manage your resumes.");
  const { data, error } = await supabase
    .from("student_resumes")
    .select(RESUME_COLUMNS)
    .eq("user_id", userId)
    .order("is_default", { ascending: false })
    .order("updated_at", { ascending: false });
  if (error) return fail([], error);
  return ok((data ?? []).map((r) => mapResume(r as Record<string, unknown>)));
}

export async function getMyResume(id: string): Promise<ResumeDataResult<ResumeRecord | null>> {
  if (!supabase || !isSupabaseConfigured) return notReady(null, "Sign in is not available in this environment.");
  if (!UUID.test(id)) return ok(null);
  const userId = await sessionUserId();
  if (!userId) return notReady(null, "Sign in to manage your resumes.");
  const { data, error } = await supabase
    .from("student_resumes")
    .select(RESUME_COLUMNS)
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return fail(null, error);
  return ok(data ? mapResume(data as Record<string, unknown>) : null);
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

export type BuilderInput = { title: string; template: TemplateId; content: ResumeContent };

function checkBuilder(input: BuilderInput): string | null {
  if (!cleanTitle(input.title)) return "Give this resume a name, for example “Marketing Resume”.";
  if (!isTemplateId(input.template)) return "Choose a template.";
  const problems = resumeProblems(input.content);
  return problems.length ? problems[0] : null;
}

export async function createBuilderResume(input: BuilderInput): Promise<ResumeDataResult<ResumeRecord | null>> {
  if (!supabase || !isSupabaseConfigured) return notReady(null, "Sign in is not available in this environment.");
  const problem = checkBuilder(input);
  if (problem) return notReady(null, problem);
  const userId = await sessionUserId();
  if (!userId) return notReady(null, "Sign in to save your resume.");
  const { data, error } = await supabase
    .from("student_resumes")
    .insert({
      user_id: userId,
      title: cleanTitle(input.title),
      kind: "builder",
      template: input.template,
      content: pruneResume(input.content),
    })
    .select(RESUME_COLUMNS)
    .single();
  if (error) return fail(null, error);
  return ok(mapResume(data as Record<string, unknown>));
}

export async function updateBuilderResume(id: string, input: BuilderInput): Promise<ResumeDataResult<ResumeRecord | null>> {
  if (!supabase || !isSupabaseConfigured) return notReady(null, "Sign in is not available in this environment.");
  if (!UUID.test(id)) return notReady(null, "That resume could not be found.");
  const problem = checkBuilder(input);
  if (problem) return notReady(null, problem);
  const userId = await sessionUserId();
  if (!userId) return notReady(null, "Sign in to save your resume.");
  const { data, error } = await supabase
    .from("student_resumes")
    .update({ title: cleanTitle(input.title), template: input.template, content: pruneResume(input.content) })
    .eq("id", id)
    .eq("user_id", userId)
    .eq("kind", "builder")
    .select(RESUME_COLUMNS)
    .maybeSingle();
  if (error) return fail(null, error);
  if (!data) return notReady(null, "That resume could not be found.");
  return ok(mapResume(data as Record<string, unknown>));
}

export type ExternalInput = { title: string; provider: ExternalProvider; url: string };

function checkExternal(input: ExternalInput): { error: string } | { url: string } {
  if (!cleanTitle(input.title)) return { error: "Give this resume a name, for example “General Resume”." };
  if (!isExternalProvider(input.provider)) return { error: "Choose where the resume is hosted." };
  const checked = validateExternalResumeUrl(input.provider, input.url);
  return checked.ok ? { url: checked.url } : { error: checked.message };
}

export async function createExternalResume(input: ExternalInput): Promise<ResumeDataResult<ResumeRecord | null>> {
  if (!supabase || !isSupabaseConfigured) return notReady(null, "Sign in is not available in this environment.");
  const checked = checkExternal(input);
  if ("error" in checked) return notReady(null, checked.error);
  const userId = await sessionUserId();
  if (!userId) return notReady(null, "Sign in to save your resume.");
  const { data, error } = await supabase
    .from("student_resumes")
    .insert({
      user_id: userId,
      title: cleanTitle(input.title),
      kind: "external",
      external_provider: input.provider,
      external_url: checked.url,
    })
    .select(RESUME_COLUMNS)
    .single();
  if (error) return fail(null, error);
  return ok(mapResume(data as Record<string, unknown>));
}

export async function updateExternalResume(id: string, input: ExternalInput): Promise<ResumeDataResult<ResumeRecord | null>> {
  if (!supabase || !isSupabaseConfigured) return notReady(null, "Sign in is not available in this environment.");
  if (!UUID.test(id)) return notReady(null, "That resume could not be found.");
  const checked = checkExternal(input);
  if ("error" in checked) return notReady(null, checked.error);
  const userId = await sessionUserId();
  if (!userId) return notReady(null, "Sign in to save your resume.");
  const { data, error } = await supabase
    .from("student_resumes")
    .update({ title: cleanTitle(input.title), external_provider: input.provider, external_url: checked.url })
    .eq("id", id)
    .eq("user_id", userId)
    .eq("kind", "external")
    .select(RESUME_COLUMNS)
    .maybeSingle();
  if (error) return fail(null, error);
  if (!data) return notReady(null, "That resume could not be found.");
  return ok(mapResume(data as Record<string, unknown>));
}

export async function setDefaultResume(id: string): Promise<ResumeDataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) return notReady(false, "Sign in is not available in this environment.");
  if (!UUID.test(id)) return notReady(false, "That resume could not be found.");
  const userId = await sessionUserId();
  if (!userId) return notReady(false, "Sign in to manage your resumes.");
  // The guard trigger (001) unsets the previous default in the same transaction.
  const { data, error } = await supabase
    .from("student_resumes")
    .update({ is_default: true })
    .eq("id", id)
    .eq("user_id", userId)
    .select("id");
  if (error) return fail(false, error);
  return ok((data ?? []).length === 1);
}

export async function deleteResume(id: string): Promise<ResumeDataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) return notReady(false, "Sign in is not available in this environment.");
  if (!UUID.test(id)) return notReady(false, "That resume could not be found.");
  const userId = await sessionUserId();
  if (!userId) return notReady(false, "Sign in to manage your resumes.");
  const { error } = await supabase.from("student_resumes").delete().eq("id", id).eq("user_id", userId);
  if (error) return fail(false, error);
  return ok(true);
}
