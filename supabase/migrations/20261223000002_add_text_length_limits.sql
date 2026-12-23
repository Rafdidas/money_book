-- 길이 검사가 없던 사용자 입력 열의 상한. 다시 실행해도 안전하다.
--
-- NOT VALID라서 기존 행은 검사하지 않고, 앞으로의 insert와 update만 검사한다.
-- 상한을 넘는 기존 행은 어떤 열을 고치든 막히므로 적용 전에 docs/db-limits.md의
-- 사전 점검 SQL을 실행한다.
--
-- 카테고리가 200자인 이유: 화면은 고정지출 이름을 카테고리로 그대로 저장한다.
-- expenses.memo에는 적금, 고정지출 메타데이터가 URL 인코딩되어 들어간다.

do $$
declare
  target record;
  constraint_name text;
begin
  for target in
    select * from (values
      ('expenses', 'type', 100),
      ('expenses', 'category', 200),
      ('expenses', 'memo', 5000),
      ('savings_accounts', 'name', 200),
      ('fixed_expense_rules', 'name', 200),
      ('fixed_expense_rules', 'category', 200),
      ('investment_stocks', 'name', 200),
      ('investment_stocks', 'market', 100),
      ('investment_stocks', 'memo', 2000),
      ('user_custom_categories', 'name', 200)
    ) as limits(table_name, column_name, max_length)
  loop
    constraint_name := target.table_name || '_' || target.column_name || '_length_check';

    -- expenses는 대시보드에서 만든 테이블이라 열 타입이 문자열일 때만 건다.
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public'
        and table_name = target.table_name
        and column_name = target.column_name
        and data_type in ('text', 'character varying', 'character')
    ) and not exists (
      select 1 from pg_constraint
      where conname = constraint_name
        and conrelid = format('public.%I', target.table_name)::regclass
    ) then
      execute format(
        'alter table public.%I add constraint %I check (char_length(%I) <= %s) not valid',
        target.table_name, constraint_name, target.column_name, target.max_length
      );
    end if;
  end loop;
end $$;
