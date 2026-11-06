const hasAuthTokensInHash = () => {
  if (typeof window === "undefined" || !window.location.hash) {
    return false;
  }

  const params = new URLSearchParams(window.location.hash.slice(1));

  return params.has("access_token") || params.has("refresh_token");
};

/**
 * URL 해시에 담긴 인증 토큰을 세션으로 쓰지 않고 주소창에서 지운다.
 *
 * 클라이언트는 PKCE로 고정되어 있어 정상 링크는 ?code로 도착한다. 해시 토큰은
 * 이 브라우저가 시작한 흐름에 묶여 있지 않으므로, 이를 setSession에 넘기면
 * 공격자가 만든 링크로 방문자를 공격자 계정에 로그인시킬 수 있다.
 */
export const discardAuthHash = () => {
  if (!hasAuthTokensInHash()) {
    return false;
  }

  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${window.location.search}`,
  );

  return true;
};

export const getAuthCallbackUrl = () => {
  const origin =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (typeof window !== "undefined" ? window.location.origin : "");

  return new URL("/auth/callback", origin).toString();
};

export const getResetPasswordUrl = () => {
  const origin =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (typeof window !== "undefined" ? window.location.origin : "");

  return new URL("/auth/reset-password", origin).toString();
};
