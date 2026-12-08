alter table public.members add column if not exists birth_month smallint;
alter table public.members add column if not exists birth_day smallint;

alter table public.members drop constraint if exists members_birthday_valid;
alter table public.members add constraint members_birthday_valid check (
  (birth_month is null and birth_day is null)
  or (birth_month between 1 and 12 and birth_day between 1 and 31)
);
