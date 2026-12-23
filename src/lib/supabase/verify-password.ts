import "server-only";

import { createClient } from "@supabase/supabase-js";

/**
 * 서버에서 현재 비밀번호를 다시 확인한다.
 *
 * Supabase에는 비밀번호만 검증하는 API가 없어 재로그인으로 확인한다. 확인용 클라이언트는
 * 세션을 저장하거나 갱신하지 않는 일회용이라, 요청자의 쿠키와 저장소에 영향을 주지 않는다.
 */
export const verifyPassword = async (email: string, password: string) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  try {
    const client = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const { error } = await client.auth.signInWithPassword({ email, password });

    return !error;
  } catch {
    return false;
  }
};
