-- 사용자별 행 수 상한. 다시 실행해도 안전하다.
--
-- insert 문장마다 한 번, 실제로 새로 들어간 행(transition table)의 사용자만 센다.
-- `on conflict do update`로 갱신된 행은 여기에 들어오지 않으므로 상한에 걸리지 않는다.
-- 조회, 수정, 삭제에는 트리거가 없어 이미 상한을 넘은 사용자도 그대로 할 수 있다.

create or replace function public.enforce_user_row_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit constant bigint := tg_argv[0]::bigint;
  v_user_id uuid;
  v_count bigint;
begin
  for v_user_id in
    select distinct user_id from new_rows order by user_id
  loop
    -- 같은 사용자의 동시 insert를 커밋까지 줄 세운다. 잠금 뒤의 count는 새 스냅샷을 쓴다.
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('row_limit:' || tg_table_name || ':' || v_user_id::text, 0)
    );

    -- 상한보다 하나 더까지만 읽는다. 모든 대상 테이블에는 user_id로 시작하는 인덱스가 있다.
    execute pg_catalog.format(
      'select count(*) from (select 1 from %I.%I where user_id = $1 limit $2) as limited',
      tg_table_schema, tg_table_name
    ) into v_count using v_user_id, v_limit + 1;

    if v_count > v_limit then
      raise exception using errcode = 'P0001', message = 'user_row_limit_exceeded';
    end if;
  end loop;

  return null;
end;
$$;

revoke all on function public.enforce_user_row_limit() from public, anon, authenticated;

do $$
declare
  target record;
begin
  for target in
    select * from (values
      ('expenses', 50000),
      ('savings_accounts', 300),
      ('fixed_expense_rules', 500),
      ('savings_payments', 30000),
      ('fixed_expense_payments', 30000),
      ('investment_stocks', 1000),
      ('investment_account_limits', 500),
      ('user_custom_categories', 500),
      ('user_legal_consents', 200)
    ) as limits(table_name, max_rows)
  loop
    execute format('drop trigger if exists enforce_user_row_limit on public.%I', target.table_name);
    execute format(
      'create trigger enforce_user_row_limit after insert on public.%I '
      'referencing new table as new_rows for each statement '
      'execute function public.enforce_user_row_limit(%L)',
      target.table_name, target.max_rows
    );
  end loop;
end $$;

-- 문의는 삭제할 수 없으므로 총량 대신 최근 24시간 건수를 제한한다.
-- 세는 기준인 created_at은 클라이언트 값을 버리고 서버 시각으로 고정한다.
create or replace function public.set_inquiry_server_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := pg_catalog.now();
  new.updated_at := new.created_at;
  return new;
end;
$$;

revoke all on function public.set_inquiry_server_timestamps() from public, anon, authenticated;

drop trigger if exists set_inquiry_server_timestamps on public.inquiries;
create trigger set_inquiry_server_timestamps
  before insert on public.inquiries
  for each row execute function public.set_inquiry_server_timestamps();

create or replace function public.enforce_inquiry_daily_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_count bigint;
begin
  for v_user_id in
    select distinct user_id from new_rows order by user_id
  loop
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('inquiry_daily_limit:' || v_user_id::text, 0)
    );

    select count(*) into v_count
    from (
      select 1
      from public.inquiries
      where user_id = v_user_id
        and created_at > pg_catalog.now() - interval '24 hours'
      limit 11
    ) as recent;

    if v_count > 10 then
      raise exception using errcode = 'P0001', message = 'inquiry_daily_limit_exceeded';
    end if;
  end loop;

  return null;
end;
$$;

revoke all on function public.enforce_inquiry_daily_limit() from public, anon, authenticated;

drop trigger if exists enforce_inquiry_daily_limit on public.inquiries;
create trigger enforce_inquiry_daily_limit
  after insert on public.inquiries
  referencing new table as new_rows
  for each statement execute function public.enforce_inquiry_daily_limit();
