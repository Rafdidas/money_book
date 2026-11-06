import type { CookieOptions } from "@supabase/ssr";

/**
 * HTTPS에서는 세션 쿠키에 Secure를 붙여 평문 HTTP 요청에 실리지 않게 한다.
 * 로컬 개발(http)에서는 붙이지 않는다. 일부 브라우저가 Secure 쿠키를 저장하지 않는다.
 */
export const withSecureFlag = (options: CookieOptions, secure: boolean): CookieOptions =>
  secure ? { ...options, secure: true } : options;

// 서버 쪽(프록시, 라우트)은 요청 프로토콜을 신뢰하기 어려우므로 프로덕션 빌드 여부로 판단한다.
export const isSecureServerEnvironment = () => process.env.NODE_ENV === "production";

export const isSecureBrowserContext = () =>
  typeof window !== "undefined" && window.location.protocol === "https:";
