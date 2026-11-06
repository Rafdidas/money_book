import { parseCookieHeader, serializeCookieHeader, type CookieOptions } from "@supabase/ssr";

import { isSecureBrowserContext, withSecureFlag } from "./cookie-security";
import { REMEMBER_LOGIN_COOKIE, isRememberLogin, withLoginLifetime } from "./login-lifetime";

type CookieToSet = { name: string; value: string; options: CookieOptions };

const getAll = () => {
  if (typeof document === "undefined") {
    return [];
  }

  return parseCookieHeader(document.cookie).map(({ name, value }) => ({
    name,
    value: value ?? "",
  }));
};

// @supabase/ssr의 기본 브라우저 쿠키 저장소와 같은 일을 하되, 로그인 유지를 선택하지 않은
// 경우에는 인증 쿠키를 브라우저 세션 쿠키로 쓴다.
const setAll = (cookiesToSet: CookieToSet[]) => {
  if (typeof document === "undefined") {
    return;
  }

  const remember = isRememberLogin(
    getAll().find((cookie) => cookie.name === REMEMBER_LOGIN_COOKIE)?.value,
  );

  cookiesToSet.forEach(({ name, value, options }) => {
    document.cookie = serializeCookieHeader(
      name,
      value,
      withSecureFlag(withLoginLifetime(options, remember), isSecureBrowserContext()),
    );
  });
};

export const browserCookies = { getAll, setAll };
