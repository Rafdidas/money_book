-- 외부 종가 API를 실제로 호출해야 하는 종목 수를 사용자별로 하루 500개까지 센다.
-- 하루는 한국 시간 기준 날짜다. 다시 실행해도 안전하다.
--
-- 서버 라우트(service_role)만 실행한다. 사용자 id는 라우트가 세션에서 확인한 값이다.
-- 남은 수보다 많이 요청하면 일부만 주지 않고 전부 거절한다(한 번의 upsert로 원자적).

create table if not exists public.stock_quote_daily_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  usage_date date not null,
  symbol_count integer not null check (symbol_count between 0 and 500)
);

alter table public.stock_quote_daily_usage enable row level security;
revoke all on table public.stock_quote_daily_usage from public, anon, authenticated;

create or replace function public.take_stock_quote_daily_quota(
  p_user_id uuid,
  p_symbol_count integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today constant date := (pg_catalog.clock_timestamp() at time zone 'Asia/Seoul')::date;
begin
  if p_user_id is null or p_symbol_count is null or p_symbol_count not between 1 and 500 then
    raise exception using errcode = '22023', message = 'invalid_quota_request';
  end if;

  insert into public.stock_quote_daily_usage as usage (user_id, usage_date, symbol_count)
  values (p_user_id, v_today, p_symbol_count)
  on conflict (user_id) do update
  set usage_date = v_today,
      symbol_count = case
        when usage.usage_date = v_today then usage.symbol_count + excluded.symbol_count
        else excluded.symbol_count
      end
  where usage.usage_date <> v_today
     or usage.symbol_count + excluded.symbol_count <= 500;

  return found;
end;
$$;

revoke all on function public.take_stock_quote_daily_quota(uuid, integer) from public, anon, authenticated;
grant execute on function public.take_stock_quote_daily_quota(uuid, integer) to service_role;
