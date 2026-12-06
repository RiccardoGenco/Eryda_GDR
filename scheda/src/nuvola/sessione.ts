// Accesso con un link via email (niente password), campagne e ruolo.
import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { supabase } from "./client";

export type Ruolo = "master" | "giocatore";
export interface Campagna { id: string; nome: string; codice: string; ruolo: Ruolo }

export function useSessione() {
  const [sessione, setSessione] = useState<Session | null | undefined>(supabase ? undefined : null);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSessione(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessione(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return sessione;
}

const sb = () => {
  if (!supabase) throw new Error("Il sito non è collegato al database.");
  return supabase;
};
const ok = <T,>(r: { data: T; error: { message: string } | null }) => {
  if (r.error) throw new Error(traduci(r.error.message));
  return r.data;
};
function traduci(m: string) {
  if (/codice non valido/.test(m)) return "Codice d'invito non valido.";
  if (/scelte confermate/.test(m)) return "Le scelte confermate non si cambiano.";
  if (/row-level security/.test(m)) return "Non hai il permesso per farlo.";
  if (/rate limit/i.test(m)) return "Troppi tentativi: riprova tra qualche minuto.";
  return m;
}

export async function mandaLink(email: string) {
  ok(await sb().auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } }));
}
export async function esci() {
  await sb().auth.signOut();
}

export async function campagne(): Promise<Campagna[]> {
  const uid = (await sb().auth.getUser()).data.user?.id;
  const righe = ok(await sb().from("membri").select("ruolo, campagne(id, nome, codice)").eq("utente_id", uid ?? ""));
  return (righe as unknown as { ruolo: Ruolo; campagne: { id: string; nome: string; codice: string } }[])
    .filter((r) => r.campagne)
    .map((r) => ({ ...r.campagne, ruolo: r.ruolo }));
}
export async function creaCampagna(nome: string, mioNome: string) {
  return ok(await sb().rpc("crea_campagna", { nome_campagna: nome, nome_master: mioNome })) as { id: string };
}
export async function unisciti(codice: string, mioNome: string) {
  return ok(await sb().rpc("unisciti_campagna", { codice_invito: codice, nome_giocatore: mioNome })) as string;
}
export async function membri(campagna: string) {
  return ok(await sb().from("membri").select("utente_id, ruolo, nome").eq("campagna_id", campagna)) as { utente_id: string; ruolo: Ruolo; nome: string }[];
}
