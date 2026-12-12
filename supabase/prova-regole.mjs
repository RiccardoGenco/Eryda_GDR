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
await db.exec(readFileSync(new URL("./tavolo.sql", import.meta.url), "utf8"));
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

// ------------------------------------------------------------------ il tavolo: dadi, griglia, miniature
const righe = async (u, s, p) => (await come(u, () => q(s, p))).rows;
const tiro = async (u, args) => {
  const segnaposti = ["$1", ...args.map((_, i) => `$${i + 2}`)].join(",");
  return (await come(u, () => q(`select * from tira(${segnaposti})`, [c.id, ...args]))).rows[0];
};
await prova("giocatore tira un test 3d6 (tiene i due più bassi)", async () => {
  const t = await tiro(G, ["test", 3, 9, 0, "Atletica", false]);
  const attesi = [...t.dadi].sort((a, b) => a - b).slice(0, 2);
  if (t.dadi.length !== 3 || t.tenuti.join() !== attesi.join() || t.totale !== attesi[0] + attesi[1] || t.riuscito !== (t.totale < 9)) errori++;
  return `${t.dadi} → ${t.tenuti} = ${t.totale}, ${t.riuscito ? "riesce" : "fallisce"}`;
});
await prova("i dadi sono tutti tra 1 e 6 e tutte le facce escono", async () => {
  const t = await tiro(M, ["libero", 20, null, 0, "", true]);
  const molti = (await q("select array_agg(d6()) as d from generate_series(1,600)")).rows[0].d;
  const facce = new Set(molti);
  if (t.dadi.some((x) => x < 1 || x > 6) || molti.some((x) => x < 1 || x > 6) || facce.size !== 6) errori++;
  return `${facce.size} facce su 600 tiri`;
});
await prova("Master tira di nascosto", async () => (await tiro(M, ["attacco", 2, 10, -2, "Ombra", true])).nascosto);
await prova("giocatore NON vede il tiro nascosto del Master", async () => { const r = await righe(G, "select etichetta from tiri where autore_id=$1", [M]); if (r.length) errori++; return `${r.length} tiri del Master visibili`; });
await prova("estraneo NON vede i tiri", async () => { const r = await righe(X, "select * from tiri"); if (r.length) errori++; return `${r.length} tiri`; });
await prova("estraneo NON tira nella campagna (deve fallire)", () => tiro(X, ["test", 2, 9, 0, "", false]));
await prova("giocatore NON inserisce un tiro a mano (deve fallire)", () => come(G, () => q("insert into tiri (campagna_id, autore_id, tipo, dadi, tenuti, totale) values ($1,$2,'test','{1,1}','{1,1}',2)", [c.id, G])));
await prova("giocatore NON rivela il tiro del Master (deve fallire)", async () => { const id = (await righe(M, "select id from tiri where etichetta='Ombra'"))[0].id; await come(G, () => q("select rivela_tiro($1)", [id])); });
await prova("Master rivela e il giocatore lo vede", async () => {
  const id = (await righe(M, "select id from tiri where etichetta='Ombra'"))[0].id;
  await come(M, () => q("select rivela_tiro($1)", [id]));
  const r = await righe(G, "select etichetta from tiri where id=$1", [id]);
  if (r.length !== 1) errori++;
  return `${r.length} visibile`;
});
await prova("attacco: 1-1 critico e 6-6 fallisce", async () => {
  // si forza il dado per controllare l'interpretazione
  await q("create or replace function d6_vero() returns int language sql as $$ select 1 $$");
  await q("alter function d6() rename to d6_casuale"); await q("alter function d6_vero() rename to d6");
  const a = await tiro(G, ["attacco", 2, 0, 0, "", false]);
  await q("create or replace function d6() returns int language sql as $$ select 6 $$");
  const b = await tiro(G, ["attacco", 2, 99, 0, "", false]);
  await q("drop function d6()"); await q("alter function d6_casuale() rename to d6");
  if (!a.critico || !a.riuscito || b.riuscito !== false || !b.doppio) errori++;
  return `1-1 contro 0: ${a.riuscito ? "colpisce" : "manca"}; 6-6 contro 99: ${b.riuscito ? "colpisce" : "manca"}`;
});
await prova("incantesimo: 6-6 fallisce, niente critico; danno critico raddoppia i dadi", async () => {
  await q("alter function d6() rename to d6_casuale"); await q("create or replace function d6() returns int language sql as $$ select 1 $$");
  const a = await tiro(G, ["incantesimo", 2, 9, -2, "Scintilla", false]);
  const dd = await tiro(G, ["danno", 3, null, 2, "critico", false, true]);
  await q("drop function d6()"); await q("alter function d6_casuale() rename to d6");
  if (a.critico || !a.riuscito || a.margine !== 5 || dd.totale !== 8 || !dd.per_due) errori++;
  return `attivazione 1-1 contro 7: margine ${a.margine}; danno 3d6 [1,1,1] × 2 + 2 = ${dd.totale}`;
});

const sc = (await righe(M, "insert into scontri (campagna_id, nome, colonne, righe) values ($1,'Ponte',10,8) returning *", [c.id]))[0];
await prova("giocatore NON crea uno scontro (deve fallire)", () => come(G, () => q("insert into scontri (campagna_id) values ($1)", [c.id])));
await prova("giocatore vede lo scontro", async () => { const r = await righe(G, "select * from scontri"); if (r.length !== 1) errori++; return `${r.length} scontri`; });
const ped = async (nome, x, y, extra = {}) => (await righe(M,
  "insert into pedine (scontro_id, campagna_id, nome, x, y, visibile, giocatore_id, agilita) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id",
  [sc.id, c.id, nome, x, y, extra.visibile ?? true, extra.giocatore ?? null, extra.agilita ?? 0]))[0].id;
const eroe = await ped("Hilde", 1, 1, { giocatore: G, agilita: 2 });
await ped("Lupo", 5, 5);
await ped("Spia", 3, 3, { visibile: false });
await ped("Ombra", 7, 2);
await prova("giocatore NON crea pedine (deve fallire)", () => come(G, () => q("insert into pedine (scontro_id, campagna_id, nome) values ($1,$2,'X')", [sc.id, c.id])));
await prova("Master copre la casella 7_2", () => come(M, () => q("update scontri set coperte = array['7_2'] where id=$1", [sc.id])));
await prova("giocatore vede solo le pedine visibili su caselle scoperte", async () => {
  const n = (await righe(G, "select nome from pedine order by nome")).map((r) => r.nome).join();
  if (n !== "Hilde,Lupo") errori++;
  return n;
});
await prova("Master vede tutte le pedine", async () => { const n = (await righe(M, "select * from pedine")).length; if (n !== 4) errori++; return `${n} pedine`; });
await prova("giocatore muove la sua pedina fuori dai round", () => come(G, () => q("update pedine set x=2, y=1 where id=$1", [eroe])));
await prova("giocatore NON muove il lupo", async () => { const r = await come(G, () => q("update pedine set x=0 where nome='Lupo'")); if (r.affectedRows) errori++; return `${r.affectedRows} righe`; });
await prova("giocatore NON si rende invisibile (deve fallire)", () => come(G, () => q("update pedine set visibile=false where id=$1", [eroe])));
await prova("giocatore NON esce dalla griglia (deve fallire)", () => come(G, () => q("update pedine set x=10 where id=$1", [eroe])));
await prova("giocatore NON apre un round (deve fallire)", () => come(G, () => q("select nuovo_round($1)", [sc.id])));
await prova("Master apre il round: iniziativa tirata dal database", async () => {
  await come(M, () => q("select nuovo_round($1)", [sc.id]));
  const p = await righe(M, "select nome, iniziativa, agilita from pedine order by iniziativa desc, agilita desc");
  const s = (await righe(M, "select round, turno from scontri where id=$1", [sc.id]))[0];
  if (p.some((x) => x.iniziativa < 1 + x.agilita || x.iniziativa > 6 + x.agilita) || s.round !== 1 || !s.turno) errori++;
  return p.map((x) => `${x.nome} ${x.iniziativa}`).join(", ");
});
await prova("fuori turno il giocatore non muove (o muove nel suo turno)", async () => {
  await come(M, () => q("select dai_turno($1, (select id from pedine where nome='Lupo'))", [sc.id]));
  let rifiutato = false;
  try { await come(G, () => q("update pedine set x=3 where id=$1", [eroe])); } catch { rifiutato = true; }
  await come(M, () => q("select dai_turno($1,$2)", [sc.id, eroe]));
  await come(G, () => q("update pedine set x=3, punti_azione=3 where id=$1", [eroe]));
  if (!rifiutato) errori++;
  return rifiutato ? "rifiutato fuori turno, ammesso nel turno" : "mosso fuori turno!";
});
await prova("giocatore passa il suo turno", () => come(G, () => q("select passa_turno($1)", [sc.id])));
await prova("giocatore NON passa il turno altrui (deve fallire)", () => come(G, () => q("select passa_turno($1)", [sc.id])));
await prova("il turno arriva in fondo e si svuota", async () => {
  for (let i = 0; i < 5; i++) await come(M, () => q("select passa_turno($1)", [sc.id]));
  const s = (await righe(M, "select turno from scontri where id=$1", [sc.id]))[0];
  if (s.turno !== null) errori++;
  return "round finito";
});
await prova("Master chiude i round", () => come(M, () => q("select fine_round($1)", [sc.id])));

const mid = "00000000-0000-0000-0000-0000000000f1";
await prova("giocatore registra una sua miniatura", () => come(G, () => q("insert into miniature (id, campagna_id, nome, percorso) values ($1,$2,'Hilde',$3)", [mid, c.id, `${c.id}/${mid}.webp`])));
await prova("giocatore carica il file della miniatura", () => come(G, () => q("insert into storage.objects (bucket_id, name) values ('miniature',$1)", [`${c.id}/${mid}.webp`])));
await prova("giocatore NON carica file senza riga (deve fallire)", () => come(G, () => q("insert into storage.objects (bucket_id, name) values ('miniature',$1)", [`${c.id}/altro.webp`])));
await prova("giocatore mette la sua miniatura sulla sua pedina", () => come(G, () => q("update pedine set miniatura_id=$1 where id=$2", [mid, eroe])));
const mlupo = "00000000-0000-0000-0000-0000000000f2", mspia = "00000000-0000-0000-0000-0000000000f3";
await come(M, () => q("insert into miniature (id, campagna_id, percorso) values ($1,$2,$3),($4,$2,$5)", [mlupo, c.id, `${c.id}/${mlupo}.webp`, mspia, `${c.id}/${mspia}.webp`]));
await come(M, () => q("insert into storage.objects (bucket_id, name) values ('miniature',$1),('miniature',$2)", [`${c.id}/${mlupo}.webp`, `${c.id}/${mspia}.webp`]));
await come(M, () => q("update pedine set miniatura_id=$1 where nome='Lupo'; ", [mlupo]));
await come(M, () => q("update pedine set miniatura_id=$1 where nome='Spia'", [mspia]));
await prova("giocatore vede la miniatura del lupo ma non quella della spia nascosta", async () => {
  const n = (await righe(G, "select name from storage.objects where bucket_id='miniature' order by name")).map((r) => r.name.split("/")[1].slice(-7, -5)).join();
  if (n !== "f1,f2") errori++;
  return n;
});
await prova("estraneo non vede miniature", async () => { const n = (await righe(X, "select * from storage.objects where bucket_id='miniature'")).length; if (n) errori++; return `${n} file`; });
await prova("Master carica lo sfondo dello scontro", () => come(M, () => q("insert into storage.objects (bucket_id, name) values ('scontri',$1)", [`${c.id}/${sc.id}.webp`])));
await come(M, () => q("update scontri set sfondo=$1 where id=$2", [`${c.id}/${sc.id}.webp`, sc.id]));
await prova("giocatore non vede lo sfondo finché il Master non lo mostra", async () => {
  const prima = (await righe(G, "select * from storage.objects where bucket_id='scontri'")).length;
  await come(M, () => q("update scontri set sfondo_visibile=true where id=$1", [sc.id]));
  const dopo = (await righe(G, "select * from storage.objects where bucket_id='scontri'")).length;
  if (prima !== 0 || dopo !== 1) errori++;
  return `prima ${prima}, dopo ${dopo}`;
});
await prova("giocatore NON carica sfondi (deve fallire)", () => come(G, () => q("insert into storage.objects (bucket_id, name) values ('scontri',$1)", [`${c.id}/x.webp`])));
console.log(errori ? `${errori} regole sbagliate` : "Tutte le regole di accesso tengono.");
process.exit(errori ? 1 : 0);
