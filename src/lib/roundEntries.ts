import { supabase } from "./supabase";

export const entryLabels = {
  pending: "Awaiting invitation",
  submitted: "Submitted",
  registered: "Registered",
  completed: "Completed",
  qualified: "Qualified",
  not_selected: "Not selected",
} as const;
export type EntryStatus = keyof typeof entryLabels;
export type RoundEntries = Record<string, EntryStatus>;
export const entryKey = (registrationId: string, roundId: string) => registrationId + ":" + roundId;

export async function loadEntries(ids: string[]): Promise<RoundEntries> {
  if (!supabase) throw new Error("Status unavailable");
  const result: RoundEntries = {};
  for (let start = 0; start < ids.length; start += 60) {
    const {data, error} = await supabase.rpc("competition_round_progress", {p_ids:ids.slice(start,start+60)});
    if (error) throw error;
    for (const row of data ?? []) {
      result[entryKey(row.registration_id, row.round_id)] = row.status;
    }
  }
  return result;
}

export async function setRoundEntry(registrationId: string, roundId: string, status: EntryStatus) {
  if (!supabase) throw new Error("Status unavailable");
  const {error} = await supabase.from("competition_round_entries")
    .upsert({registration_id:registrationId, round_id:roundId, status}, {onConflict:"registration_id,round_id"});
  if (error) throw error;
}
