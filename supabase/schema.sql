-- Eryda: database della campagna su Supabase.
-- Si incolla una volta sola nell'editor SQL del progetto (SQL Editor > New query > Run).
-- Ruoli: chi crea la campagna è Master e vede tutto; il giocatore vede e modifica solo i suoi personaggi.
-- Mappa: l'immagine è divisa in tasselli in un archivio privato; il giocatore scarica solo quelli scoperti.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------ tabelle
create table if not exists public.campagne (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(nome) between 1 and 80),
  codice text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  creata timestamptz not null default now()
);

create table if not exists public.membri (
  campagna_id uuid not null references public.campagne on delete cascade,
  utente_id uuid not null references auth.users on delete cascade,
  ruolo text not null check (ruolo in ('master', 'giocatore')),
  nome text not null default '',
  primary key (campagna_id, utente_id)
);

create table if not exists public.personaggi (
  id text primary key,
  campagna_id uuid not null references public.campagne on delete cascade,
  proprietario_id uuid not null default auth.uid() references auth.users on delete cascade,
  dati jsonb not null,
  aggiornato timestamptz not null default now()
);
create index if not exists personaggi_campagna on public.personaggi (campagna_id);

create table if not exists public.mappe (
  campagna_id uuid primary key references public.campagne on delete cascade,
  larghezza int not null,
  altezza int not null,
  lato int not null,          -- lato di un tassello, in pixel
  colonne int not null,
  righe int not null,
  maschera text,              -- PNG della nebbia (bianco = scoperto), data URL
  aggiornata timestamptz not null default now()
);

create table if not exists public.celle_scoperte (
  campagna_id uuid not null references public.campagne on delete cascade,
  cella text not null,        -- "colonna_riga", come il nome del tassello
  primary key (campagna_id, cella)
);

-- ------------------------------------------------------------------ chi sei nella campagna
create or replace function public.e_membro(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membri where campagna_id = c and utente_id = auth.uid());
$$;

create or replace function public.e_master(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membri where campagna_id = c and utente_id = auth.uid() and ruolo = 'master');
$$;

-- Crea una campagna: chi la crea ne diventa il Master.
create or replace function public.crea_campagna(nome_campagna text, nome_master text default '')
returns public.campagne language plpgsql security definer set search_path = public as $$
declare c campagne;
begin
  if auth.uid() is null then raise exception 'serve il login'; end if;
  insert into campagne (nome) values (nome_campagna) returning * into c;
  insert into membri (campagna_id, utente_id, ruolo, nome) values (c.id, auth.uid(), 'master', coalesce(nome_master, ''));
  return c;
end $$;

-- Entra in una campagna con il codice d'invito, come giocatore.
create or replace function public.unisciti_campagna(codice_invito text, nome_giocatore text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare c uuid;
begin
  if auth.uid() is null then raise exception 'serve il login'; end if;
  select id into c from campagne where codice = upper(trim(codice_invito));
  if c is null then raise exception 'codice non valido'; end if;
  insert into membri (campagna_id, utente_id, ruolo, nome) values (c, auth.uid(), 'giocatore', coalesce(nome_giocatore, ''))
  on conflict (campagna_id, utente_id) do nothing;
  return c;
end $$;

-- Il Master imposta in un colpo solo le celle scoperte della mappa.
create or replace function public.imposta_celle(c uuid, celle text[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not e_master(c) then raise exception 'solo il Master'; end if;
  delete from celle_scoperte where campagna_id = c and not (cella = any (celle));
  insert into celle_scoperte (campagna_id, cella) select c, x from unnest(celle) as x on conflict do nothing;
end $$;

-- Le scelte confermate del registro non si cambiano, salvo che lo faccia il Master.
create or replace function public.proteggi_registro() returns trigger
language plpgsql set search_path = public as $$
declare
  vecchio jsonb := coalesce(old.dati -> 'registro', '[]'::jsonb);
  nuovo jsonb := coalesce(new.dati -> 'registro', '[]'::jsonb);
  i int;
begin
  new.aggiornato := now();
  if e_master(old.campagna_id) then return new; end if;
  if new.proprietario_id <> old.proprietario_id or new.campagna_id <> old.campagna_id then
    raise exception 'solo il Master sposta un personaggio';
  end if;
  for i in 0 .. jsonb_array_length(vecchio) - 1 loop
    if coalesce((vecchio -> i ->> 'confermata')::boolean, false) and (nuovo -> i) is distinct from (vecchio -> i) then
      raise exception 'le scelte confermate non si cambiano';
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists proteggi_registro on public.personaggi;
create trigger proteggi_registro before update on public.personaggi
  for each row execute function public.proteggi_registro();

-- ------------------------------------------------------------------ regole di accesso (RLS)
alter table public.campagne enable row level security;
alter table public.membri enable row level security;
alter table public.personaggi enable row level security;
alter table public.mappe enable row level security;
alter table public.celle_scoperte enable row level security;

drop policy if exists "campagne: i membri leggono" on public.campagne;
create policy "campagne: i membri leggono" on public.campagne for select to authenticated using (e_membro(id));
drop policy if exists "campagne: il Master modifica" on public.campagne;
create policy "campagne: il Master modifica" on public.campagne for update to authenticated using (e_master(id)) with check (e_master(id));
drop policy if exists "campagne: il Master elimina" on public.campagne;
create policy "campagne: il Master elimina" on public.campagne for delete to authenticated using (e_master(id));

drop policy if exists "membri: i membri si vedono" on public.membri;
create policy "membri: i membri si vedono" on public.membri for select to authenticated using (e_membro(campagna_id));
drop policy if exists "membri: il Master gestisce" on public.membri;
create policy "membri: il Master gestisce" on public.membri for update to authenticated using (e_master(campagna_id)) with check (e_master(campagna_id));
drop policy if exists "membri: si esce o il Master toglie" on public.membri;
create policy "membri: si esce o il Master toglie" on public.membri for delete to authenticated using (utente_id = auth.uid() or e_master(campagna_id));

drop policy if exists "personaggi: proprietario o Master leggono" on public.personaggi;
create policy "personaggi: proprietario o Master leggono" on public.personaggi for select to authenticated
  using (proprietario_id = auth.uid() or e_master(campagna_id));
drop policy if exists "personaggi: ognuno crea i suoi" on public.personaggi;
create policy "personaggi: ognuno crea i suoi" on public.personaggi for insert to authenticated
  with check ((proprietario_id = auth.uid() and e_membro(campagna_id)) or e_master(campagna_id));
drop policy if exists "personaggi: proprietario o Master modificano" on public.personaggi;
create policy "personaggi: proprietario o Master modificano" on public.personaggi for update to authenticated
  using (proprietario_id = auth.uid() or e_master(campagna_id))
  with check (proprietario_id = auth.uid() or e_master(campagna_id));
drop policy if exists "personaggi: proprietario o Master eliminano" on public.personaggi;
create policy "personaggi: proprietario o Master eliminano" on public.personaggi for delete to authenticated
  using (proprietario_id = auth.uid() or e_master(campagna_id));

drop policy if exists "mappe: i membri leggono" on public.mappe;
create policy "mappe: i membri leggono" on public.mappe for select to authenticated using (e_membro(campagna_id));
drop policy if exists "mappe: il Master scrive" on public.mappe;
create policy "mappe: il Master scrive" on public.mappe for all to authenticated using (e_master(campagna_id)) with check (e_master(campagna_id));

drop policy if exists "celle: i membri leggono" on public.celle_scoperte;
create policy "celle: i membri leggono" on public.celle_scoperte for select to authenticated using (e_membro(campagna_id));
drop policy if exists "celle: il Master scrive" on public.celle_scoperte;
create policy "celle: il Master scrive" on public.celle_scoperte for all to authenticated using (e_master(campagna_id)) with check (e_master(campagna_id));

-- ------------------------------------------------------------------ tasselli della mappa (archivio privato)
insert into storage.buckets (id, name, public) values ('mappe', 'mappe', false) on conflict (id) do nothing;

-- percorso di un tassello: <campagna>/<colonna>_<riga>.webp
create or replace function public.tassello_visibile(percorso text) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when (storage.foldername(percorso))[1] !~ '^[0-9a-f-]{36}$' then false
    else e_master(((storage.foldername(percorso))[1])::uuid)
      or (e_membro(((storage.foldername(percorso))[1])::uuid) and exists (
        select 1 from celle_scoperte
        where campagna_id = ((storage.foldername(percorso))[1])::uuid
          and cella = split_part(storage.filename(percorso), '.', 1)))
  end;
$$;

create or replace function public.tassello_del_master(percorso text) returns boolean
language sql stable security definer set search_path = public as $$
  select (storage.foldername(percorso))[1] ~ '^[0-9a-f-]{36}$' and e_master(((storage.foldername(percorso))[1])::uuid);
$$;

drop policy if exists "tasselli: solo quelli scoperti" on storage.objects;
create policy "tasselli: solo quelli scoperti" on storage.objects for select to authenticated
  using (bucket_id = 'mappe' and public.tassello_visibile(name));
drop policy if exists "tasselli: il Master carica" on storage.objects;
create policy "tasselli: il Master carica" on storage.objects for insert to authenticated
  with check (bucket_id = 'mappe' and public.tassello_del_master(name));
drop policy if exists "tasselli: il Master sostituisce" on storage.objects;
create policy "tasselli: il Master sostituisce" on storage.objects for update to authenticated
  using (bucket_id = 'mappe' and public.tassello_del_master(name));
drop policy if exists "tasselli: il Master toglie" on storage.objects;
create policy "tasselli: il Master toglie" on storage.objects for delete to authenticated
  using (bucket_id = 'mappe' and public.tassello_del_master(name));

-- ------------------------------------------------------------------ tempo reale
-- I giocatori vedono la nebbia cambiare mentre il Master dipinge.
do $$ begin
  alter publication supabase_realtime add table public.mappe;
exception when duplicate_object then null; when undefined_object then null; end $$;
