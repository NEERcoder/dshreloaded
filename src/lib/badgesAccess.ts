import { supabase, isSupabaseConfigured } from "./supabase";
import {
  isBadgeMetric,
  validateBadgeDraft,
  type BadgeInput,
  type BadgeRecord,
} from "./badges";

/**
 * Student badges, read from the table migration 023_badges.sql proposes.
 * Mirrors eventsAccess: when the table or bucket is absent the panel reports
 * `unavailable` so the UI can say so instead of showing a fake empty list.
 */

export type { BadgeInput, BadgeRecord } from "./badges";

export type BadgesRead =
  | { status: "ok"; badges: BadgeRecord[] }
  | { status: "unavailable"; error: string }
  | { status: "error"; error: string };

export type BadgeWrite =
  | { status: "ok"; id: string | null }
  | { status: "unavailable"; error: string }
  | { status: "error"; error: string };

export type BadgeUpload =
  | { status: "ok"; url: string }
  | { status: "unavailable"; error: string }
  | { status: "error"; error: string };

export type PublicBadgesRead =
  | { status: "ok"; byUser: Record<string, string[]> }
  | { status: "unavailable"; error: string }
  | { status: "error"; error: string };

export type BadgeEarnedCountsRead =
  | { status: "ok"; counts: Record<string, number> }
  | { status: "unavailable"; error: string }
  | { status: "error"; error: string };

const BADGES_TABLE = "badges";
export const BADGE_IMAGE_BUCKET = "badge-images";
export const BADGE_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const BADGE_IMAGE_MAX_BYTES = 2 * 1024 * 1024;

function describeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    return String((err as { message: unknown }).message);
  }
  return String(err);
}

function errorCode(err: unknown): string {
  if (typeof err === "object" && err !== null && "code" in err) {
    return String((err as { code: unknown }).code);
  }
  return "";
}

function missingTable(err: unknown): boolean {
  const code = errorCode(err);
  if (code === "42P01" || code === "PGRST205") return true;
  const message = describeError(err);
  return /relation .* does not exist|does not exist|schema cache|Could not find the table/i.test(message);
}

function missingBucket(err: unknown): boolean {
  const message = describeError(err);
  return /bucket|not found/i.test(message);
}

const BADGES_TABLE_KEY = "javlin.badges-table.available";
let tablePresent: boolean | null = null;

function readProbe(): boolean | null {
  try {
    const stored = window.sessionStorage.getItem(BADGES_TABLE_KEY);
    if (stored === "1") return true;
    if (stored === "0") return false;
  } catch {
    /* private mode: fall through to the in-memory answer */
  }
  return null;
}

function writeProbe(present: boolean): void {
  try {
    window.sessionStorage.setItem(BADGES_TABLE_KEY, present ? "1" : "0");
  } catch {
    /* the in-memory answer still stands for this page */
  }
}

const BADGE_SELECT =
  "id, name, description, image_url, criteria_metric, criteria_threshold, active, sort_order, created_at";

function mapBadge(row: Record<string, unknown>): BadgeRecord {
  const metric = typeof row.criteria_metric === "string" && isBadgeMetric(row.criteria_metric)
    ? row.criteria_metric
    : "competitions";
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    description: String(row.description ?? ""),
    imageUrl: typeof row.image_url === "string" && row.image_url.trim() ? row.image_url : null,
    criteriaMetric: metric,
    criteriaThreshold: Number(row.criteria_threshold ?? 1),
    active: row.active !== false,
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: String(row.created_at ?? ""),
  };
}

/** Active badges for students, in the admin's chosen order. */
export async function getActiveBadges(): Promise<BadgesRead> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: "unavailable", error: "No backend is configured." };
  }
  const probed = readProbe();
  if (probed === false || tablePresent === false) {
    return { status: "unavailable", error: "Badges are not enabled on this project yet." };
  }
  try {
    const result = await supabase
      .from(BADGES_TABLE)
      .select(BADGE_SELECT)
      .eq("active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (result.error) {
      if (missingTable(result.error)) {
        tablePresent = false;
        writeProbe(false);
        return { status: "unavailable", error: describeError(result.error) };
      }
      return { status: "error", error: describeError(result.error) };
    }
    tablePresent = true;
    writeProbe(true);
    return { status: "ok", badges: (result.data ?? []).map((row) => mapBadge(row as Record<string, unknown>)) };
  } catch (err) {
    if (missingTable(err)) {
      tablePresent = false;
      writeProbe(false);
      return { status: "unavailable", error: describeError(err) };
    }
    return { status: "error", error: describeError(err) };
  }
}

/** Every badge, active or not. Admin RLS gates this read. */
export async function getAdminBadges(): Promise<BadgesRead> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: "unavailable", error: "No backend is configured." };
  }
  try {
    const result = await supabase
      .from(BADGES_TABLE)
      .select(BADGE_SELECT)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (result.error) {
      if (missingTable(result.error)) {
        tablePresent = false;
        writeProbe(false);
        return { status: "unavailable", error: describeError(result.error) };
      }
      return { status: "error", error: describeError(result.error) };
    }
    tablePresent = true;
    writeProbe(true);
    return { status: "ok", badges: (result.data ?? []).map((row) => mapBadge(row as Record<string, unknown>)) };
  } catch (err) {
    if (missingTable(err)) {
      return { status: "unavailable", error: describeError(err) };
    }
    return { status: "error", error: describeError(err) };
  }
}

/** Insert or update one badge. `id` present means update. */
export async function saveBadge(input: BadgeInput, id?: string): Promise<BadgeWrite> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: "unavailable", error: "No backend is configured." };
  }
  const validation = validateBadgeDraft(input);
  if (validation) return { status: "error", error: validation };
  try {
    const row: Record<string, unknown> = {
      name: input.name.trim(),
      description: input.description.trim(),
      image_url: input.imageUrl,
      criteria_metric: input.criteriaMetric,
      criteria_threshold: input.criteriaThreshold,
      active: input.active,
      sort_order: Number.isFinite(input.sortOrder) ? Math.trunc(input.sortOrder) : 0,
    };
    const payload = id ? { ...row, id } : row;
    const result = await supabase.from(BADGES_TABLE).upsert(payload).select("id").maybeSingle();
    if (result.error) {
      if (missingTable(result.error)) {
        return { status: "unavailable", error: describeError(result.error) };
      }
      return { status: "error", error: describeError(result.error) };
    }
    return { status: "ok", id: result.data ? String(result.data.id) : (id ?? null) };
  } catch (err) {
    if (missingTable(err)) {
      return { status: "unavailable", error: describeError(err) };
    }
    return { status: "error", error: describeError(err) };
  }
}

export async function setBadgeActive(id: string, active: boolean): Promise<BadgeWrite> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: "unavailable", error: "No backend is configured." };
  }
  try {
    const result = await supabase.from(BADGES_TABLE).update({ active }).eq("id", id).select("id").maybeSingle();
    if (result.error) {
      if (missingTable(result.error)) {
        return { status: "unavailable", error: describeError(result.error) };
      }
      return { status: "error", error: describeError(result.error) };
    }
    return { status: "ok", id };
  } catch (err) {
    if (missingTable(err)) {
      return { status: "unavailable", error: describeError(err) };
    }
    return { status: "error", error: describeError(err) };
  }
}

export async function deleteBadge(id: string): Promise<BadgeWrite> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: "unavailable", error: "No backend is configured." };
  }
  try {
    const result = await supabase.from(BADGES_TABLE).delete().eq("id", id);
    if (result.error) {
      if (missingTable(result.error)) {
        return { status: "unavailable", error: describeError(result.error) };
      }
      return { status: "error", error: describeError(result.error) };
    }
    return { status: "ok", id };
  } catch (err) {
    if (missingTable(err)) {
      return { status: "unavailable", error: describeError(err) };
    }
    return { status: "error", error: describeError(err) };
  }
}

/** Upload badge artwork to the public badge-images bucket. Admin RLS gates writes. */
export async function uploadBadgeImage(file: File): Promise<BadgeUpload> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: "unavailable", error: "No backend is configured." };
  }
  if (!BADGE_IMAGE_TYPES.includes(file.type)) {
    return { status: "error", error: "Use a JPG, PNG or WebP image." };
  }
  if (file.size > BADGE_IMAGE_MAX_BYTES) {
    return { status: "error", error: "Badge image must be 2 MB or smaller." };
  }
  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const filePath = `badges/${crypto.randomUUID()}-${safeName}`;
    const upload = await supabase.storage.from(BADGE_IMAGE_BUCKET).upload(filePath, file, {
      upsert: false,
      contentType: file.type || "image/png",
    });
    if (upload.error) {
      if (missingBucket(upload.error)) {
        return { status: "unavailable", error: describeError(upload.error) };
      }
      return { status: "error", error: describeError(upload.error) };
    }
    const { data } = supabase.storage.from(BADGE_IMAGE_BUCKET).getPublicUrl(filePath);
    return { status: "ok", url: data.publicUrl };
  } catch (err) {
    return { status: "error", error: describeError(err) };
  }
}

function missingRpc(err: unknown): boolean {
  if (errorCode(err) === "PGRST202") return true;
  return /could not find the function|function .* does not exist|does not exist|schema cache/i.test(
    describeError(err)
  );
}

/**
 * Earned active badge ids per student (RPC from 025_public_badges.sql).
 * The database enforces visibility: public profiles, the caller, or an admin.
 */
export async function getPublicStudentBadges(userIds: string[]): Promise<PublicBadgesRead> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: "unavailable", error: "No backend is configured." };
  }
  const ids = [...new Set(userIds.filter((id) => id.length > 0))].slice(0, 200);
  if (ids.length === 0) return { status: "ok", byUser: {} };
  if (tablePresent === false) {
    return { status: "unavailable", error: "Badges are not enabled on this project yet." };
  }
  try {
    const result = await supabase.rpc("get_public_student_badges", { p_user_ids: ids });
    if (result.error) {
      if (missingRpc(result.error)) return { status: "unavailable", error: describeError(result.error) };
      return { status: "error", error: describeError(result.error) };
    }
    const byUser: Record<string, string[]> = {};
    for (const row of (result.data ?? []) as Array<{ student_id?: unknown; badge_id?: unknown }>) {
      const student = typeof row.student_id === "string" ? row.student_id : "";
      const badge = typeof row.badge_id === "string" ? row.badge_id : "";
      if (!student || !badge) continue;
      (byUser[student] ??= []).push(badge);
    }
    return { status: "ok", byUser };
  } catch (err) {
    if (missingRpc(err)) return { status: "unavailable", error: describeError(err) };
    return { status: "error", error: describeError(err) };
  }
}

/** Admin-only: how many students earned each badge (RPC from 025_public_badges.sql). */
export async function getBadgeEarnedCounts(): Promise<BadgeEarnedCountsRead> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: "unavailable", error: "No backend is configured." };
  }
  if (tablePresent === false) {
    return { status: "unavailable", error: "Badges are not enabled on this project yet." };
  }
  try {
    const result = await supabase.rpc("get_badge_earned_counts");
    if (result.error) {
      if (missingRpc(result.error)) return { status: "unavailable", error: describeError(result.error) };
      return { status: "error", error: describeError(result.error) };
    }
    const counts: Record<string, number> = {};
    for (const row of (result.data ?? []) as Array<{ badge_id?: unknown; earned_count?: unknown }>) {
      if (typeof row.badge_id !== "string") continue;
      const value = Number(row.earned_count);
      counts[row.badge_id] = Number.isFinite(value) ? Math.max(0, value) : 0;
    }
    return { status: "ok", counts };
  } catch (err) {
    if (missingRpc(err)) return { status: "unavailable", error: describeError(err) };
    return { status: "error", error: describeError(err) };
  }
}
