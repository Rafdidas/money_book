import type { CookieOptions } from "@supabase/ssr";

// "로그인 유지"를 선택했는지 서버(프록시, 라우트)도 알 수 있도록 쿠키로 남긴다.
// 세션 쿠키는 브라우저와 서버가 모두 다시 쓰므로, 두 쪽이 같은 선택을 봐야 한다.
export const REMEMBER_LOGIN_COOKIE = "money-book-remember-login";

export const isRememberLogin = (value: string | undefined) => value === "true";

/**
 * 로그인 유지를 선택하지 않았다면 인증 쿠키를 브라우저 세션 쿠키로 만든다.
 * 수명(maxAge, expires)을 빼면 브라우저를 닫을 때 쿠키도 사라진다.
 * 삭제는 maxAge 0으로 전달되므로 그대로 둔다. 수명을 지우면 쿠키가 삭제되지 않는다.
 */
export const withLoginLifetime = (options: CookieOptions, remember: boolean): CookieOptions => {
  if (remember || options.maxAge === 0) {
    return options;
  }

  const sessionOptions = { ...options };
  delete sessionOptions.maxAge;
  delete sessionOptions.expires;

  return sessionOptions;
};
