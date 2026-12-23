import type { NextConfig } from "next";
import { buildContentSecurityPolicy } from "./src/lib/security/csp";

const nextConfig: NextConfig = {
  // `next dev`가 AGENTS.md의 안내 문단을 지우거나 블록을 덧붙이지 않게 한다.
  agentRules: false,
  experimental: { agentUpgrade: false },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // 브라우저가 이 사이트를 HTTPS로만 쓰게 한다. 첫 평문 HTTP 요청에 세션 쿠키가
          // 실리는 일을 막는다. includeSubDomains와 preload는 하위 도메인 영향을 확인한 뒤 정한다.
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Content-Security-Policy",
            value: buildContentSecurityPolicy({
              supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
              isDev: process.env.NODE_ENV === "development",
            }),
          },
          { key: "Reporting-Endpoints", value: "csp-endpoint=\"/api/csp-reports\"" },
        ],
      },
    ];
  },
};

export default nextConfig;
