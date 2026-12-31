import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      // Cloudflare only serves the static shell. Profile, session and private
      // Storage responses arrive directly from Supabase on a separate origin.
      global: {
        fetch: (input, init) => fetch(input, {...init, cache: "no-store"}),
      },
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

// A shared check belongs to one load only. Never keep an identity across requests.
export type ViewerCheck = ReturnType<NonNullable<typeof supabase>["auth"]["getUser"]>;
