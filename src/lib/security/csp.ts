// next.config.ts가 직접 불러오므로 `@/` alias나 서버 전용 모듈을 쓰지 않는다.

type CspOptions = {
  supabaseUrl: string | undefined;
  isDev: boolean;
};

// 값이 없거나 잘못되면 null. 넓은 `https:`로 대신하지 않고 Supabase 연결을 막은 채 둔다.
export function getSupabaseOrigin(value: string | undefined): string | null {
  if (!value) return null;

  try {
    const { protocol, origin } = new URL(value);
    if (protocol !== "https:" && protocol !== "http:") return null;
    // URL 해석은 host에 `*`, `;`를 허용하므로 정책 문자열을 깨뜨릴 값은 거른다.
    return /^https?:\/\/(\[[0-9a-f:]+\]|[a-z0-9._-]+)(:\d+)?$/.test(origin) ? origin : null;
  } catch {
    return null;
  }
}

// GA4 광고 기능 포함 구성: https://developers.google.com/tag-platform/security/guides/csp
// Google 국가 도메인은 하나씩 적어야 해서 google.co.kr만 둔다.
const GOOGLE_TAG_SOURCES = [
  "https://www.googletagmanager.com",
  "https://*.google-analytics.com",
  "https://*.google.com",
  "https://*.google.co.kr",
  "https://*.g.doubleclick.net",
];

export function buildContentSecurityPolicy({ supabaseUrl, isDev }: CspOptions): string {
  const supabaseOrigin = getSupabaseOrigin(supabaseUrl);
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // 페이지를 정적으로 유지하려고 nonce 대신 'unsafe-inline'을 쓴다.
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      // dotlottie의 WebAssembly 실행용. JavaScript eval은 허용하지 않는다.
      "'wasm-unsafe-eval'",
      "https://www.googletagmanager.com",
      // 개발 모드: React 디버깅용 eval, Vercel Analytics·Speed Insights 디버그 스크립트.
      ...(isDev ? ["'unsafe-eval'", "https://va.vercel-scripts.com"] : []),
    ],
    // Pretendard 글꼴
    "style-src": ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net"],
    "font-src": ["'self'", "data:", "https://cdn.jsdelivr.net"],
    "img-src": ["'self'", "data:", "blob:", ...GOOGLE_TAG_SOURCES],
    "connect-src": [
      "'self'",
      ...(supabaseOrigin ? [supabaseOrigin] : []),
      // 로딩·소개 화면의 lottie 파일
      "https://lottie.host",
      ...GOOGLE_TAG_SOURCES,
      "https://pagead2.googlesyndication.com",
      // HMR
      ...(isDev ? ["ws:", "wss:"] : []),
    ],
    "frame-src": ["https://www.googletagmanager.com"],
    "worker-src": ["'none'"],
    "manifest-src": ["'self'"],
    "media-src": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "report-uri": ["/api/csp-reports"],
    "report-to": ["csp-endpoint"],
  };

  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.join(" ")}`)
    .join("; ");
}
