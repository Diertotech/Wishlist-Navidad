-- Family Wishlist: esquema, seguridad (RLS), acceso por dispositivo y fotos privadas.
-- Se aplica con `supabase db push` o pegándolo en el SQL Editor de Supabase.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Tablas públicas (expuestas por la API, protegidas con RLS)
-- ---------------------------------------------------------------------------

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 30),
  avatar_path text check (char_length(avatar_path) <= 300),
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  unique (family_id, display_name)
);
create index members_family_id_idx on public.members(family_id);

create table public.gifts (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  url text check (url is null or (char_length(url) <= 1000 and url ~* '^https?://[^\s]+$')),
  image_url text check (image_url is null or (char_length(image_url) <= 1000 and image_url ~* '^https://[^\s]+$')),
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index gifts_member_id_idx on public.gifts(member_id);

-- Un dispositivo (usuario anónimo de Supabase Auth) autorizado para una familia
-- y vinculado a un integrante. Solo el servidor escribe aquí.
create table public.family_access (
  family_id uuid not null references public.families(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  member_id uuid references public.members(id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (family_id, user_id)
);
create index family_access_user_id_idx on public.family_access(user_id);
create index family_access_member_id_idx on public.family_access(member_id);

-- ---------------------------------------------------------------------------
-- Esquema privado (no expuesto por la API): código familiar y registro de intentos
-- ---------------------------------------------------------------------------

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.family_codes (
  family_id uuid primary key references public.families(id) on delete cascade,
  code_hash text not null,
  updated_at timestamptz not null default now()
);

create table private.join_attempts (
  id bigint generated always as identity primary key,
  user_id uuid,
  ip text,
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index join_attempts_created_at_idx on private.join_attempts(created_at);

-- ---------------------------------------------------------------------------
-- Funciones auxiliares para RLS (SECURITY DEFINER evita políticas recursivas)
-- ---------------------------------------------------------------------------

create or replace function public.my_family_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select fa.family_id
  from public.family_access fa
  where fa.user_id = auth.uid() and fa.revoked_at is null
  limit 1;
$$;

create or replace function public.my_member_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select fa.member_id
  from public.family_access fa
  where fa.user_id = auth.uid() and fa.revoked_at is null
  limit 1;
$$;

revoke execute on function public.my_family_id() from public, anon;
revoke execute on function public.my_member_id() from public, anon;
grant execute on function public.my_family_id() to authenticated;
grant execute on function public.my_member_id() to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.families enable row level security;
alter table public.members enable row level security;
alter table public.gifts enable row level security;
alter table public.family_access enable row level security;

-- Sin acceso para visitantes sin sesión.
revoke all on public.families, public.members, public.gifts, public.family_access from anon;
-- Las personas autorizadas solo leen familia e integrantes; nunca los modifican.
revoke all on public.families, public.members, public.family_access from authenticated;
grant select on public.families, public.members, public.family_access to authenticated;
revoke all on public.gifts from authenticated;
grant select, insert, update, delete on public.gifts to authenticated;

create policy "ver mi familia" on public.families
  for select to authenticated using (id = public.my_family_id());

create policy "ver integrantes de mi familia" on public.members
  for select to authenticated using (family_id = public.my_family_id());

create policy "ver mi propio acceso" on public.family_access
  for select to authenticated using (user_id = auth.uid());

create policy "ver regalos de mi familia" on public.gifts
  for select to authenticated using (
    member_id in (select m.id from public.members m where m.family_id = public.my_family_id())
  );

-- Cada dispositivo solo escribe en la lista del integrante al que está vinculado.
create policy "agregar a mi lista" on public.gifts
  for insert to authenticated with check (member_id = public.my_member_id());

create policy "editar mi lista" on public.gifts
  for update to authenticated
  using (member_id = public.my_member_id())
  with check (member_id = public.my_member_id());

create policy "borrar de mi lista" on public.gifts
  for delete to authenticated using (member_id = public.my_member_id());

-- updated_at automático y sin manipulación desde el cliente
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then new.created_at := old.created_at; end if;
  return new;
end $$;

create trigger gifts_touch before insert or update on public.gifts
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Unirse a la familia: solo lo llama la Edge Function (service_role)
-- ---------------------------------------------------------------------------

create or replace function public.join_family(p_user uuid, p_code text, p_ip text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_family uuid;
  v_user_fails int;
  v_ip_fails int;
  v_all_fails int;
begin
  if p_user is null then raise exception 'sin_sesion'; end if;

  -- Límite de intentos fallidos (15 minutos): por dispositivo, por IP y global.
  select count(*) filter (where user_id = p_user),
         count(*) filter (where p_ip is not null and ip = p_ip),
         count(*)
    into v_user_fails, v_ip_fails, v_all_fails
  from private.join_attempts
  where not ok and created_at > now() - interval '15 minutes';

  if v_user_fails >= 5 or v_ip_fails >= 10 or v_all_fails >= 50 then
    raise exception 'demasiados_intentos';
  end if;

  select fc.family_id into v_family
  from private.family_codes fc
  where fc.code_hash = extensions.crypt(lower(btrim(coalesce(p_code, ''))), fc.code_hash)
  limit 1;

  insert into private.join_attempts(user_id, ip, ok) values (p_user, p_ip, v_family is not null);
  delete from private.join_attempts where created_at < now() - interval '7 days';

  if v_family is null then return null; end if;

  insert into public.family_access(family_id, user_id)
  values (v_family, p_user)
  on conflict (family_id, user_id) do update set revoked_at = null;

  return v_family;
end $$;

revoke execute on function public.join_family(uuid, text, text) from public, anon, authenticated;
grant execute on function public.join_family(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Elegir "quién soy" una sola vez por dispositivo (después solo lo cambia un admin)
-- ---------------------------------------------------------------------------

create or replace function public.claim_member(p_member uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_family uuid;
begin
  select fa.family_id into v_family
  from public.family_access fa
  where fa.user_id = auth.uid() and fa.revoked_at is null and fa.member_id is null
  limit 1;

  if v_family is null then raise exception 'ya_vinculado_o_sin_acceso'; end if;
  if not exists (select 1 from public.members m where m.id = p_member and m.family_id = v_family) then
    raise exception 'integrante_invalido';
  end if;

  update public.family_access set member_id = p_member
  where user_id = auth.uid() and family_id = v_family and member_id is null;
end $$;

revoke execute on function public.claim_member(uuid) from public, anon;
grant execute on function public.claim_member(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: los cambios de regalos llegan a los dispositivos autorizados (respeta RLS)
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.gifts;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Fotos familiares: bucket privado "avatars", ruta <family_id>/<archivo>
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public)
    values ('avatars', 'avatars', false)
    on conflict (id) do update set public = false;

    execute $p$
      create policy "familia ve sus fotos" on storage.objects
        for select to authenticated
        using (bucket_id = 'avatars' and (storage.foldername(name))[1] = public.my_family_id()::text)
    $p$;
  end if;
end $$;
