-- CSP 보고의 전체 저장 상한. 최근 24시간에 5,000건이 있으면 오류 없이 저장을 건너뛴다.
-- 다시 실행해도 안전하다. 30일 지난 보고를 지우는 작업은 그대로다.

create index if not exists idx_csp_reports_created_at
on public.csp_reports(created_at);

create or replace function public.cap_csp_reports()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count bigint;
begin
  -- 동시에 들어온 보고가 상한을 함께 통과하지 못하게 한다.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('csp_reports_daily_cap', 0));

  select count(*) into v_count
  from (
    select 1
    from public.csp_reports
    where created_at > pg_catalog.now() - interval '24 hours'
    limit 5000
  ) as recent;

  if v_count >= 5000 then
    return null;
  end if;

  return new;
end;
$$;

revoke all on function public.cap_csp_reports() from public, anon, authenticated;

drop trigger if exists cap_csp_reports on public.csp_reports;
create trigger cap_csp_reports
  before insert on public.csp_reports
  for each row execute function public.cap_csp_reports();
