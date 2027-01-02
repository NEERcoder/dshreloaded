import { sharePublicRead } from "./publicReads";
import { supabase, isSupabaseConfigured } from "./supabase";
import { sanitizeExternalUrl } from "./urlSafety";

/** Published college events and admin editing, backed by migrations 017 and 027. */
export type EventRecord = {
  id: string;
  title: string;
  organizer: string;
  organizationLogoUrl?: string | null;
  description: string;
  category: string | null;
  venue: string | null;
  city: string | null;
  /** "Online" | "In person" | "Hybrid" — the organiser's own wording. */
  mode: string | null;
  startsAt: string | null;
  endsAt: string | null;
  registrationDeadline: string | null;
  /** Free text, exactly like `opportunities.stipend`: "Free", "₹250", "₹250 / team". */
  questions?: import("../pages/Passes").Question[];
  reward?:string;
  ticketPrice: string | null;
  ticketUrl: string | null;
  eligibility: string | null;
  imageUrl: string | null;
  status: "draft" | "published" | "closed" | "archived";
  featured: boolean;
  createdAt: string;
};

export type EventInput = Omit<EventRecord, "id" | "createdAt" | "status"> & {
  status?: EventRecord["status"];
};

export type EventsRead =
  | { status: "ok"; events: EventRecord[] }
  | { status: "unavailable"; error: string }
  | { status: "error"; error: string };

export type EventWrite =
  | { status: "ok"; id: string | null }
  | { status: "unavailable"; error: string }
  | { status: "error"; error: string };

const EVENTS_TABLE = "events";

function describeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    return String((err as { message: unknown }).message);
  }
  return String(err);
}

// A network or permission error mentioning "events" does not mean the schema
// is missing. Share in-flight reads only, so Retry always reaches the server.
function missingTable(message: string): boolean {
  return /relation .* does not exist|could not find .* in the schema cache|column .* does not exist/i.test(message);
}

const EVENT_SELECT =
  "id, title, organizer, organization_logo_url, description, category, venue, city, mode, starts_at, ends_at, registration_deadline, questions,reward,ticket_price, ticket_url, eligibility, image_url, status, featured, created_at";

function mapEvent(row: Record<string, unknown>): EventRecord {
  const text = (value: unknown): string | null =>
    typeof value === "string" && value.trim() ? value : null;
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    organizer: String(row.organizer ?? ""),
    organizationLogoUrl: text(row.organization_logo_url),
    description: String(row.description ?? ""),
    category: text(row.category),
    venue: text(row.venue),
    city: text(row.city),
    mode: text(row.mode),
    startsAt: text(row.starts_at),
    endsAt: text(row.ends_at),
    registrationDeadline: text(row.registration_deadline),
    questions:Array.isArray(row.questions)?row.questions:[],reward:String(row.reward||""),
    ticketPrice: text(row.ticket_price),
    ticketUrl: text(row.ticket_url),
    eligibility: text(row.eligibility),
    imageUrl: text(row.image_url),
    status: (text(row.status) ?? "published") as EventRecord["status"],
    featured: row.featured === true,
    createdAt: String(row.created_at ?? ""),
  };
}

// The heading, ticker and preview rail can mount in the same render.
// Share only overlapping published reads. A later visit always gets fresh data.
const pendingFeeds = sharePublicRead((limit: number) => readPublishedEvents(limit));

/**
 * Published events, soonest first.
 *
 * Drafts are excluded in the query, not in the client, so an unpublished event
 * never reaches the browser at all — the same rule the published-opportunities
 * read follows.
 */
export function getPublishedEvents(limit = 120): Promise<EventsRead> {
  return pendingFeeds.read(limit);
}

export function getPublishedEvent(id: string): Promise<EventsRead> {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
    return Promise.resolve({ status: "ok", events: [] });
  }
  return readPublishedEvents(1, id);
}

async function readPublishedEvents(limit: number, id?: string): Promise<EventsRead> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: "unavailable", error: "No backend is configured." };
  }
  try {
    const query = supabase.from(EVENTS_TABLE).select(EVENT_SELECT).eq("status", "published");
    if (id) query.eq("id", id);
    const result = await query
      .order("starts_at", { ascending: true, nullsFirst: false })
      .limit(limit);
    if (result.error) {
      if (missingTable(result.error.message ?? "")) {
        return { status: "unavailable", error: describeError(result.error) };
      }
      return { status: "error", error: describeError(result.error) };
    }
    return { status: "ok", events: (result.data ?? []).map((row) => mapEvent(row as Record<string, unknown>)) };
  } catch (err) {
    if (missingTable(describeError(err))) {
      return { status: "unavailable", error: describeError(err) };
    }
    return { status: "error", error: describeError(err) };
  }
}

/** Every event an admin can see, whatever its status. Admin RLS gates this read. */
export async function getAdminEvents(limit = 200): Promise<EventsRead> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: "unavailable", error: "No backend is configured." };
  }
  try {
    const result = await supabase
      .from(EVENTS_TABLE)
      .select(EVENT_SELECT)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (result.error) {
      if (missingTable(result.error.message ?? "")) {
        return { status: "unavailable", error: describeError(result.error) };
      }
      return { status: "error", error: describeError(result.error) };
    }
    return { status: "ok", events: (result.data ?? []).map((row) => mapEvent(row as Record<string, unknown>)) };
  } catch (err) {
    return { status: "error", error: describeError(err) };
  }
}

function toEventRow(input: EventInput): Record<string, unknown> {
  return {
    title: input.title,
    organizer: input.organizer.trim(),
    organization_logo_url: input.organizationLogoUrl || null,
    description: input.description,
    category: input.category,
    venue: input.venue,
    city: input.city,
    mode: input.mode,
    starts_at: input.startsAt || null,
    ends_at: input.endsAt || null,
    registration_deadline: input.registrationDeadline || null,
    questions:input.questions||[],reward:input.reward,ticket_price: "Free",
    ticket_url: sanitizeExternalUrl(input.ticketUrl) ?? null,
    eligibility: input.eligibility,
    image_url: input.imageUrl || null,
    status: input.status ?? "draft",
    featured: input.featured,
  };
}

/** Insert or update one event. `id` present means update. */
export async function saveEvent(input: EventInput, id?: string): Promise<EventWrite> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: "unavailable", error: "No backend is configured." };
  }
  try {
    const row = toEventRow(input);
    const table = supabase.from(EVENTS_TABLE);
    const result = await (id ? table.update(row).eq("id", id).neq("status", "archived") : table.insert(row)).select("id").single();
    if (result.error) {
      if (missingTable(result.error.message ?? "")) {
        return { status: "unavailable", error: describeError(result.error) };
      }
      return { status: "error", error: describeError(result.error) };
    }
    if (!result.data) return { status: "error", error: "Event unavailable. Refresh the list before editing." };
    pendingFeeds.clear();
    return { status: "ok", id: String(result.data.id) };
  } catch (err) {
    return { status: "error", error: describeError(err) };
  }
}

export async function setEventStatus(
  id: string,
  status: EventRecord["status"],
  expected: EventRecord["status"]
): Promise<EventWrite> {
  if (!supabase || !isSupabaseConfigured) {
    return { status: "unavailable", error: "No backend is configured." };
  }
  try {
    // Only update the version the admin saw. Never delete an event row:
    // its ticket records and form responses are attached by a cascading FK.
    const result = await supabase.from(EVENTS_TABLE).update({ status })
      .eq("id", id).eq("status", expected).select("id").maybeSingle();
    if (result.error) {
      if (missingTable(result.error.message ?? "")) {
        return { status: "unavailable", error: describeError(result.error) };
      }
      return { status: "error", error: describeError(result.error) };
    }
    if (!result.data) {
      return { status: "error", error: "The event changed or is unavailable. Check its current status before trying again." };
    }
    pendingFeeds.clear();
    return { status: "ok", id: String(result.data.id) };
  } catch (err) {
    return { status: "error", error: describeError(err) };
  }
}
