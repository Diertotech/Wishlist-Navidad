alter table public.gifts add column if not exists photo_paths text[] not null default '{}';

alter table public.gifts drop constraint if exists gifts_photo_paths_max3;
alter table public.gifts add constraint gifts_photo_paths_max3 check (cardinality(photo_paths) <= 3);

update public.gifts set photo_paths = array[photo_path] where photo_path is not null and cardinality(photo_paths) = 0;

create or replace function public.sync_gift_photos() returns trigger
language plpgsql set search_path = '' as $$
declare p text;
begin
  if tg_op = 'UPDATE' and new.photo_paths = old.photo_paths and new.photo_path is distinct from old.photo_path then
    new.photo_paths := case when new.photo_path is null then '{}'::text[] else array[new.photo_path] end;
  elsif tg_op = 'INSERT' and cardinality(new.photo_paths) = 0 and new.photo_path is not null then
    new.photo_paths := array[new.photo_path];
  end if;
  foreach p in array new.photo_paths loop
    if p !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9._-]+$' or split_part(p, '/', 2) <> new.member_id::text then
      raise exception 'foto_de_otro_integrante';
    end if;
  end loop;
  new.photo_path := new.photo_paths[1];
  return new;
end $$;

drop trigger if exists gifts_sync_photos on public.gifts;
create trigger gifts_sync_photos before insert or update on public.gifts
  for each row execute function public.sync_gift_photos();
