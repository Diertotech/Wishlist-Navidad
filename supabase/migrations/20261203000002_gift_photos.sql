alter table public.gifts add column if not exists photo_path text
  check (photo_path is null or (char_length(photo_path) <= 300 and photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9._-]+$'));

create or replace function public.check_gift_photo_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.photo_path is not null and split_part(new.photo_path, '/', 2) <> new.member_id::text then
    raise exception 'foto_de_otro_integrante';
  end if;
  return new;
end $$;

drop trigger if exists gifts_photo_owner on public.gifts;
create trigger gifts_photo_owner before insert or update on public.gifts
  for each row execute function public.check_gift_photo_owner();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gift-photos', 'gift-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create policy "familia ve fotos de regalos" on storage.objects
  for select to authenticated
  using (bucket_id = 'gift-photos' and (storage.foldername(name))[1] = public.my_family_id()::text);

create policy "subir fotos a mi carpeta" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'gift-photos'
    and (storage.foldername(name))[1] = public.my_family_id()::text
    and (storage.foldername(name))[2] = public.my_member_id()::text
  );

create policy "borrar fotos de mi carpeta" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'gift-photos'
    and (storage.foldername(name))[1] = public.my_family_id()::text
    and (storage.foldername(name))[2] = public.my_member_id()::text
  );
