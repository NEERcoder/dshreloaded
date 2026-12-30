import { LocalProvider } from "./localProvider";
import { savedBatches } from "./savedListings";
import { supabase } from "./supabase";

export type SavedListingView = {
  id: string;
  title: string | null;
  organization: string | null;
  deadline: string | null;
  deadlineAt: string | null;
  missing: boolean;
};

/** Keep the order on the device. RLS can legitimately omit deleted or hidden rows. */
export async function getSavedListingDetails(ids: readonly string[]): Promise<SavedListingView[]> {
  const db = supabase;
  const found = new Map<string, SavedListingView>();
  const opportunities = ids.filter(id => !id.startsWith("event:"));
  const events = ids.filter(id => id.startsWith("event:")).map(id => id.slice(6));

  async function loadOpportunities() {
    if (!db) {
      for (const id of opportunities) {
        const item = await LocalProvider.getOpportunityById(id);
        if (item) found.set(id, {id, title:item.title, organization:item.organization,
          deadline:item.deadline ?? null, deadlineAt:item.deadlineAt ?? null, missing:false});
      }
      return;
    }
    for (const batch of savedBatches(opportunities)) {
      const {data, error} = await db.from("opportunities")
        .select("id,title,organization,deadline,deadline_at").in("id", batch);
      if (error) throw error;
      for (const row of data) {
        found.set(row.id, {id:row.id, title:row.title, organization:row.organization,
          deadline:row.deadline, deadlineAt:row.deadline_at, missing:false});
      }
    }
  }

  async function loadEvents() {
    if (!events.length) return;
    if (!db) throw new Error("Event details unavailable");
    for (const batch of savedBatches(events)) {
      const {data, error} = await db.from("events")
        .select("id,title,organizer,registration_deadline,ends_at")
        .eq("status", "published").in("id", batch);
      if (error) throw error;
      for (const row of data) {
        const id = "event:" + row.id;
        found.set(id, {id, title:row.title, organization:row.organizer,
          deadline:row.registration_deadline, deadlineAt:row.registration_deadline ? null : row.ends_at, missing:false});
      }
    }
  }

  await Promise.all([loadOpportunities(), loadEvents()]);
  return ids.map(id => {
    const item = found.get(id) ?? found.get(id.toLowerCase());
    return item ? {...item, id} : {
      id, title:null, organization:null, deadline:null, deadlineAt:null, missing:true,
    };
  });
}
