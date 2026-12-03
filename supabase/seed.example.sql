-- Sembrado inicial (se ejecuta UNA vez, a mano, en el SQL Editor de Supabase).
-- 1. Cambia el código familiar de abajo por uno largo y difícil de adivinar
--    (ej.: cuatro palabras al azar y un número). Escríbelo en minúsculas.
-- 2. Ajusta los nombres si quieres.
-- No subas este archivo con el código real a GitHub.

with fam as (
  insert into public.families (name) values ('Nuestra familia') returning id
), mem as (
  insert into public.members (family_id, display_name, sort_order)
  select fam.id, m.name, m.ord
  from fam, (values ('Mamá', 1), ('Papá', 2), ('Hermana', 3), ('Yo', 4)) as m(name, ord)
  returning family_id
)
insert into private.family_codes (family_id, code_hash)
select fam.id, extensions.crypt(lower('CAMBIA-ESTO-pino-luna-cometa-7342'), extensions.gen_salt('bf'))
from fam;

-- ---------------------------------------------------------------------------
-- Tareas de administración frecuentes
-- ---------------------------------------------------------------------------

-- Ver dispositivos autorizados y a quién están vinculados:
-- select fa.user_id, m.display_name, fa.created_at, fa.revoked_at
-- from public.family_access fa left join public.members m on m.id = fa.member_id
-- order by fa.created_at;

-- Corregir "quién soy" de un dispositivo que eligió mal:
-- update public.family_access set member_id = (select id from public.members where display_name = 'Mamá')
-- where user_id = 'UUID-DEL-DISPOSITIVO';

-- Revocar un dispositivo (por ejemplo, un celular perdido):
-- update public.family_access set revoked_at = now() where user_id = 'UUID-DEL-DISPOSITIVO';

-- Rotar el código familiar (no revoca dispositivos ya autorizados; revócalos aparte si hace falta):
-- update private.family_codes set code_hash = extensions.crypt(lower('nuevo-codigo-largo'), extensions.gen_salt('bf')), updated_at = now();

-- Asignar una foto subida al bucket privado "avatars" en la carpeta <family_id>/:
-- update public.members set avatar_path = '<family_id>/mama.jpg' where display_name = 'Mamá';
