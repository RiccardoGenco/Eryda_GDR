// Prova le regole di accesso di schema.sql su un Postgres in memoria (PGlite), con auth e storage simulati.
// npm run prova:database
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "fs";
const db = new PGlite({ extensions: { pgcrypto } });
const q = (s, p) => db.query(s, p);
await db.exec(`
create role authenticated; create role anon;
create schema extensions; create extension pgcrypto schema extensions;
create schema auth;
create table auth.users (instance_id uuid, id uuid primary key, aud text, role text, email text, encrypted_password text, email_confirmed_at timestamptz,
  raw_app_meta_data jsonb, raw_user_meta_data jsonb, created_at timestamptz, updated_at timestamptz,
  confirmation_token text, recovery_token text, email_change_token_new text, email_change text);
create table auth.identities (id uuid primary key, user_id uuid, provider_id text, identity_data jsonb, provider text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id serial primary key, bucket_id text, name text); alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'),1)-1] $$;
create or replace function storage.filename(name text) returns text language sql immutable as $$ select (string_to_array(name, '/'))[array_length(string_to_array(name, '/'),1)] $$;
create publication supabase_realtime;
grant usage on schema public, auth, storage to authenticated;
`);
await db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8").replace("create extension if not exists pgcrypto;", "set search_path = public, extensions;"));
await db.exec(readFileSync(new URL("./registrazione.sql", import.meta.url), "utf8"));
await db.exec(`grant all on all tables in schema public to authenticated; grant all on storage.objects to authenticated; grant usage, select on all sequences in schema storage to authenticated; grant execute on all functions in schema public to authenticated;`);
const M = "00000000-0000-0000-0000-00000000000a", G = "00000000-0000-0000-0000-00000000000b", X = "00000000-0000-0000-0000-00000000000c";
await db.exec(`insert into auth.users (id) values ('${M}'),('${G}'),('${X}')`);
const come = async (u, f) => { await db.exec(`set role authenticated; set test.uid = '${u}'`); try { return await f(); } finally { await db.exec(`reset role`); } };
let errori = 0;
const prova = async (nome, f) => {
  const atteso = nome.includes("deve fallire") ? "rifiutato" : "ammesso";
  let esito, nota = "";
  try { const r = await f(); esito = "ammesso"; nota = typeof r === "object" ? "" : String(r ?? ""); } catch (e) { esito = "rifiutato"; nota = e.message; }
  if (esito !== atteso) errori++;
  console.log(esito === atteso ? "ok " : "ERR", nome, "·", esito, nota);
};
const c = (await come(M, () => q("select * from crea_campagna('Prova','Ric')"))).rows[0];

await prova("giocatore entra col codice", () => come(G, () => q("select unisciti_campagna($1,'Gio')", [c.codice.toLowerCase()])));
const pg = (id, conf) => JSON.stringify({ id, registro: [{ acquisto: { tipo: "attacco" }, confermata: conf }] });
await prova("giocatore crea il suo PG", () => come(G, () => q("insert into personaggi (id, campagna_id, dati) values ('pg1',$1,$2)", [c.id, pg("pg1", true)])));
await prova("estraneo NON vede il PG", async () => { const r = await come(X, () => q("select * from personaggi")); if (r.rows.length) errori++; return `${r.rows.length} righe`; });
await prova("estraneo NON entra in campagna senza codice", async () => { const r = await come(X, () => q("select * from campagne")); if (r.rows.length) errori++; return `${r.rows.length} righe`; });
await prova("Master vede il PG", async () => { const n = (await come(M, () => q("select id from personaggi"))).rows.length; if (n !== 1) errori++; return `${n} personaggi`; });
await prova("giocatore NON cambia scelta confermata (deve fallire)", () => come(G, () => q("update personaggi set dati = $1 where id='pg1'", [JSON.stringify({ id: "pg1", registro: [] })])));
await prova("giocatore aggiunge una scelta in bozza", () => come(G, () => q("update personaggi set dati = jsonb_set(dati, '{registro,1}', '{\"acquisto\":{\"tipo\":\"difesa\"}}') where id='pg1'")));
await prova("Master cambia scelta confermata", () => come(M, () => q("update personaggi set dati = $1 where id='pg1'", [JSON.stringify({ id: "pg1", registro: [] })])));
await prova("estraneo NON crea PG nella campagna (deve fallire)", () => come(X, () => q("insert into personaggi (id, campagna_id, dati) values ('pg2',$1,'{}')", [c.id])));
await prova("Master crea la mappa", () => come(M, () => q("insert into mappe (campagna_id, larghezza, altezza, lato, colonne, righe) values ($1,2400,1650,150,16,11)", [c.id])));
await prova("giocatore NON scrive la mappa", async () => { const r = await come(G, () => q("update mappe set maschera='x' where campagna_id=$1", [c.id])); if (r.affectedRows) errori++; return `${r.affectedRows} righe cambiate`; });
await prova("Master carica tasselli", () => come(M, () => q("insert into storage.objects (bucket_id, name) values ('mappe',$1),('mappe',$2)", [`${c.id}/0_0.webp`, `${c.id}/5_3.webp`])));
await prova("giocatore NON carica tasselli (deve fallire)", () => come(G, () => q("insert into storage.objects (bucket_id, name) values ('mappe',$1)", [`${c.id}/1_1.webp`])));
await prova("Master scopre la cella 5_3", () => come(M, () => q("select imposta_celle($1, array['5_3'])", [c.id])));
await prova("giocatore vede solo il tassello scoperto", async () => { const n = (await come(G, () => q("select name from storage.objects"))).rows.map((r) => r.name.split("/")[1]); if (n.join() !== "5_3.webp") errori++; return n.join(); });
await prova("estraneo non vede tasselli", async () => { const n = (await come(X, () => q("select name from storage.objects"))).rows.length; if (n) errori++; return `${n} tasselli`; });
await prova("giocatore NON imposta celle (deve fallire)", () => come(G, () => q("select imposta_celle($1, array['0_0'])", [c.id])));
const ospite = async (f) => { await db.exec(`set role anon`); try { return await f(); } finally { await db.exec(`reset role`); } };
await db.exec(`grant usage on schema public to anon`);
await prova("ospite si registra con un nome", () => ospite(() => q("select registra('ric.genco@giocatori.eryda.it','Ric Genco','segreto1')")));
await prova("password cifrata e controllabile", async () => { const r = (await q("select encrypted_password = extensions.crypt('segreto1', encrypted_password) as ok, encrypted_password like '$2%' as bf, email_confirmed_at is not null as conf from auth.users where email='ric.genco@giocatori.eryda.it'")).rows[0]; if (!r?.ok || !r.bf || !r.conf) errori++; return JSON.stringify(r); });
await prova("stesso nome due volte (deve fallire)", () => ospite(() => q("select registra('ric.genco@giocatori.eryda.it','x','altra123')")));
await prova("indirizzo esterno (deve fallire)", () => ospite(() => q("select registra('qualcuno@gmail.com','x','altra123')")));
await prova("password corta (deve fallire)", () => ospite(() => q("select registra('nuovo@giocatori.eryda.it','x','123')")));
console.log(errori ? `${errori} regole sbagliate` : "Tutte le regole di accesso tengono.");
process.exit(errori ? 1 : 0);
