-- Prueba de seguridad (RLS) en un Postgres LOCAL con los stubs mínimos de Supabase
-- (supabase/tests/stubs.sql), la migración y el seed con el código 'pino-luna-cometa-7342'.
-- NO lo ejecutes contra tu proyecto real: crea usuarios de prueba y revoca accesos.
-- Cada bloque debe imprimir PASS; cualquier FAIL detiene el script.
\set ON_ERROR_STOP 1
set client_min_messages = notice;

insert into auth.users(id) values
  ('00000000-0000-0000-0000-0000000000a1'),  -- sin acceso
  ('00000000-0000-0000-0000-0000000000b1'),  -- se une y será Mamá
  ('00000000-0000-0000-0000-0000000000c1'),  -- se une y será Papá
  ('00000000-0000-0000-0000-0000000000d1');  -- intenta adivinar el código

create function pg_temp.as_user(u text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', u, false);
$$;

-- 1. Visitante sin sesión (anon) no lee nada
set role anon;
do $$ begin
  begin perform 1 from public.gifts; raise exception 'FAIL anon leyó gifts';
  exception when insufficient_privilege then raise notice 'PASS anon no lee regalos'; end;
  begin perform 1 from public.members; raise exception 'FAIL anon leyó members';
  exception when insufficient_privilege then raise notice 'PASS anon no lee integrantes'; end;
end $$;
reset role;

-- 2. Sesión anónima sin autorizar: no ve ni escribe
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
set role authenticated;
do $$ begin
  if (select count(*) from public.members) <> 0 then raise exception 'FAIL no autorizado ve integrantes'; end if;
  if (select count(*) from public.families) <> 0 then raise exception 'FAIL no autorizado ve familia'; end if;
  raise notice 'PASS no autorizado no ve datos';
  begin
    insert into public.gifts(member_id, title) select id, 'x' from public.members limit 1;
    insert into public.gifts(member_id, title) values ('00000000-0000-0000-0000-000000000000', 'x');
    raise exception 'FAIL no autorizado insertó';
  exception when insufficient_privilege or foreign_key_violation then raise notice 'PASS no autorizado no inserta'; end;
  begin perform public.join_family(auth.uid(), 'pino-luna-cometa-7342', null); raise exception 'FAIL cliente llamó join_family';
  exception when insufficient_privilege then raise notice 'PASS cliente no puede llamar join_family directo'; end;
  begin perform 1 from private.family_codes; raise exception 'FAIL leyó códigos';
  exception when insufficient_privilege then raise notice 'PASS esquema privado inaccesible'; end;
end $$;
reset role;

-- 3. join_family vía servidor: código incorrecto y correcto
set role service_role;
do $$ begin
  if public.join_family('00000000-0000-0000-0000-0000000000b1', 'codigo-falso', '1.1.1.1') is not null then raise exception 'FAIL código falso aceptado'; end if;
  raise notice 'PASS código incorrecto no da acceso';
  if public.join_family('00000000-0000-0000-0000-0000000000b1', '  Pino-Luna-Cometa-7342 ', '1.1.1.1') is null then raise exception 'FAIL código correcto rechazado'; end if;
  if public.join_family('00000000-0000-0000-0000-0000000000c1', 'pino-luna-cometa-7342', '2.2.2.2') is null then raise exception 'FAIL código correcto rechazado (c1)'; end if;
  raise notice 'PASS código correcto autoriza (sin importar mayúsculas/espacios)';
end $$;
reset role;

-- 4. Dispositivo autorizado sin integrante elegido: ve todo, no escribe
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
set role authenticated;
do $$ begin
  if (select count(*) from public.members) <> 4 then raise exception 'FAIL autorizado no ve 4 integrantes'; end if;
  raise notice 'PASS autorizado ve los 4 integrantes';
  begin
    insert into public.gifts(member_id, title) select id, 'x' from public.members where display_name = 'Mamá';
    raise exception 'FAIL escribió sin elegir integrante';
  exception when insufficient_privilege then raise notice 'PASS sin "quién soy" no escribe'; end;
  begin update public.family_access set member_id = null;
    raise exception 'FAIL modificó family_access';
  exception when insufficient_privilege then raise notice 'PASS no modifica su autorización'; end;
  begin insert into public.members(family_id, display_name) values (public.my_family_id(), 'Intruso');
    raise exception 'FAIL creó integrante';
  exception when insufficient_privilege then raise notice 'PASS no crea integrantes'; end;
end $$;
select public.claim_member((select id from public.members where display_name = 'Mamá'));
do $$ begin
  begin perform public.claim_member((select id from public.members where display_name = 'Papá'));
    raise exception 'FAIL cambió de integrante';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'PASS "quién soy" se elige una sola vez';
  end;
end $$;
-- 5. Mamá escribe en su lista y no en la de Papá
insert into public.gifts(member_id, title, url) select id, 'Pantuflas', 'https://tienda.cl/p' from public.members where display_name = 'Mamá';
do $$ begin
  begin insert into public.gifts(member_id, title) select id, 'x' from public.members where display_name = 'Papá';
    raise exception 'FAIL Mamá escribió en lista de Papá';
  exception when insufficient_privilege then raise notice 'PASS Mamá no agrega a la lista de Papá'; end;
  begin update public.gifts set member_id = (select id from public.members where display_name = 'Papá');
    raise exception 'FAIL movió regalo a otra lista';
  exception when insufficient_privilege then raise notice 'PASS no mueve regalos a otra lista'; end;
  begin insert into public.gifts(member_id, title, url) select id, 'x', 'javascript:alert(1)' from public.members where display_name = 'Mamá';
    raise exception 'FAIL aceptó URL peligrosa';
  exception when check_violation then raise notice 'PASS rechaza URL que no es http/https'; end;
end $$;
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
set role authenticated;
select public.claim_member((select id from public.members where display_name = 'Papá'));
do $$
declare n int;
begin
  if (select count(*) from public.gifts) <> 1 then raise exception 'FAIL Papá no ve regalo de Mamá'; end if;
  raise notice 'PASS Papá ve la lista de Mamá';
  update public.gifts set title = 'hackeado'; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL Papá editó regalo de Mamá'; end if;
  delete from public.gifts; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL Papá borró regalo de Mamá'; end if;
  raise notice 'PASS Papá no edita ni borra regalos de Mamá';
end $$;
reset role;

-- 6. Revocar dispositivo
update public.family_access set revoked_at = now() where user_id = '00000000-0000-0000-0000-0000000000b1';
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
set role authenticated;
do $$ begin
  if (select count(*) from public.gifts) <> 0 or (select count(*) from public.members) <> 0 then raise exception 'FAIL revocado sigue viendo'; end if;
  raise notice 'PASS dispositivo revocado pierde acceso';
end $$;
reset role;

-- 7. Límite de intentos
set role service_role;
do $$
declare i int;
begin
  for i in 1..5 loop perform public.join_family('00000000-0000-0000-0000-0000000000d1', 'adivina-' || i, '9.9.9.9'); end loop;
  begin perform public.join_family('00000000-0000-0000-0000-0000000000d1', 'pino-luna-cometa-7342', '9.9.9.9');
    raise exception 'FAIL no aplicó límite';
  exception when raise_exception then
    if sqlerrm <> 'demasiados_intentos' then raise; end if;
    raise notice 'PASS bloquea tras 5 intentos fallidos';
  end;
end $$;
reset role;
