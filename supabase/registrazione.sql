-- Registrazione con nome e password, senza email.
-- Supabase rifiuta gli indirizzi inventati (controlla che il dominio riceva posta), quindi l'utente si crea qui,
-- già confermato, con un indirizzo interno nome@giocatori.eryda.it che non riceve mai posta.
-- La password è salvata cifrata (bcrypt), come fa Supabase stesso. Si entra poi con il normale accesso a password.
-- Da eseguire nell'editor SQL di Supabase dopo schema.sql (si può rieseguire).

create or replace function public.registra(indirizzo text, nome text, parola text)
returns void language plpgsql security definer set search_path = public, extensions, auth as $$
declare
  uid uuid := gen_random_uuid();
  posta text := lower(trim(indirizzo));
begin
  if posta !~ '^[a-z0-9._-]{1,40}@giocatori\.eryda\.it$' then
    raise exception 'nome non valido' using errcode = '22023';
  end if;
  if length(coalesce(parola, '')) < 6 then
    raise exception 'password troppo corta' using errcode = '22023';
  end if;
  if exists (select 1 from auth.users u where u.email = posta) then
    raise exception 'nome già preso' using errcode = '23505';
  end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', posta,
    crypt(parola, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('nome', left(trim(nome), 40)), now(), now(),
    '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text,
    jsonb_build_object('sub', uid::text, 'email', posta, 'email_verified', true), 'email', now(), now(), now());
end $$;

revoke all on function public.registra(text, text, text) from public;
grant execute on function public.registra(text, text, text) to anon, authenticated;
