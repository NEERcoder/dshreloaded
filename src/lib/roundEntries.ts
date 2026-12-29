import { supabase } from "./supabase";

export const entryLabels = {
  pending: "Awaiting previous round",
  submitted: "Submitted",
  registered: "Registered",
  completed: "Completed",
  qualified: "Shortlisted",
  not_selected: "Not qualified",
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
  const {error}=await supabase.rpc("decide_competition_round",{reg:registrationId,stage:roundId,decision:status});
  if (error) throw error;
}
