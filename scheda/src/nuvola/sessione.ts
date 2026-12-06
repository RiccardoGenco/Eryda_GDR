// Accesso con nome e password (senza conferma via email), campagne e ruolo.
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
const ok = <T,>(r: { data: T; error: { message: string } | null } | { data: unknown; error: { message: string } }): T => {
  if (r.error) throw new Error(traduci(r.error.message));
  return r.data as T;
};
function traduci(m: string) {
  if (/codice non valido/.test(m)) return "Codice d'invito non valido.";
  if (/scelte confermate/.test(m)) return "Le scelte confermate non si cambiano.";
  if (/row-level security/.test(m)) return "Non hai il permesso per farlo.";
  if (/rate limit/i.test(m)) return "Troppi tentativi: riprova tra qualche minuto.";
  if (/Invalid login credentials/i.test(m)) return "Nome o password sbagliati.";
  if (/already registered|already exists/i.test(m)) return "Questo nome è già preso: scegline un altro, o entra con la tua password.";
  if (/Password should be at least/i.test(m)) return "La password deve avere almeno 6 caratteri.";
  if (/Email address .* is invalid|invalid format/i.test(m)) return "Questo nome non va bene come accesso: prova con lettere e numeri, oppure usa la tua email.";
  if (/Email not confirmed/i.test(m)) return "L'accesso aspetta ancora la conferma via email: va disattivata in Supabase.";
  if (/Signups not allowed/i.test(m)) return "Le registrazioni sono chiuse.";
  return m;
}

// Chi non vuole dare l'email entra con un nome: diventa un indirizzo interno che non riceve posta.
const DOMINIO = "giocatori.eryda.it";
export function indirizzo(nome: string) {
  const n = nome.trim().toLowerCase();
  if (n.includes("@")) return n;
  const pulito = n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9._-]+/g, ".").replace(/^\.+|\.+$/g, "");
  if (!pulito) throw new Error("Scrivi un nome con almeno una lettera o un numero.");
  return `${pulito}@${DOMINIO}`;
}
export const nomeUtente = (s: Session) => (s.user.user_metadata?.nome as string | undefined) || (s.user.email ?? "").replace(`@${DOMINIO}`, "");

export async function entra(nome: string, password: string) {
  ok(await sb().auth.signInWithPassword({ email: indirizzo(nome), password }));
}
export async function registrati(nome: string, password: string) {
  const r = ok(await sb().auth.signUp({ email: indirizzo(nome), password, options: { data: { nome: nome.trim() } } }));
  if (!r.session) throw new Error("Registrazione fatta, ma il sito chiede ancora la conferma via email: il Master deve disattivarla in Supabase (Authentication > Sign In / Providers > Email > Confirm email).");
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
