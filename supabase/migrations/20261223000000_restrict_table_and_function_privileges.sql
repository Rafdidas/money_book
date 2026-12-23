-- RLS에 더해 테이블과 함수 권한도 앱이 실제로 쓰는 만큼만 남긴다. 다시 실행해도 안전하다.
--
-- authenticated는 `revoke all` 뒤에 필요한 것만 다시 부여한다(truncate, references, trigger,
-- maintain이 빠진다). 중간에 권한이 비는 순간이 없도록 한 블록(한 트랜잭션)에서 처리한다.

do $$
declare
  target text;
begin
  -- anon은 개인 데이터 테이블을 쓰지 않는다.
  foreach target in array array[
    'expenses', 'savings_accounts', 'savings_payments', 'fixed_expense_rules',
    'fixed_expense_payments', 'investment_stocks', 'investment_account_limits',
    'stock_quote_rate_limits', 'profiles', 'inquiries', 'csp_reports',
    'user_custom_categories', 'user_legal_consents'
  ] loop
    execute format('revoke all on table public.%I from anon', target);
  end loop;

  foreach target in array array[
    'expenses', 'savings_accounts', 'savings_payments', 'fixed_expense_rules',
    'fixed_expense_payments', 'investment_stocks', 'user_custom_categories'
  ] loop
    execute format('revoke all on table public.%I from authenticated', target);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', target);
  end loop;

  -- 삭제 정책이 없고 앱도 삭제하지 않는다.
  revoke all on table public.investment_account_limits from authenticated;
  grant select, insert, update on table public.investment_account_limits to authenticated;

  revoke all on table public.inquiries from authenticated;
  grant select, insert, update on table public.inquiries to authenticated;

  -- 쓰기는 security definer 함수와 트리거로만 한다.
  revoke all on table public.profiles from authenticated;
  grant select on table public.profiles to authenticated;
  revoke all on table public.user_legal_consents from authenticated;
  grant select on table public.user_legal_consents to authenticated;

  revoke all on table public.stock_quote_rate_limits from authenticated;
  revoke all on table public.csp_reports from authenticated;
end $$;

-- Supabase의 기본 권한이 anon에도 실행 권한을 주므로 `from public`만으로는 부족하다.
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

revoke all on function public.mark_inquiry_answer_as_read(uuid) from public, anon;
grant execute on function public.mark_inquiry_answer_as_read(uuid) to authenticated;

revoke all on function public.record_current_legal_consent(text, text) from public, anon;
grant execute on function public.record_current_legal_consent(text, text) to authenticated;

revoke all on function public.take_stock_quote_rate_limit() from public, anon;
grant execute on function public.take_stock_quote_rate_limit() to authenticated;

-- 트리거 함수의 실행 권한은 트리거를 만들 때만 검사한다. 회수해도 트리거는 동작한다.
revoke all on function public.handle_new_user_profile() from public, anon, authenticated;

-- pg_cron 작업은 함수 소유자(postgres)로 실행되어 영향이 없다.
revoke all on function public.delete_expired_csp_reports() from public, anon, authenticated;
grant execute on function public.delete_expired_csp_reports() to service_role;

-- 인자 없는 함수를 쓰는 앱이 배포되어 있으므로 옛 두 인자 래퍼를 삭제한다.
drop function if exists public.take_stock_quote_rate_limit(integer, integer);
