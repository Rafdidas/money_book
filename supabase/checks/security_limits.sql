-- RLS, 권한, 사용량 상한 검사. 실행 방법은 docs/db-limits.md.
--
-- 로컬 DB에서만 실행한다. 임시 사용자를 만들고 대량의 행을 넣은 뒤 전부 rollback하지만,
-- 그동안 잠금을 잡고 csp_reports를 비우므로 운영 DB에는 쓰지 않는다.
-- 하나라도 어긋나면 `FAIL:` 오류로 멈추고, 끝까지 가면 마지막에 PASS를 출력한다.

\set ON_ERROR_STOP on
set client_min_messages = warning;
begin;

create function pg_temp.act_as(p_user uuid, p_role text default 'authenticated')
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', p_role, 'email', p_user || '@check.local')::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  execute format('set local role %I', p_role);
end $$;

-- 문장이 기대한 SQLSTATE(와 메시지)로 실패해야 한다.
create function pg_temp.fails(p_sql text, p_state text, p_message text default null)
returns void language plpgsql as $$
declare
  v_state text;
  v_message text;
begin
  begin
    execute p_sql;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_message = message_text;
    if v_state = p_state and (p_message is null or v_message = p_message) then return; end if;
    raise exception 'FAIL: % -> % %', p_sql, v_state, v_message;
  end;
  raise exception 'FAIL: expected % but succeeded: %', p_state, p_sql;
end $$;

-- 문장이 정확히 p_rows개의 행에 작용해야 한다.
create function pg_temp.affects(p_sql text, p_rows bigint)
returns void language plpgsql as $$
declare v_rows bigint;
begin
  execute p_sql;
  get diagnostics v_rows = row_count;
  if v_rows <> p_rows then
    raise exception 'FAIL: % rows (expected %): %', v_rows, p_rows, p_sql;
  end if;
end $$;

create function pg_temp.ensure(p_ok boolean, p_name text)
returns void language plpgsql as $$
begin
  if p_ok is not true then raise exception 'FAIL: %', p_name; end if;
end $$;

-- 사용자: a, b, c(상한 검사용)
\set a '00000000-0000-4000-8000-00000000000a'
\set b '00000000-0000-4000-8000-00000000000b'
\set c '00000000-0000-4000-8000-00000000000c'

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
select id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', id || '@check.local',
  '{"terms_agreed":"true","privacy_agreed":"true","age_confirmed":"true","terms_version":"v1","privacy_version":"v1"}'::jsonb
from unnest(array[:'a', :'b', :'c']) as id;

select pg_temp.ensure((select count(*) from public.profiles where id in (:'a', :'b', :'c')) = 3, 'signup profile');
select pg_temp.ensure((select count(*) from public.user_legal_consents where user_id in (:'a', :'b', :'c')) = 3, 'signup consent');

-- 권한 표 ---------------------------------------------------------------
select pg_temp.ensure(not exists (
  select 1 from pg_class c, unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and has_table_privilege('anon', c.oid, p)
), 'anon has no table privilege');
select pg_temp.ensure(not exists (
  select 1 from pg_class c, unnest(array['TRUNCATE','REFERENCES','TRIGGER']) p
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and has_table_privilege('authenticated', c.oid, p)
), 'authenticated has no truncate/references/trigger');
select pg_temp.ensure(not exists (
  select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
    and has_function_privilege('anon', p.oid, 'execute')
), 'anon cannot execute security definer functions');
select pg_temp.ensure(
  not has_function_privilege('authenticated', 'public.delete_expired_csp_reports()', 'execute')
  and has_function_privilege('service_role', 'public.delete_expired_csp_reports()', 'execute')
  and has_function_privilege('postgres', 'public.delete_expired_csp_reports()', 'execute'),
  'csp cleanup grants');
select pg_temp.ensure(to_regprocedure('public.take_stock_quote_rate_limit(integer,integer)') is null, 'wrapper dropped');

-- A가 자기 데이터를 만든다 -------------------------------------------------
select pg_temp.act_as(:'a');
insert into public.expenses (id, user_id, amount, type, category, memo, date)
  values ('10000000-0000-4000-8000-000000000001', :'a', 1, 'expense', 'x', '', current_date);
insert into public.savings_accounts (id, user_id, name, monthly_amount, payment_day, start_date)
  values ('10000000-0000-4000-8000-000000000002', :'a', 'x', 1, 1, current_date);
insert into public.savings_payments (user_id, savings_account_id, amount, payment_date)
  values (:'a', '10000000-0000-4000-8000-000000000002', 1, current_date);
insert into public.fixed_expense_rules (id, user_id, name, amount, payment_day, start_date)
  values ('10000000-0000-4000-8000-000000000003', :'a', 'x', 1, 1, current_date);
insert into public.fixed_expense_payments (user_id, fixed_expense_rule_id, amount, payment_date)
  values (:'a', '10000000-0000-4000-8000-000000000003', 1, current_date);
insert into public.investment_stocks (user_id, symbol, name, market, quantity, unit_price, account_type)
  values (:'a', '005930', 'x', 'KOSPI', 1, 1, 'ISA');
insert into public.investment_account_limits (user_id, year, account_type, amount) values (:'a', 2026, 'ISA', 1);
insert into public.user_custom_categories (user_id, entry_type, name) values (:'a', 'expense', 'x');
insert into public.inquiries (user_id, user_email, title, content)
  values (:'a', :'a' || '@check.local', 'title', 'long enough content');
reset role;

-- B는 A의 행을 읽거나 고치거나 지우거나 연결할 수 없다 ------------------------
select pg_temp.act_as(:'b');
do $$
declare
  t text;
  a constant uuid := '00000000-0000-4000-8000-00000000000a';
begin
  foreach t in array array['expenses','savings_accounts','savings_payments','fixed_expense_rules',
    'fixed_expense_payments','investment_stocks','investment_account_limits','user_custom_categories',
    'inquiries','user_legal_consents','profiles']
  loop
    perform pg_temp.affects(format('select 1 from public.%I where %I = %L', t,
      case t when 'profiles' then 'id' else 'user_id' end, a), 0);
  end loop;

  foreach t in array array['expenses','savings_accounts','savings_payments','fixed_expense_rules',
    'fixed_expense_payments','investment_stocks','investment_account_limits','user_custom_categories','inquiries']
  loop
    perform pg_temp.affects(format('update public.%I set user_id = user_id where user_id = %L', t, a), 0);
    if t in ('inquiries', 'investment_account_limits') then
      perform pg_temp.fails(format('delete from public.%I where user_id = %L', t, a), '42501');
    else
      perform pg_temp.affects(format('delete from public.%I where user_id = %L', t, a), 0);
    end if;
  end loop;

  foreach t in array array['expenses','savings_accounts','fixed_expense_rules']
  loop
    perform pg_temp.fails(case t
      when 'expenses' then format('insert into public.expenses (user_id, amount, type, category, date) values (%L, 1, ''expense'', ''x'', current_date)', a)
      when 'savings_accounts' then format('insert into public.savings_accounts (user_id, name, monthly_amount, payment_day, start_date) values (%L, ''x'', 1, 1, current_date)', a)
      else format('insert into public.fixed_expense_rules (user_id, name, amount, payment_day, start_date) values (%L, ''x'', 1, 1, current_date)', a)
    end, '42501');
  end loop;
end $$;
select pg_temp.fails(format($q$insert into public.savings_payments (user_id, savings_account_id, amount, payment_date)
  values (%L, '10000000-0000-4000-8000-000000000002', 1, current_date)$q$, :'b'), '42501');
select pg_temp.fails(format($q$insert into public.fixed_expense_payments (user_id, fixed_expense_rule_id, amount, payment_date)
  values (%L, '10000000-0000-4000-8000-000000000003', 1, current_date)$q$, :'b'), '42501');
-- 자기 납입 내역을 A의 계좌나 규칙으로 옮겨 연결할 수도 없다.
insert into public.savings_accounts (id, user_id, name, monthly_amount, payment_day, start_date)
  values ('30000000-0000-4000-8000-000000000001', :'b', 'x', 1, 1, current_date);
insert into public.savings_payments (user_id, savings_account_id, amount, payment_date)
  values (:'b', '30000000-0000-4000-8000-000000000001', 1, current_date);
insert into public.fixed_expense_rules (id, user_id, name, amount, payment_day, start_date)
  values ('30000000-0000-4000-8000-000000000002', :'b', 'x', 1, 1, current_date);
insert into public.fixed_expense_payments (user_id, fixed_expense_rule_id, amount, payment_date)
  values (:'b', '30000000-0000-4000-8000-000000000002', 1, current_date);
select pg_temp.fails($q$update public.savings_payments set savings_account_id = '10000000-0000-4000-8000-000000000002'$q$, '42501');
select pg_temp.fails($q$update public.fixed_expense_payments set fixed_expense_rule_id = '10000000-0000-4000-8000-000000000003'$q$, '42501');

-- role 변경과 동의 이력 직접 쓰기 ------------------------------------------
select pg_temp.fails($q$update public.profiles set role = 'ADMIN'$q$, '42501');
select pg_temp.fails(format($q$insert into public.profiles (id, role) values (%L, 'ADMIN')$q$, :'b'), '42501');
select pg_temp.fails(format($q$insert into public.user_legal_consents (user_id, terms_version, privacy_version, age_confirmed_at)
  values (%L, 'x', 'x', now())$q$, :'b'), '42501');
select pg_temp.fails('update public.user_legal_consents set terms_version = ''x''', '42501');
select pg_temp.fails('delete from public.user_legal_consents', '42501');
select pg_temp.fails('select * from public.csp_reports', '42501');
select pg_temp.fails('select * from public.stock_quote_rate_limits', '42501');
select pg_temp.fails('select * from public.stock_quote_daily_usage', '42501');
select pg_temp.fails(format('select public.take_stock_quote_daily_quota(%L, 1)', :'b'), '42501');
select pg_temp.fails('select public.delete_expired_csp_reports()', '42501');
select public.record_current_legal_consent('v2', 'v2');
select pg_temp.affects('select 1 from public.user_legal_consents', 2);
reset role;

-- anon은 모두 거부 --------------------------------------------------------
select pg_temp.act_as(null, 'anon');
do $$
declare t text;
begin
  foreach t in array array['expenses','savings_accounts','savings_payments','fixed_expense_rules',
    'fixed_expense_payments','investment_stocks','investment_account_limits','user_custom_categories',
    'inquiries','user_legal_consents','profiles','csp_reports','stock_quote_rate_limits','stock_quote_daily_usage']
  loop
    perform pg_temp.fails(format('select * from public.%I', t), '42501');
    perform pg_temp.fails(format('insert into public.%I default values', t), '42501');
    perform pg_temp.fails(format('delete from public.%I', t), '42501');
  end loop;
end $$;
select pg_temp.fails('select public.is_admin()', '42501');
select pg_temp.fails('select public.take_stock_quote_rate_limit()', '42501');
select pg_temp.fails('select public.record_current_legal_consent(''x'', ''x'')', '42501');
select pg_temp.fails('select public.mark_inquiry_answer_as_read(gen_random_uuid())', '42501');
select pg_temp.fails('select public.delete_expired_csp_reports()', '42501');
reset role;

-- 행 수 상한: 상한까지 허용, 1건 더와 대량 insert 거절, 넘은 뒤 수정과 삭제 허용 -----
create temporary table limit_cases (table_name text, max_rows int, columns text, row_values text);
insert into limit_cases values
  ('expenses', 50000, 'user_id, amount, type, category, date', '%L::uuid, g, ''expense'', ''x'', current_date'),
  ('savings_accounts', 300, 'user_id, name, monthly_amount, payment_day, start_date', '%L::uuid, ''x'', g, 1, current_date'),
  ('fixed_expense_rules', 500, 'user_id, name, amount, payment_day, start_date', '%L::uuid, ''x'', g, 1, current_date'),
  ('savings_payments', 30000, 'user_id, savings_account_id, amount, payment_date', '%L::uuid, ''20000000-0000-4000-8000-000000000001'', g, current_date'),
  ('fixed_expense_payments', 30000, 'user_id, fixed_expense_rule_id, amount, payment_date', '%L::uuid, ''20000000-0000-4000-8000-000000000002'', g, current_date'),
  ('investment_stocks', 1000, 'user_id, symbol, name, market, quantity, unit_price, account_type', '%L::uuid, ''005930'', ''x'', ''KOSPI'', g, 1, ''ISA'''),
  ('investment_account_limits', 500, 'user_id, year, account_type, amount', '%L::uuid, 2000 + (g - 1) / 2, case when mod(g, 2) = 1 then ''ISA'' else ''PENSION'' end, 1'),
  ('user_custom_categories', 500, 'user_id, entry_type, name', '%L::uuid, ''expense'', ''n'' || g');
grant select on limit_cases to authenticated;

-- 연도 check(2000~2200)와 unique 때문에 한 사용자의 연간 한도 행은 402개를 넘지 못한다.
-- 트리거를 확인하려고 이 트랜잭션에서만 check를 푼다.
alter table public.investment_account_limits drop constraint investment_account_limits_year_check;

-- 납입 내역이 가리킬 부모 행. 상한 검사의 개수에 들어가지 않게 나중에 지운다.
insert into public.savings_accounts (id, user_id, name, monthly_amount, payment_day, start_date)
  values ('20000000-0000-4000-8000-000000000001', :'b', 'parent', 1, 1, current_date);
insert into public.fixed_expense_rules (id, user_id, name, amount, payment_day, start_date)
  values ('20000000-0000-4000-8000-000000000002', :'b', 'parent', 1, 1, current_date);
update public.savings_accounts set user_id = :'c' where id = '20000000-0000-4000-8000-000000000001';
update public.fixed_expense_rules set user_id = :'c' where id = '20000000-0000-4000-8000-000000000002';

select pg_temp.act_as(:'c');
do $$
declare
  c constant uuid := '00000000-0000-4000-8000-00000000000c';
  l record;
  base text;
  start_count bigint;
begin
  for l in select * from limit_cases loop
    execute format('select count(*) from public.%I where user_id = %L', l.table_name, c) into start_count;
    base := format('insert into public.%I (%s) select %s from generate_series(%%s, %%s) g',
      l.table_name, l.columns, format(l.row_values, c));

    -- 상한을 걸치는 대량 insert는 전부 거절되고 한 행도 남지 않는다.
    perform pg_temp.fails(format(base, start_count + 1, l.max_rows + 1), 'P0001', 'user_row_limit_exceeded');
    perform pg_temp.affects(format('select 1 from public.%I where user_id = %L', l.table_name, c), start_count);

    perform pg_temp.affects(format(base, start_count + 1, l.max_rows), l.max_rows - start_count);
    perform pg_temp.fails(format(base, l.max_rows + 1, l.max_rows + 1), 'P0001', 'user_row_limit_exceeded');
  end loop;
end $$;

-- 상한에서 upsert로 기존 행만 갱신하는 것은 허용, 새 행이 생기면 거절
select pg_temp.affects(format($q$insert into public.investment_account_limits (user_id, year, account_type, amount)
  values (%L, 2000, 'ISA', 9) on conflict (user_id, year, account_type) do update set amount = excluded.amount$q$, :'c'), 1);
select pg_temp.fails(format($q$insert into public.investment_account_limits (user_id, year, account_type, amount)
  values (%L, 2000, 'ISA', 9), (%L, 2999, 'ISA', 9)
  on conflict (user_id, year, account_type) do update set amount = excluded.amount$q$, :'c', :'c'),
  'P0001', 'user_row_limit_exceeded');
select pg_temp.affects(format($q$insert into public.user_custom_categories (user_id, entry_type, name)
  values (%L, 'expense', 'n1') on conflict (user_id, entry_type, normalized_name) do update set name = excluded.name$q$, :'c'), 1);
reset role;

-- 상한을 이미 넘은 사용자(트리거를 끄고 만든다)도 조회, 수정, 삭제할 수 있다.
alter table public.savings_accounts disable trigger enforce_user_row_limit;
insert into public.savings_accounts (user_id, name, monthly_amount, payment_day, start_date)
  select :'c', 'over', 1, 1, current_date from generate_series(1, 5);
alter table public.savings_accounts enable trigger enforce_user_row_limit;
select pg_temp.act_as(:'c');
select pg_temp.affects($q$select 1 from public.savings_accounts where name = 'over'$q$, 5);
select pg_temp.affects($q$update public.savings_accounts set name = 'over' where name = 'over'$q$, 5);
select pg_temp.affects($q$delete from public.savings_accounts where name = 'over'$q$, 5);
reset role;

-- 동의 이력 200건
do $$
declare c constant uuid := '00000000-0000-4000-8000-00000000000c';
begin
  perform pg_temp.act_as(c);
  for i in 2..200 loop perform public.record_current_legal_consent('v1', 'v1'); end loop;
  perform pg_temp.fails('select public.record_current_legal_consent(''v1'', ''v1'')', 'P0001', 'user_row_limit_exceeded');
end $$;
reset role;

-- 문의: 24시간 10건, created_at은 서버 시각 --------------------------------
select pg_temp.act_as(:'b');
do $$
declare
  b constant uuid := '00000000-0000-4000-8000-00000000000b';
  one text;
begin
  one := format($q$insert into public.inquiries (user_id, user_email, title, content, created_at)
    values (%L, %L, 'title', 'long enough content', now() - interval '3 days')$q$, b, b || '@check.local');
  for i in 1..10 loop execute one; end loop;
  perform pg_temp.fails(one, 'P0001', 'inquiry_daily_limit_exceeded');
  perform pg_temp.ensure((select bool_and(created_at = now()) from public.inquiries), 'created_at is server time');
end $$;
reset role;
update public.inquiries set created_at = now() - interval '25 hours' where user_id = :'b';
select pg_temp.act_as(:'b');
select pg_temp.affects(format($q$insert into public.inquiries (user_id, user_email, title, content)
  values (%L, %L, 'title', 'long enough content')$q$, :'b', :'b' || '@check.local'), 1);
reset role;

-- 길이 상한: 상한 길이는 허용, 1자 더는 거절 ---------------------------------
do $$
declare
  l record;
  a constant uuid := '00000000-0000-4000-8000-00000000000a';
begin
  for l in select * from (values
    ('expenses','type',100), ('expenses','category',200), ('expenses','memo',5000),
    ('savings_accounts','name',200), ('fixed_expense_rules','name',200), ('fixed_expense_rules','category',200),
    ('investment_stocks','name',200), ('investment_stocks','market',100), ('investment_stocks','memo',2000),
    ('user_custom_categories','name',200)
  ) v(t, col, len) loop
    perform pg_temp.act_as(a);
    perform pg_temp.affects(format('update public.%I set %I = repeat(''가'', %s) where user_id = %L', l.t, l.col, l.len, a), 1);
    perform pg_temp.fails(format('update public.%I set %I = repeat(''가'', %s) where user_id = %L', l.t, l.col, l.len + 1, a), '23514');
    reset role;
  end loop;
end $$;

-- CSP 전체 상한과 30일 삭제 ----------------------------------------------
delete from public.csp_reports;
select pg_temp.act_as(null, 'service_role');
insert into public.csp_reports (document_uri, effective_directive, disposition)
  select 'http://x/', 'img-src', 'report' from generate_series(1, 4999);
select pg_temp.affects($q$insert into public.csp_reports (document_uri, effective_directive, disposition) values ('http://x/', 'img-src', 'report')$q$, 1);
select pg_temp.affects($q$insert into public.csp_reports (document_uri, effective_directive, disposition) values ('http://x/', 'img-src', 'report')$q$, 0);
reset role;
update public.csp_reports set created_at = now() - interval '31 days';
select pg_temp.act_as(null, 'service_role');
select pg_temp.affects($q$insert into public.csp_reports (document_uri, effective_directive, disposition) values ('http://x/', 'img-src', 'report')$q$, 1);
reset role;
select public.delete_expired_csp_reports();
select pg_temp.ensure((select count(*) from public.csp_reports) = 1, 'expired reports deleted');

-- 하루 외부 조회 한도 -----------------------------------------------------
select pg_temp.act_as(null, 'service_role');
select pg_temp.ensure(public.take_stock_quote_daily_quota(:'a', 499), 'quota 499');
select pg_temp.ensure(not public.take_stock_quote_daily_quota(:'a', 2), 'quota rejects 501 in total');
select pg_temp.ensure(public.take_stock_quote_daily_quota(:'a', 1), 'quota 500');
select pg_temp.ensure(not public.take_stock_quote_daily_quota(:'a', 1), 'quota 501');
select pg_temp.ensure(public.take_stock_quote_daily_quota(:'b', 500), 'quota is per user');
select pg_temp.fails(format('select public.take_stock_quote_daily_quota(%L, %s)', :'a', n), '22023')
  from unnest(array['0', '-1', '501', 'null']) n;
select pg_temp.fails('select public.take_stock_quote_daily_quota(null, 1)', '22023');
reset role;
update public.stock_quote_daily_usage set usage_date = usage_date - 1 where user_id = :'a';
select pg_temp.act_as(null, 'service_role');
select pg_temp.ensure(public.take_stock_quote_daily_quota(:'a', 500), 'quota resets next day');
reset role;

-- 탈퇴 cascade ------------------------------------------------------------
delete from auth.users where id in (:'a', :'b', :'c');
do $$
declare t text; n bigint;
begin
  foreach t in array array['expenses','savings_accounts','savings_payments','fixed_expense_rules',
    'fixed_expense_payments','investment_stocks','investment_account_limits','user_custom_categories',
    'inquiries','user_legal_consents','stock_quote_daily_usage']
  loop
    execute format('select count(*) from public.%I where user_id in (%L, %L, %L)', t,
      '00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000c') into n;
    perform pg_temp.ensure(n = 0, 'cascade ' || t);
  end loop;
end $$;

rollback;
select 'PASS' as security_limits;
