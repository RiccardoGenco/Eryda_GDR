// Il collegamento a Supabase. Indirizzo e chiave pubblica arrivano dalle variabili d'ambiente al momento della build
// (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY). La chiave pubblica si può mostrare: da sola non apre nulla,
// perché ogni tabella ha le sue regole di accesso (supabase/schema.sql). Con VITE_SUPABASE_URL=locale il sito resta solo nel browser.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// valori del progetto di Eryda: sono pubblici per costruzione (chiave "publishable"), le variabili li possono sostituire
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || "https://itiriymodmmhcoyslygn.supabase.co";
const chiave = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || "sb_publishable_5gviQlf5dXZfGeasl7BlbA__1TjypIc";

export const supabase: SupabaseClient | null = url !== "locale" && chiave ? createClient(url, chiave, { auth: { persistSession: true, detectSessionInUrl: true } }) : null;
export const online = supabase !== null;
