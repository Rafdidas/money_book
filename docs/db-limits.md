# DB 권한과 사용량 상한

대상 마이그레이션: `supabase/migrations/20261223000000` ~ `20261223000004`.

| 파일 | 내용 |
|---|---|
| `..000000_restrict_table_and_function_privileges` | anon 테이블 권한 회수, authenticated 권한 축소, security definer 함수의 anon 실행 회수, 두 인자 종가 제한 래퍼 삭제 |
| `..000001_add_user_row_limits` | 사용자별 행 수 상한, 문의 24시간 10건 |
| `..000002_add_text_length_limits` | 입력 열 길이 check (NOT VALID) |
| `..000003_cap_csp_reports` | CSP 보고 최근 24시간 5,000건 |
| `..000004_add_stock_quote_daily_quota` | 사용자별 하루(한국 시간) 외부 조회 종목 500개 |

## 상한 값

| 테이블 | 사용자당 행 |
|---|---|
| expenses | 50,000 |
| savings_payments, fixed_expense_payments | 30,000 |
| investment_stocks | 1,000 |
| fixed_expense_rules, investment_account_limits, user_custom_categories | 500 |
| savings_accounts | 300 |
| user_legal_consents | 200 |

`investment_account_limits`는 연도 check와 unique 때문에 실제로는 402행을 넘지 않습니다.

## 적용 전 사전 점검 (읽기 전용)

운영 SQL Editor에서 그대로 실행합니다. 결과 표가 여러 개이므로 한 문씩 실행해 저장해 둡니다.

<!-- preflight:start -->
```sql
begin transaction read only;

-- 1. 테이블별 사용자당 최대 행 수와 상한을 넘은 사용자 수.
--    넘은 사용자는 조회, 수정, 삭제는 되지만 새 행을 넣지 못한다.
with per_user as (
  select 'expenses' as t, 50000 as max_rows, count(*) as n from public.expenses group by user_id
  union all select 'savings_accounts', 300, count(*) from public.savings_accounts group by user_id
  union all select 'fixed_expense_rules', 500, count(*) from public.fixed_expense_rules group by user_id
  union all select 'savings_payments', 30000, count(*) from public.savings_payments group by user_id
  union all select 'fixed_expense_payments', 30000, count(*) from public.fixed_expense_payments group by user_id
  union all select 'investment_stocks', 1000, count(*) from public.investment_stocks group by user_id
  union all select 'investment_account_limits', 500, count(*) from public.investment_account_limits group by user_id
  union all select 'user_custom_categories', 500, count(*) from public.user_custom_categories group by user_id
  union all select 'user_legal_consents', 200, count(*) from public.user_legal_consents group by user_id
)
select t, max_rows, max(n) as largest, count(*) filter (where n >= max_rows) as users_at_or_over
from per_user group by t, max_rows order by t;

-- 2. 열별 최대 길이와 상한을 넘는 행 수. 0이 아니면 그 행은 수정할 때 막힌다.
with lengths as (
  select 'expenses.type' as col, 100 as max_length, char_length(type::text) as n from public.expenses
  union all select 'expenses.category', 200, char_length(category::text) from public.expenses
  union all select 'expenses.memo', 5000, char_length(memo::text) from public.expenses
  union all select 'savings_accounts.name', 200, char_length(name) from public.savings_accounts
  union all select 'fixed_expense_rules.name', 200, char_length(name) from public.fixed_expense_rules
  union all select 'fixed_expense_rules.category', 200, char_length(category) from public.fixed_expense_rules
  union all select 'investment_stocks.name', 200, char_length(name) from public.investment_stocks
  union all select 'investment_stocks.market', 100, char_length(market) from public.investment_stocks
  union all select 'investment_stocks.memo', 2000, char_length(memo) from public.investment_stocks
  union all select 'user_custom_categories.name', 200, char_length(name) from public.user_custom_categories
)
select col, max_length, max(n) as longest, count(*) filter (where n > max_length) as rows_over
from lengths group by col, max_length order by col;

-- 3. 참고: 최근 24시간의 문의(사용자당 최대)와 CSP 보고 수.
select
  (select coalesce(max(n), 0) from (
    select count(*) as n from public.inquiries where created_at > now() - interval '24 hours' group by user_id
  ) as q) as max_inquiries_per_user_24h,
  (select count(*) from public.csp_reports where created_at > now() - interval '24 hours') as csp_reports_24h;

-- 4. expenses 열 타입(문자열이 아닌 열에는 길이 check를 만들지 않는다)과 인덱스.
select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'expenses' order by ordinal_position;
select indexname, indexdef from pg_indexes where schemaname = 'public' and tablename = 'expenses';

-- 5. 현재 권한. 되돌릴 때 기준이 되므로 저장해 둔다.
select table_name, grantee, string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
group by table_name, grantee order by table_name, grantee;

-- 6. security definer 함수. 마이그레이션에 없는 함수가 있으면 따로 확인한다.
select p.oid::regprocedure as function,
  has_function_privilege('anon', p.oid, 'execute') as anon,
  has_function_privilege('authenticated', p.oid, 'execute') as authenticated
from pg_proc p
where p.pronamespace = 'public'::regnamespace and p.prosecdef
order by 1;

rollback;
```
<!-- preflight:end -->

## 적용 순서

1. 위 사전 점검을 실행하고 결과를 저장합니다. `users_at_or_over`나 `rows_over`가 0이 아니면 상한을 조정할지 먼저 정합니다.
2. 운영과 미리보기 환경에 `SUPABASE_SERVICE_ROLE_KEY`가 있는지 확인합니다. 없으면 하루 조회 한도는 적용되지 않습니다.
3. 마이그레이션 5개를 파일 이름 순서로 적용합니다. `main` 병합 때 GitHub 연동이 자동 적용할 수 있으므로 1번은 병합 전에 끝냅니다. 자동 적용되지 않았으면 직접 적용합니다.
4. 앱을 배포합니다. 새 앱 + 옛 DB, 옛 앱 + 새 DB 모두 기존 기능이 동작하므로 3과 4의 순서는 바뀌어도 됩니다.
5. 사전 점검의 5, 6번을 다시 실행해 anon 권한이 없는지 확인하고, 로그인해 내역 저장과 종가 조회를 확인합니다.

## 되돌리기

데이터는 바뀌지 않으므로 필요한 부분만 SQL Editor에서 실행합니다. 새 앱은 아래를 실행한 DB에서도 동작합니다.
마이그레이션 기록은 남으므로, 영구히 되돌릴 때는 같은 SQL을 새 마이그레이션으로 추가합니다.

<!-- rollback:start -->
```sql
-- 행 수 상한과 문의 제한
drop trigger if exists enforce_user_row_limit on public.expenses;
drop trigger if exists enforce_user_row_limit on public.savings_accounts;
drop trigger if exists enforce_user_row_limit on public.fixed_expense_rules;
drop trigger if exists enforce_user_row_limit on public.savings_payments;
drop trigger if exists enforce_user_row_limit on public.fixed_expense_payments;
drop trigger if exists enforce_user_row_limit on public.investment_stocks;
drop trigger if exists enforce_user_row_limit on public.investment_account_limits;
drop trigger if exists enforce_user_row_limit on public.user_custom_categories;
drop trigger if exists enforce_user_row_limit on public.user_legal_consents;
drop trigger if exists enforce_inquiry_daily_limit on public.inquiries;
drop trigger if exists set_inquiry_server_timestamps on public.inquiries;
drop function if exists public.enforce_user_row_limit();
drop function if exists public.enforce_inquiry_daily_limit();
drop function if exists public.set_inquiry_server_timestamps();

-- 길이 check
alter table public.expenses
  drop constraint if exists expenses_type_length_check,
  drop constraint if exists expenses_category_length_check,
  drop constraint if exists expenses_memo_length_check;
alter table public.savings_accounts drop constraint if exists savings_accounts_name_length_check;
alter table public.fixed_expense_rules
  drop constraint if exists fixed_expense_rules_name_length_check,
  drop constraint if exists fixed_expense_rules_category_length_check;
alter table public.investment_stocks
  drop constraint if exists investment_stocks_name_length_check,
  drop constraint if exists investment_stocks_market_length_check,
  drop constraint if exists investment_stocks_memo_length_check;
alter table public.user_custom_categories drop constraint if exists user_custom_categories_name_length_check;

-- CSP 상한
drop trigger if exists cap_csp_reports on public.csp_reports;
drop function if exists public.cap_csp_reports();

-- 하루 조회 한도 (함수가 없으면 앱은 조회를 허용한다)
drop function if exists public.take_stock_quote_daily_quota(uuid, integer);
drop table if exists public.stock_quote_daily_usage;
notify pgrst, 'reload schema';
```
<!-- rollback:end -->

권한은 앱 동작에 필요한 것이 모두 남아 있어 보통 되돌릴 필요가 없습니다. 특정 테이블에서 문제가 생기면
사전 점검 5번에 저장한 값 중 필요한 권한만 `grant`합니다. 삭제한 두 인자 래퍼는 현재 앱이 쓰지 않습니다.

## 검사 실행 (로컬 DB 전용)

`supabase/checks/security_limits.sql`은 마이그레이션을 모두 적용한 로컬 DB에서 실행합니다.
임시 데이터를 넣고 전부 rollback합니다. 운영 DB에는 실행하지 않습니다.

```sh
# <db>는 로컬 Supabase의 DB 컨테이너 이름 (docker ps로 확인)
docker exec -i <db> psql -X -q -At -U postgres -d postgres -f - < supabase/checks/security_limits.sql
```

성공하면 마지막 줄에 `PASS`, 실패하면 `FAIL:`로 시작하는 오류가 나옵니다. 동시 요청은 한 세션에서
확인할 수 없어 이 파일에 포함하지 않았습니다.

`expenses` 기본 테이블은 마이그레이션 밖에서 만들어졌으므로, 빈 로컬 DB에는 먼저 그 테이블
(`src/lib/api/expense.ts`의 열)을 만든 뒤 마이그레이션을 적용해야 합니다.
