import { serializeCookieHeader } from "@supabase/ssr";

import { isSecureBrowserContext, withSecureFlag } from "./cookie-security";
import { REMEMBER_LOGIN_COOKIE } from "./login-lifetime";

const REMEMBER_LOGIN_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

/**
 * 로그인 화면의 "로그인 유지" 선택을 기록한다. 로그인보다 먼저 호출해야 한다.
 * 이 선택에 따라 인증 쿠키가 브라우저 세션 쿠키가 될지 오래 남을지 정해진다
 * (src/lib/supabase/login-lifetime.ts).
 */
export const setRememberLogin = (remember: boolean) => {
  if (typeof document === "undefined") {
    return;
  }

  document.cookie = serializeCookieHeader(
    REMEMBER_LOGIN_COOKIE,
    remember ? "true" : "",
    withSecureFlag(
      {
        path: "/",
        sameSite: "lax",
        maxAge: remember ? REMEMBER_LOGIN_MAX_AGE_SECONDS : 0,
      },
      isSecureBrowserContext(),
    ),
  );
};
