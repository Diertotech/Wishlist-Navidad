create table if not exists public.gift_claims (
  id uuid primary key default gen_random_uuid(),
  gift_id uuid not null unique references public.gifts(id) on delete cascade,
  claimer_member_id uuid not null references public.members(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists gift_claims_claimer_idx on public.gift_claims(claimer_member_id);

alter table public.gift_claims enable row level security;

revoke all on public.gift_claims from anon, authenticated;

grant select, insert, delete on public.gift_claims to authenticated;

create or replace function public.can_see_claims_of(p_gift uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_member_id() is not null and exists (
    select 1 from public.gifts g join public.members m on m.id = g.member_id
    where g.id = p_gift and m.family_id = public.my_family_id() and g.member_id <> public.my_member_id()
  );
$$;

revoke execute on function public.can_see_claims_of(uuid) from public, anon;

grant execute on function public.can_see_claims_of(uuid) to authenticated;

drop policy if exists "ver regalos tomados de otros" on public.gift_claims;
create policy "ver regalos tomados de otros" on public.gift_claims for select to authenticated using (public.can_see_claims_of(gift_id));

drop policy if exists "tomar un regalo de otro" on public.gift_claims;
create policy "tomar un regalo de otro" on public.gift_claims for insert to authenticated with check (claimer_member_id = public.my_member_id() and public.can_see_claims_of(gift_id));

drop policy if exists "soltar mi regalo tomado" on public.gift_claims;
create policy "soltar mi regalo tomado" on public.gift_claims for delete to authenticated using (claimer_member_id = public.my_member_id());

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'gift_claims') then
    alter publication supabase_realtime add table public.gift_claims;
  end if;
end $$;
