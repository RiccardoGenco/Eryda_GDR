// Il tavolo di gioco su Supabase: tiri di dado, scontro con pedine e turni, miniature (supabase/tavolo.sql).
// Chi vede cosa lo decidono le regole del database: qui si legge quello che arriva.
import { supabase } from "./client";

export type TipoTiro = "test" | "attacco" | "incantesimo" | "danno" | "libero" | "iniziativa";
export interface Tiro {
  id: string; campagna_id: string; autore_id: string; autore: string; tipo: TipoTiro; etichetta: string;
  dadi: number[]; tenuti: number[]; modificatore: number; valore: number | null; totale: number;
  riuscito: boolean | null; margine: number | null; critico: boolean; doppio: boolean; nascosto: boolean; per_due?: boolean; creato: string;
}
export interface Scontro {
  id: string; campagna_id: string; nome: string; colonne: number; righe: number; metri_casella: number;
  coperte: string[]; stile: string; semi: number; sfondo: string | null; sfondo_visibile: boolean; round: number; turno: string | null; attivo: boolean; aggiornato: string;
}
export type TipoPedina = "pg" | "png" | "oggetto";
export interface Pedina {
  id: string; scontro_id: string; campagna_id: string; nome: string; tipo: TipoPedina; colore: string;
  x: number; y: number; taglia: number; visibile: boolean; giocatore_id: string | null; personaggio_id: string | null;
  miniatura_id: string | null; agilita: number; movimento: number; iniziativa: number | null; bonus_iniziativa: number; spareggio: number; punti_azione: number;
}
export interface Miniatura { id: string; campagna_id: string; nome: string; percorso: string; caricata_da: string }

const sb = () => {
  if (!supabase) throw new Error("Il sito non è collegato al database.");
  return supabase;
};
function traduci(m: string) {
  if (/Could not find|schema cache|does not exist|tiri_tipo_check|stile|per_due/i.test(m)) return "Il tavolo non è aggiornato: nel pannello Supabase va eseguito (di nuovo) il file supabase/tavolo.sql.";
  if (/row-level security/.test(m)) return "Non hai il permesso per farlo.";
  if (/non è il tuo turno/.test(m)) return "Non è il tuo turno.";
  if (/fuori dalla griglia/.test(m)) return "Fuori dalla griglia.";
  if (/solo il Master/.test(m)) return "Lo può fare solo il Master.";
  return m;
}
const ok = <T,>(r: { data: unknown; error: { message: string } | null }): T => {
  if (r.error) throw new Error(traduci(r.error.message));
  return r.data as T;
};

// ------------------------------------------------------------------ dadi
export async function tiri(campagna: string, quanti = 60) {
  return ok<Tiro[]>(await sb().from("tiri").select("*").eq("campagna_id", campagna).order("creato", { ascending: false }).limit(quanti));
}
export interface RichiestaTiro { tipo: TipoTiro; n: number; valore?: number | null; modificatore?: number; etichetta?: string; nascosto?: boolean; perDue?: boolean }
export async function tira(campagna: string, t: RichiestaTiro) {
  return ok<Tiro>(await sb().rpc("tira", {
    c: campagna, tipo: t.tipo, n: t.n, valore: t.valore ?? null, modificatore: t.modificatore ?? 0, etichetta: (t.etichetta ?? "").slice(0, 80), nascosto: !!t.nascosto,
    // per_due solo quando serve: così i tiri funzionano anche prima di aver rieseguito tavolo.sql
    ...(t.perDue ? { per_due: true } : {}),
  }));
}
export async function rivela(tiro: string) {
  ok(await sb().rpc("rivela_tiro", { t: tiro }));
}
export async function pulisciTiri(campagna: string) {
  ok(await sb().from("tiri").delete().eq("campagna_id", campagna));
}
/** Avvisa a ogni tiro nuovo o rivelato (arrivano solo quelli che si possono vedere). */
export function ascoltaTiri(campagna: string, f: () => void) {
  const canale = sb().channel(`tiri-${campagna}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "tiri", filter: `campagna_id=eq.${campagna}` }, () => f())
    .subscribe();
  return () => void sb().removeChannel(canale);
}

// ------------------------------------------------------------------ scontro e pedine
export async function scontroAttivo(campagna: string) {
  return ok<Scontro | null>(await sb().from("scontri").select("*").eq("campagna_id", campagna).eq("attivo", true).order("creato", { ascending: false }).limit(1).maybeSingle());
}
export async function nuovoScontro(campagna: string, nome: string, colonne: number, righe: number, extra: { stile?: string; semi?: number } = {}) {
  ok(await sb().from("scontri").update({ attivo: false }).eq("campagna_id", campagna).eq("attivo", true));
  return ok<Scontro>(await sb().from("scontri").insert({ campagna_id: campagna, nome, colonne, righe, ...extra }).select().single());
}
export async function cambiaScontro(id: string, campi: Partial<Omit<Scontro, "id" | "campagna_id">>) {
  ok(await sb().from("scontri").update(campi).eq("id", id));
}
export async function pedine(scontro: string) {
  return ok<Pedina[]>(await sb().from("pedine").select("*").eq("scontro_id", scontro));
}
export async function nuovaPedina(p: Partial<Pedina> & { scontro_id: string; campagna_id: string; nome: string }) {
  return ok<Pedina>(await sb().from("pedine").insert(p).select().single());
}
export async function nuovePedine(lista: (Partial<Pedina> & { scontro_id: string; campagna_id: string; nome: string })[]) {
  if (lista.length) ok(await sb().from("pedine").insert(lista));
}
export async function cambiaPedina(id: string, campi: Partial<Pedina>) {
  ok(await sb().from("pedine").update(campi).eq("id", id));
}
export async function togliPedina(id: string) {
  ok(await sb().from("pedine").delete().eq("id", id));
}
export const nuovoRound = async (s: string) => void ok(await sb().rpc("nuovo_round", { s }));
export const passaTurno = async (s: string) => void ok(await sb().rpc("passa_turno", { s }));
export const daiTurno = async (s: string, p: string | null) => void ok(await sb().rpc("dai_turno", { s, p }));
export const fineRound = async (s: string) => void ok(await sb().rpc("fine_round", { s }));

/** Ogni cambio di scontro o pedine tocca la riga dello scontro: basta ascoltare quella e ricaricare. */
export function ascoltaScontri(campagna: string, f: () => void) {
  const canale = sb().channel(`scontri-${campagna}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "scontri", filter: `campagna_id=eq.${campagna}` }, () => f())
    .subscribe();
  return () => void sb().removeChannel(canale);
}

// ------------------------------------------------------------------ miniature e sfondi (archivi privati)
export async function miniature(campagna: string) {
  return ok<Miniatura[]>(await sb().from("miniature").select("*").eq("campagna_id", campagna).order("creata"));
}

/** Riduce l'immagine (lato lungo al massimo `lato`) e la salva in WebP tenendo la trasparenza. */
async function riduciImmagine(file: Blob, lato: number): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, lato / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((fatto, errore) => c.toBlob((b) => (b ? fatto(b) : errore(new Error("Immagine non leggibile."))), "image/webp", 0.9));
}

/** Carica una miniatura: prima la riga (che dà il permesso), poi il file. PNG con sfondo trasparente rende meglio. */
export async function caricaMiniatura(campagna: string, file: File, nome: string) {
  const id = crypto.randomUUID();
  const percorso = `${campagna}/${id}.webp`;
  const blob = await riduciImmagine(file, 512);
  const m = ok<Miniatura>(await sb().from("miniature").insert({ id, campagna_id: campagna, nome: nome.slice(0, 60), percorso }).select().single());
  const { error } = await sb().storage.from("miniature").upload(percorso, blob, { contentType: "image/webp" });
  if (error) { await sb().from("miniature").delete().eq("id", id); throw new Error(traduci(error.message)); }
  return m;
}
export async function togliMiniatura(m: Miniatura) {
  await sb().storage.from("miniature").remove([m.percorso]);
  ok(await sb().from("miniature").delete().eq("id", m.id));
}

const cacheImmagini = new Map<string, Promise<string | null>>();
/** Indirizzo locale (blob:) di un file di un archivio privato; null se non si può vedere. */
export function immagine(archivio: "miniature" | "scontri", percorso: string, versione = ""): Promise<string | null> {
  const k = `${archivio}/${percorso}?${versione}`;
  if (!cacheImmagini.has(k)) cacheImmagini.set(k, sb().storage.from(archivio).download(percorso)
    .then(({ data }) => (data ? URL.createObjectURL(data) : null))
    .catch(() => null)
    .then((u) => { if (!u) cacheImmagini.delete(k); return u; }));
  return cacheImmagini.get(k)!;
}

export async function caricaSfondo(s: Scontro, file: File) {
  const percorso = `${s.campagna_id}/${s.id}.webp`;
  const blob = await riduciImmagine(file, 2048);
  const { error } = await sb().storage.from("scontri").upload(percorso, blob, { upsert: true, contentType: "image/webp" });
  if (error) throw new Error(traduci(error.message));
  await cambiaScontro(s.id, { sfondo: percorso });
}
