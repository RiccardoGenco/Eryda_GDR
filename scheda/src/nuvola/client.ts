// Il collegamento a Supabase. Indirizzo e chiave pubblica arrivano dalle variabili d'ambiente al momento della build
// (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY). La chiave pubblica si può mostrare: da sola non apre nulla,
// perché ogni tabella ha le sue regole di accesso (supabase/schema.sql). Senza variabili il sito resta locale.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chiave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null = url && chiave ? createClient(url, chiave, { auth: { persistSession: true, detectSessionInUrl: true } }) : null;
export const online = supabase !== null;
