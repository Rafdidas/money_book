-- 종가 조회 요청 제한의 한도를 호출자가 정하지 못하게 한다.
--
-- 기존 take_stock_quote_rate_limit(max_requests, window_seconds)는 한도 값을 인자로 받고
-- authenticated에게 실행 권한이 있어, 로그인한 사용자가 /rest/v1/rpc로 직접
-- window_seconds <= 0 을 보내면 "창이 지났다"로 판정되어 자기 카운터가 1로 초기화된다.
-- 그러면 라우트의 30회/분 제한이 사실상 적용되지 않고 FSC 서비스 키 호출이 늘어난다.
--
-- 한도(30회 / 60초)를 함수 안에 고정한 인자 없는 함수로 바꾼다. 카운터 키는 auth.uid()라서
-- 직접 호출해도 자기 카운터만 소모할 수 있다.

create or replace function public.take_stock_quote_rate_limit()
returns table(is_allowed boolean, retry_after integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_max_requests constant integer := 30;
  v_window_seconds constant integer := 60;
  current_user_id uuid := auth.uid();
  current_entry public.stock_quote_rate_limits%rowtype;
  v_now timestamptz := clock_timestamp();
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  insert into public.stock_quote_rate_limits(user_id, request_count, window_started_at)
  values (current_user_id, 0, v_now)
  on conflict (user_id) do nothing;

  select *
  into current_entry
  from public.stock_quote_rate_limits
  where user_id = current_user_id
  for update;

  if current_entry.window_started_at + make_interval(secs => v_window_seconds) <= v_now then
    update public.stock_quote_rate_limits
    set request_count = 1, window_started_at = v_now
    where user_id = current_user_id;

    return query select true, 0;
    return;
  end if;

  if current_entry.request_count >= v_max_requests then
    return query select
      false,
      greatest(
        1,
        ceil(extract(epoch from (
          current_entry.window_started_at + make_interval(secs => v_window_seconds) - v_now
        )))::integer
      );
    return;
  end if;

  update public.stock_quote_rate_limits
  set request_count = request_count + 1
  where user_id = current_user_id;

  return query select true, 0;
end;
$$;

revoke all on function public.take_stock_quote_rate_limit() from public, anon, authenticated;
grant execute on function public.take_stock_quote_rate_limit() to authenticated;

-- 앱 배포보다 이 마이그레이션이 먼저 적용돼도 이전 라우트가 깨지지 않도록 두 인자 시그니처를
-- 남기되, 받은 값은 무시하고 고정 한도 함수를 호출하는 래퍼로 바꾼다.
-- 새 라우트가 배포된 뒤 후속 마이그레이션에서 이 래퍼를 삭제한다.
create or replace function public.take_stock_quote_rate_limit(
  max_requests integer,
  window_seconds integer
)
returns table(is_allowed boolean, retry_after integer)
language sql
security definer
set search_path = public
as $$
  select * from public.take_stock_quote_rate_limit();
$$;

revoke all on function public.take_stock_quote_rate_limit(integer, integer) from public, anon;
grant execute on function public.take_stock_quote_rate_limit(integer, integer) to authenticated;
