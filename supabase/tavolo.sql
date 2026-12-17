-- Eryda: il tavolo di gioco della campagna (dadi condivisi, griglia di combattimento, miniature).
-- Si incolla nell'editor SQL di Supabase DOPO schema.sql (SQL Editor > New query > Run). Si può rieseguire.
--
-- Dadi: li tira il database con numeri casuali crittografici (funzione tira), non il browser: nessuno li trucca.
--   Un tiro nascosto lo vedono solo il Master e chi l'ha fatto, finché non viene rivelato.
-- Griglia: uno scontro per volta per campagna, con pedine, round, iniziativa e turno.
--   Il Master crea e nasconde pedine e copre caselle; il giocatore vede solo le pedine visibili su caselle scoperte
--   (più la sua) e muove solo la sua, nel suo turno o fuori dai round.
-- Miniature e sfondi: archivi privati "miniature" e "scontri"; ognuno vede solo quelle delle pedine che può vedere.

-- ------------------------------------------------------------------ dadi
create table if not exists public.tiri (
  id uuid primary key default gen_random_uuid(),
  campagna_id uuid not null references public.campagne on delete cascade,
  autore_id uuid not null references auth.users on delete cascade,
  autore text not null default '',
  tipo text not null check (tipo in ('test', 'attacco', 'danno', 'libero', 'iniziativa')),
  etichetta text not null default '' check (length(etichetta) <= 80),
  dadi int[] not null,
  tenuti int[] not null,
  modificatore int not null default 0,
  valore int,                 -- test e attacco: si riesce con un tiro MINORE di valore + modificatore
  totale int not null,
  riuscito boolean,
  margine int,
  critico boolean not null default false,
  doppio boolean not null default false,
  nascosto boolean not null default false,
  creato timestamptz not null default now()
);
create index if not exists tiri_campagna on public.tiri (campagna_id, creato desc);
-- aggiunte dopo la prima versione (si possono rieseguire): incantesimi e danno critico raddoppiato
alter table public.tiri add column if not exists per_due boolean not null default false;
alter table public.tiri drop constraint if exists tiri_tipo_check;
alter table public.tiri add constraint tiri_tipo_check check (tipo in ('test', 'attacco', 'incantesimo', 'danno', 'libero', 'iniziativa'));

-- Un d6 da byte casuali crittografici, scartando i valori che falserebbero la distribuzione.
create or replace function public.d6() returns int
language plpgsql volatile set search_path = public, extensions as $$
declare b int;
begin
  loop
    b := get_byte(gen_random_bytes(1), 0);
    exit when b < 252;
  end loop;
  return 1 + b % 6;
end $$;

-- Tira n dadi e li interpreta con le regole del manuale (cap. 27 e 30):
--   test: 2d6 sotto valore + modificatore; margine = differenza (se arrivano più dadi si tengono i due più bassi).
--   attacco: come il test, ma 1-1 è critico (colpisce sempre) e 6-6 fallisce sempre.
--   incantesimo: l'attivazione (cap. 38): parte sotto valore + modificatore (malus del gradino R e situazione);
--     il 6-6 fallisce sempre e non c'è critico.
--   danno e libero: somma dei dadi + modificatore; con per_due il valore dei dadi raddoppia (critico, cap. 27).
--   iniziativa: 1d6 più 1d6 per punto di Agilità (n dadi), sommati, + modificatore (scudo, armi).
drop function if exists public.tira(uuid, text, int, int, int, text, boolean);
create or replace function public.tira(
  c uuid, tipo text, n int default 2, valore int default null, modificatore int default 0,
  etichetta text default '', nascosto boolean default false, per_due boolean default false
) returns public.tiri
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  t tiri;
  d int[] := '{}';
  k int[];
  soglia int;
  i int;
begin
  if not e_membro(c) then raise exception 'solo i membri della campagna'; end if;
  if tipo not in ('test', 'attacco', 'incantesimo', 'danno', 'libero', 'iniziativa') then raise exception 'tipo di tiro sconosciuto'; end if;
  if tipo in ('test', 'attacco', 'incantesimo') and n < 2 then n := 2; end if;
  if n < 1 or n > 20 then raise exception 'da 1 a 20 dadi'; end if;
  for i in 1 .. n loop d := d || d6(); end loop;

  t.campagna_id := c;
  t.autore_id := auth.uid();
  t.autore := coalesce((select nullif(nome, '') from membri where campagna_id = c and utente_id = auth.uid()), '');
  t.tipo := tipo;
  t.etichetta := left(coalesce(etichetta, ''), 80);
  t.dadi := d;
  t.modificatore := coalesce(modificatore, 0);
  t.nascosto := coalesce(nascosto, false);
  t.critico := false;
  t.doppio := false;

  t.per_due := tipo = 'danno' and coalesce(per_due, false);
  if tipo in ('test', 'attacco', 'incantesimo') then
    select array_agg(x order by x) into k from (select x from unnest(d) as x order by x limit 2) s;
    t.tenuti := k;
    t.totale := k[1] + k[2];
    t.doppio := k[1] = k[2];
    t.valore := valore;
    if valore is not null then
      soglia := valore + t.modificatore;
      if tipo = 'attacco' and k[1] = 1 and k[2] = 1 then
        t.critico := true; t.riuscito := true;
      elsif tipo in ('attacco', 'incantesimo') and k[1] = 6 and k[2] = 6 then
        t.riuscito := false;
      else
        t.riuscito := t.totale < soglia;
      end if;
      if t.riuscito then t.margine := greatest(0, soglia - t.totale); end if;
    end if;
  else
    t.tenuti := d;
    t.totale := (select sum(x) from unnest(d) as x) * (case when t.per_due then 2 else 1 end) + t.modificatore;
  end if;

  insert into tiri (campagna_id, autore_id, autore, tipo, etichetta, dadi, tenuti, modificatore, valore, totale, riuscito, margine, critico, doppio, nascosto, per_due)
  values (t.campagna_id, t.autore_id, t.autore, t.tipo, t.etichetta, t.dadi, t.tenuti, t.modificatore, t.valore, t.totale, t.riuscito, t.margine, t.critico, t.doppio, t.nascosto, t.per_due)
  returning * into t;
  return t;
end $$;

-- Il Master (o chi l'ha fatto) rivela a tutti un tiro nascosto.
create or replace function public.rivela_tiro(t uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update tiri set nascosto = false
  where id = t and (autore_id = auth.uid() or e_master(campagna_id));
  if not found then raise exception 'solo il Master o chi ha tirato'; end if;
end $$;

-- ------------------------------------------------------------------ miniature (prima delle pedine, che le usano)
create table if not exists public.miniature (
  id uuid primary key default gen_random_uuid(),
  campagna_id uuid not null references public.campagne on delete cascade,
  nome text not null default '' check (length(nome) <= 60),
  percorso text not null unique,   -- <campagna>/<id>.webp nell'archivio "miniature"
  caricata_da uuid not null default auth.uid() references auth.users on delete cascade,
  creata timestamptz not null default now(),
  check (percorso = campagna_id::text || '/' || id::text || '.webp')
);

-- ------------------------------------------------------------------ griglia di combattimento
create table if not exists public.scontri (
  id uuid primary key default gen_random_uuid(),
  campagna_id uuid not null references public.campagne on delete cascade,
  nome text not null default 'Scontro' check (length(nome) between 1 and 80),
  colonne int not null default 24 check (colonne between 4 and 80),
  righe int not null default 16 check (righe between 4 and 80),
  metri_casella numeric not null default 1 check (metri_casella > 0 and metri_casella <= 10),
  coperte text[] not null default '{}',   -- caselle "colonna_riga" che il Master tiene coperte
  sfondo text,                            -- <campagna>/<scontro>.webp nell'archivio "scontri"
  sfondo_visibile boolean not null default false,
  round int not null default 0,           -- 0 = fuori dai round, si muove liberamente
  turno uuid,                             -- pedina di turno
  attivo boolean not null default true,
  aggiornato timestamptz not null default now(),
  creato timestamptz not null default now()
);
create index if not exists scontri_campagna on public.scontri (campagna_id, creato desc);
-- aggiunte dopo la prima versione: il terreno disegnato (mappe pronte) e il seme che lo rende sempre uguale
alter table public.scontri add column if not exists stile text not null default 'pietra';
alter table public.scontri add column if not exists semi int not null default 0;

create table if not exists public.pedine (
  id uuid primary key default gen_random_uuid(),
  scontro_id uuid not null references public.scontri on delete cascade,
  campagna_id uuid not null references public.campagne on delete cascade,
  nome text not null check (length(nome) between 1 and 40),
  tipo text not null default 'png' check (tipo in ('pg', 'png', 'oggetto')),   -- oggetto: albero, roccia, cassa... non entra nei turni
  colore text not null default '#8a2b2b' check (colore ~ '^#[0-9a-fA-F]{6}$'),
  x int not null default 0 check (x >= 0),
  y int not null default 0 check (y >= 0),
  taglia int not null default 1 check (taglia between 1 and 4),
  visibile boolean not null default true,
  giocatore_id uuid references auth.users on delete set null,
  personaggio_id text references public.personaggi on delete set null,
  miniatura_id uuid references public.miniature on delete set null,
  agilita int not null default 0,
  movimento int not null default 10 check (movimento between 0 and 200),   -- metri a round (cap. 30)
  iniziativa int,
  bonus_iniziativa int not null default 0,   -- modificatori fissi all'iniziativa (scudo grande -1, armi)
  spareggio real not null default 0,      -- a caso a ogni round: decide i pareggi di iniziativa e Agilità
  punti_azione int not null default 4 check (punti_azione between 0 and 8),
  creato timestamptz not null default now()
);
alter table public.pedine add column if not exists bonus_iniziativa int not null default 0;
create index if not exists pedine_scontro on public.pedine (scontro_id);

-- La campagna della pedina è sempre quella dello scontro; il giocatore cambia solo posizione, punti azione e miniatura.
create or replace function public.controlla_pedina() returns trigger
language plpgsql security definer set search_path = public as $$
declare s scontri;
begin
  select * into s from scontri where id = new.scontro_id;
  new.campagna_id := s.campagna_id;
  if tg_op = 'UPDATE' and not e_master(s.campagna_id) then
    if old.giocatore_id is distinct from auth.uid() then raise exception 'muovi solo la tua pedina'; end if;
    if s.round > 0 and s.turno is distinct from old.id then raise exception 'non è il tuo turno'; end if;
    if (to_jsonb(new) - array['x', 'y', 'punti_azione', 'miniatura_id']) is distinct from (to_jsonb(old) - array['x', 'y', 'punti_azione', 'miniatura_id']) then
      raise exception 'solo il Master cambia questa pedina';
    end if;
    if new.miniatura_id is distinct from old.miniatura_id and new.miniatura_id is not null
       and not exists (select 1 from miniature where id = new.miniatura_id and caricata_da = auth.uid()) then
      raise exception 'usa una miniatura che hai caricato tu';
    end if;
  end if;
  if new.x >= s.colonne or new.y >= s.righe then raise exception 'fuori dalla griglia'; end if;
  return new;
end $$;

drop trigger if exists controlla_pedina on public.pedine;
create trigger controlla_pedina before insert or update on public.pedine
  for each row execute function public.controlla_pedina();

-- Ogni cambio delle pedine "tocca" lo scontro: chi guarda riceve l'evento e ricarica le pedine che può vedere
-- (una pedina che diventa nascosta non manderebbe più eventi al giocatore).
create or replace function public.tocca_scontro() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update scontri set aggiornato = now() where id = coalesce(new.scontro_id, old.scontro_id);
  return null;
end $$;

drop trigger if exists tocca_scontro on public.pedine;
create trigger tocca_scontro after insert or update or delete on public.pedine
  for each row execute function public.tocca_scontro();

-- Nuovo round: il database tira l'iniziativa di tutti (1d6 + 1d6 per punto di Agilità, sommati, + bonus; cap. 30),
-- ridà 4 punti azione,
-- e il turno va al più alto. Pareggi: prima l'Agilità più alta, poi a caso (spareggio).
create or replace function public.nuovo_round(s uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare c uuid := (select campagna_id from scontri where id = s);
begin
  if not e_master(c) then raise exception 'solo il Master'; end if;
  update pedine set iniziativa = (select sum(d6()) from generate_series(0, greatest(0, agilita))) + bonus_iniziativa,
    spareggio = random(), punti_azione = 4 where scontro_id = s and tipo <> 'oggetto';
  update scontri set round = round + 1, aggiornato = now(),
    turno = (select id from pedine where scontro_id = s and tipo <> 'oggetto' order by iniziativa desc, agilita desc, spareggio, id limit 1)
  where id = s;
end $$;

-- Passa il turno al prossimo nell'ordine d'iniziativa. Lo fa il Master o chi ha il turno.
-- Dopo l'ultimo il turno resta vuoto: il round finisce e il Master ne apre un altro.
create or replace function public.passa_turno(s uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  sc scontri;
  ordine uuid[];
  pos int;
begin
  select * into sc from scontri where id = s;
  if sc.id is null or not e_membro(sc.campagna_id) then raise exception 'scontro non trovato'; end if;
  if not e_master(sc.campagna_id) and not exists (select 1 from pedine where id = sc.turno and giocatore_id = auth.uid()) then
    raise exception 'non è il tuo turno';
  end if;
  select array_agg(id order by iniziativa desc nulls last, agilita desc, spareggio, id) into ordine from pedine where scontro_id = s and tipo <> 'oggetto';
  pos := array_position(ordine, sc.turno);
  update scontri set turno = case when pos is null or pos >= coalesce(array_length(ordine, 1), 0) then null else ordine[pos + 1] end,
    aggiornato = now()
  where id = s;
end $$;

-- Il Master dà il turno a una pedina qualsiasi (turno spezzato, azioni preparate).
create or replace function public.dai_turno(s uuid, p uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not e_master((select campagna_id from scontri where id = s)) then raise exception 'solo il Master'; end if;
  update scontri set turno = p, aggiornato = now() where id = s and (p is null or exists (select 1 from pedine where id = p and scontro_id = s));
end $$;

-- Fine dei round: si torna a muoversi liberamente.
create or replace function public.fine_round(s uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not e_master((select campagna_id from scontri where id = s)) then raise exception 'solo il Master'; end if;
  update pedine set iniziativa = null, punti_azione = 4 where scontro_id = s;
  update scontri set round = 0, turno = null, aggiornato = now() where id = s;
end $$;

-- ------------------------------------------------------------------ regole di accesso (RLS)
alter table public.tiri enable row level security;
alter table public.miniature enable row level security;
alter table public.scontri enable row level security;
alter table public.pedine enable row level security;

-- tiri: si creano solo con tira(); i nascosti li vedono il Master e chi ha tirato
drop policy if exists "tiri: i membri leggono" on public.tiri;
create policy "tiri: i membri leggono" on public.tiri for select to authenticated
  using (e_membro(campagna_id) and (not nascosto or autore_id = auth.uid() or e_master(campagna_id)));
drop policy if exists "tiri: il Master pulisce" on public.tiri;
create policy "tiri: il Master pulisce" on public.tiri for delete to authenticated using (e_master(campagna_id));

-- scontri: i membri leggono, il Master gestisce
drop policy if exists "scontri: i membri leggono" on public.scontri;
create policy "scontri: i membri leggono" on public.scontri for select to authenticated using (e_membro(campagna_id));
drop policy if exists "scontri: il Master gestisce" on public.scontri;
create policy "scontri: il Master gestisce" on public.scontri for all to authenticated using (e_master(campagna_id)) with check (e_master(campagna_id));

-- pedine: il Master tutto; il giocatore la sua, e le altre se visibili e su caselle scoperte
drop policy if exists "pedine: chi può vederle" on public.pedine;
create policy "pedine: chi può vederle" on public.pedine for select to authenticated
  using (e_master(campagna_id) or (e_membro(campagna_id) and (giocatore_id = auth.uid() or (visibile and exists (
    select 1 from public.scontri s where s.id = scontro_id and not ((x::text || '_' || y::text) = any (s.coperte)))))));
drop policy if exists "pedine: il Master crea" on public.pedine;
create policy "pedine: il Master crea" on public.pedine for insert to authenticated with check (e_master(campagna_id));
drop policy if exists "pedine: Master o proprietario muovono" on public.pedine;
create policy "pedine: Master o proprietario muovono" on public.pedine for update to authenticated
  using (e_master(campagna_id) or giocatore_id = auth.uid()) with check (e_master(campagna_id) or giocatore_id = auth.uid());
drop policy if exists "pedine: il Master toglie" on public.pedine;
create policy "pedine: il Master toglie" on public.pedine for delete to authenticated using (e_master(campagna_id));

-- miniature: il Master e chi l'ha caricata; gli altri solo quelle delle pedine che vedono
drop policy if exists "miniature: chi può vederle" on public.miniature;
create policy "miniature: chi può vederle" on public.miniature for select to authenticated
  using (e_master(campagna_id) or caricata_da = auth.uid()
    or exists (select 1 from public.pedine p where p.miniatura_id = miniature.id));
drop policy if exists "miniature: i membri caricano" on public.miniature;
create policy "miniature: i membri caricano" on public.miniature for insert to authenticated
  with check (e_membro(campagna_id) and caricata_da = auth.uid());
drop policy if exists "miniature: il Master rinomina" on public.miniature;
create policy "miniature: il Master rinomina" on public.miniature for update to authenticated
  using (e_master(campagna_id) or caricata_da = auth.uid()) with check (e_master(campagna_id) or caricata_da = auth.uid());
drop policy if exists "miniature: Master o autore tolgono" on public.miniature;
create policy "miniature: Master o autore tolgono" on public.miniature for delete to authenticated
  using (e_master(campagna_id) or caricata_da = auth.uid());

-- ------------------------------------------------------------------ archivi privati: miniature e sfondi
insert into storage.buckets (id, name, public) values ('miniature', 'miniature', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('scontri', 'scontri', false) on conflict (id) do nothing;

-- un file di miniatura si legge se si legge la sua riga (le regole qui sopra), si carica solo dopo averla creata
drop policy if exists "miniature: file di chi può vederle" on storage.objects;
create policy "miniature: file di chi può vederle" on storage.objects for select to authenticated
  using (bucket_id = 'miniature' and exists (select 1 from public.miniature m where m.percorso = name));
drop policy if exists "miniature: file caricato dall'autore" on storage.objects;
create policy "miniature: file caricato dall'autore" on storage.objects for insert to authenticated
  with check (bucket_id = 'miniature' and exists (select 1 from public.miniature m where m.percorso = name and m.caricata_da = auth.uid()));
drop policy if exists "miniature: file sostituito dall'autore" on storage.objects;
create policy "miniature: file sostituito dall'autore" on storage.objects for update to authenticated
  using (bucket_id = 'miniature' and exists (select 1 from public.miniature m where m.percorso = name and m.caricata_da = auth.uid()));
drop policy if exists "miniature: file tolto da Master o autore" on storage.objects;
create policy "miniature: file tolto da Master o autore" on storage.objects for delete to authenticated
  using (bucket_id = 'miniature' and exists (select 1 from public.miniature m where m.percorso = name and (m.caricata_da = auth.uid() or public.e_master(m.campagna_id))));

-- sfondo dello scontro: il Master lo carica; i giocatori lo scaricano solo quando lui lo mostra
create or replace function public.sfondo_visibile(percorso text) returns boolean
language sql stable security definer set search_path = public as $$
  select (storage.foldername(percorso))[1] ~ '^[0-9a-f-]{36}$' and (
    e_master(((storage.foldername(percorso))[1])::uuid)
    or (e_membro(((storage.foldername(percorso))[1])::uuid) and exists (
      select 1 from scontri where sfondo = percorso and sfondo_visibile)));
$$;
drop policy if exists "sfondi: quando il Master li mostra" on storage.objects;
create policy "sfondi: quando il Master li mostra" on storage.objects for select to authenticated
  using (bucket_id = 'scontri' and public.sfondo_visibile(name));
drop policy if exists "sfondi: il Master carica" on storage.objects;
create policy "sfondi: il Master carica" on storage.objects for insert to authenticated
  with check (bucket_id = 'scontri' and public.tassello_del_master(name));
drop policy if exists "sfondi: il Master sostituisce" on storage.objects;
create policy "sfondi: il Master sostituisce" on storage.objects for update to authenticated
  using (bucket_id = 'scontri' and public.tassello_del_master(name));
drop policy if exists "sfondi: il Master toglie" on storage.objects;
create policy "sfondi: il Master toglie" on storage.objects for delete to authenticated
  using (bucket_id = 'scontri' and public.tassello_del_master(name));

-- ------------------------------------------------------------------ tempo reale
-- Tiri e scontri arrivano a tutti appena cambiano; le regole qui sopra decidono chi riceve cosa.
do $$ begin
  alter publication supabase_realtime add table public.tiri;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.scontri;
exception when duplicate_object then null; when undefined_object then null; end $$;
