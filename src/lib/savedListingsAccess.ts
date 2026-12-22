import { supabase, isSupabaseConfigured } from "./supabase";

/**
 * Cross-device saved listings, backed by the table 024_saved_listings.sql
 * proposes. Missing table or signed-out states are reported as `unavailable`
 * so the hook simply stays local instead of surfacing an error.
 */

export type SavedListingsRead =
  | { status: "ok"; ids: string[] }
  | { status: "unavailable"; error: string }
  | { status: "error"; error: string };

export type SavedListingsWrite =
  | { status: "ok" }
  | { status: "unavailable"; error: string }
  | { status: "error"; error: string };

const SAVED_TABLE = "saved_listings";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let tablePresent: boolean | null = null;

function describeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    return String((err as { message: unknown }).message);
  }
  return String(err);
}

function missingTable(err: unknown): boolean {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code: unknown }).code)
      : "";
  if (code === "42P01" || code === "PGRST205") return true;
  return /relation .* does not exist|does not exist|schema cache|Could not find the table/i.test(
    describeError(err)
  );
}

async function currentUserId(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const result = await supabase.auth.getUser();
    return result.data.user?.id ?? null;
  } catch {
    return null;
  }
}

export async function getSavedListingIds(): Promise<SavedListingsRead> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: "unavailable", error: "No backend is configured." };
  }
  if (tablePresent === false) {
    return { status: "unavailable", error: "Saved listings are not enabled on this project yet." };
  }
  const userId = await currentUserId();
  if (!userId) return { status: "unavailable", error: "Sign in to sync saved listings." };
  try {
    const result = await supabase
      .from(SAVED_TABLE)
      .select("opportunity_id")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (result.error) {
      if (missingTable(result.error)) {
        tablePresent = false;
        return { status: "unavailable", error: describeError(result.error) };
      }
      return { status: "error", error: describeError(result.error) };
    }
    tablePresent = true;
    const ids = (result.data ?? [])
      .map((row) => (row as { opportunity_id?: unknown }).opportunity_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    return { status: "ok", ids };
  } catch (err) {
    if (missingTable(err)) {
      tablePresent = false;
      return { status: "unavailable", error: describeError(err) };
    }
    return { status: "error", error: describeError(err) };
  }
}

export async function addSavedListingIds(ids: string[]): Promise<SavedListingsWrite> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: "unavailable", error: "No backend is configured." };
  }
  if (tablePresent === false) {
    return { status: "unavailable", error: "Saved listings are not enabled on this project yet." };
  }
  const valid = ids.filter((id) => UUID_PATTERN.test(id));
  if (valid.length === 0) return { status: "ok" };
  const userId = await currentUserId();
  if (!userId) return { status: "unavailable", error: "Sign in to sync saved listings." };
  try {
    const result = await supabase
      .from(SAVED_TABLE)
      .upsert(
        valid.map((opportunityId) => ({ user_id: userId, opportunity_id: opportunityId })),
        { onConflict: "user_id,opportunity_id", ignoreDuplicates: true }
      );
    if (result.error) {
      if (missingTable(result.error)) {
        tablePresent = false;
        return { status: "unavailable", error: describeError(result.error) };
      }
      return { status: "error", error: describeError(result.error) };
    }
    tablePresent = true;
    return { status: "ok" };
  } catch (err) {
    if (missingTable(err)) {
      tablePresent = false;
      return { status: "unavailable", error: describeError(err) };
    }
    return { status: "error", error: describeError(err) };
  }
}

export async function removeSavedListing(id: string): Promise<SavedListingsWrite> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: "unavailable", error: "No backend is configured." };
  }
  if (tablePresent === false) {
    return { status: "unavailable", error: "Saved listings are not enabled on this project yet." };
  }
  if (!UUID_PATTERN.test(id)) return { status: "ok" };
  const userId = await currentUserId();
  if (!userId) return { status: "unavailable", error: "Sign in to sync saved listings." };
  try {
    const result = await supabase
      .from(SAVED_TABLE)
      .delete()
      .eq("user_id", userId)
      .eq("opportunity_id", id);
    if (result.error) {
      if (missingTable(result.error)) {
        tablePresent = false;
        return { status: "unavailable", error: describeError(result.error) };
      }
      return { status: "error", error: describeError(result.error) };
    }
    tablePresent = true;
    return { status: "ok" };
  } catch (err) {
    if (missingTable(err)) {
      tablePresent = false;
      return { status: "unavailable", error: describeError(err) };
    }
    return { status: "error", error: describeError(err) };
  }
}
