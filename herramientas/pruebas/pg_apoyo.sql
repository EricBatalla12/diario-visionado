-- Lo recaudado en Ko-fi (2026-12-17-apoyo.sql). Lo lanza pg.sh.
\set QUIET on
\pset format unaligned
\pset tuples_only on
create or replace function t_ok(que text, bien boolean) returns text language sql as $$ select case when coalesce(bien, false) then '✓ ' else '✗ FALLA ' end || que $$;
create or replace function t_err(q text) returns text language plpgsql as $$ begin execute q; return 'bien'; exception when others then return sqlerrm; end $$;
grant execute on function t_ok(text, boolean), t_err(text) to anon, authenticated;
\set U '''00000000-0000-4000-8000-0000000ab0a1'''
insert into auth.users values (:U);
insert into perfiles (id, alias) values (:U, 'apoya');

\echo -- Sin token puesto, nada
set role anon;
select t_ok('sin token configurado, no apunta', t_err($$select kiroku_kofi('x', '{"kofi_transaction_id":"t1","amount":"3.00","currency":"EUR","type":"Donation"}')$$) like '%kiroku_kofi: token%');
select t_ok('el total de partida es el euro de antes', (kiroku_apoyo()->>'total')::numeric = 1 and (kiroku_apoyo()->>'pagos')::int = 1);
reset role;
insert into apoyo_ajustes (token_sha) values (encode(sha256(convert_to('secreto-123', 'UTF8')), 'hex')) on conflict (id) do update set token_sha = excluded.token_sha;

\echo -- Con el token
set role anon;
select t_ok('token malo, no', t_err($$select kiroku_kofi('otro', '{"kofi_transaction_id":"t1","amount":"3.00","currency":"EUR","type":"Donation"}')$$) like '%kiroku_kofi: token%');
select t_ok('una propina de 3 €', kiroku_kofi('secreto-123', '{"kofi_transaction_id":"t1","amount":"3.00","currency":"EUR","type":"Donation","from_name":"Ana","email":"a@b.c","timestamp":"2026-12-13T10:00:00Z"}') = 'ok');
select t_ok('repetida (Ko-fi reintenta), una vez', kiroku_kofi('secreto-123', '{"kofi_transaction_id":"t1","amount":"3.00","currency":"EUR","type":"Donation"}') = 'ok');
select t_ok('una cuota mensual de 5 €', kiroku_kofi('secreto-123', '{"kofi_transaction_id":"t2","amount":"5","currency":"eur","type":"Subscription"}') = 'ok');
select t_ok('una venta de la tienda se apunta…', kiroku_kofi('secreto-123', '{"kofi_transaction_id":"t3","amount":"20.00","currency":"EUR","type":"Shop Order"}') = 'ok');
select t_ok('una en dólares se apunta…', kiroku_kofi('secreto-123', '{"kofi_transaction_id":"t4","amount":"4.00","currency":"USD","type":"Donation"}') = 'ok');
select t_ok('el pago de prueba del panel se apunta aparte', kiroku_kofi('secreto-123', '{"kofi_transaction_id":"00000000-1111-2222-3333-444444444444","message_id":"msg-a","amount":"3.00","currency":"EUR","type":"Donation"}') = 'prueba');
select t_ok('otra prueba (otro message_id), también', kiroku_kofi('secreto-123', '{"kofi_transaction_id":"00000000-1111-2222-3333-444444444444","message_id":"msg-b","amount":"3.00","currency":"EUR","type":"Donation"}') = 'prueba');
select t_ok('…y kiroku_apoyo cuenta 2 pruebas y la hora del último aviso', (kiroku_apoyo()->>'pruebas')::int = 2 and kiroku_apoyo()->>'ultimo_aviso' is not null);
select t_ok('sin id, error', t_err($$select kiroku_kofi('secreto-123', '{"amount":"3.00"}')$$) like '%sin id%');
select t_ok('cantidad rara, error', t_err($$select kiroku_kofi('secreto-123', '{"kofi_transaction_id":"t5","amount":"mucho"}')$$) like '%cantidad%');
select t_ok('cantidad negativa, error', t_err($$select kiroku_kofi('secreto-123', '{"kofi_transaction_id":"t6","amount":"-5"}')$$) <> 'bien');
select t_ok('…y el total solo suma propinas y cuotas en euros: 1 + 3 + 5', (kiroku_apoyo()->>'total')::numeric = 9 and (kiroku_apoyo()->>'pagos')::int = 3);
select t_ok('anon no lee la tabla', t_err('select * from apoyo') like '%permission denied%');
select t_ok('ni el token', t_err('select * from apoyo_ajustes') like '%permission denied%');
select t_ok('ni escribe', t_err($$insert into apoyo (id, cantidad, moneda) values ('x', 1000, 'EUR')$$) like '%permission denied%');
reset role;
select t_ok('no guarda nombre ni correo', not exists (select 1 from information_schema.columns where table_name = 'apoyo' and column_name in ('from_name', 'email', 'message')));

\echo -- Con sesión
set role authenticated; set request.jwt.claim.sub = :U;
select t_ok('con sesión también se ve el total', (kiroku_apoyo()->>'total')::numeric = 9);
select t_ok('pero no apunta pagos', t_err($$select kiroku_kofi('secreto-123', '{"kofi_transaction_id":"t9","amount":"100"}')$$) like '%permission denied%');
select t_ok('ni lee la tabla', t_err('select * from apoyo') like '%permission denied%');
reset role;
