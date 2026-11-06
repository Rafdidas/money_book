// @vitest-environment node

import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { createServerClient } from "@supabase/ssr";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUser } = vi.hoisted(() => ({
  getUser: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: { getUser },
  })),
}));

import { config, proxy } from "@/proxy";

describe("proxy matcher", () => {
  it("/app 하위 경로만 보호한다", () => {
    expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: "/app" })).toBe(true);
    expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: "/app/analysis" })).toBe(true);
    expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: "/auth/login" })).toBe(false);
    expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: "/api/stocks/search" })).toBe(false);
  });
});

describe("proxy access", () => {
  beforeEach(() => {
    getUser.mockReset();
  });

  it("비로그인 사용자를 next 경로와 함께 로그인으로 보낸다", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const response = await proxy(new NextRequest("https://monibuk.com/app/analysis"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://monibuk.com/auth/login?next=%2Fapp%2Fanalysis",
    );
  });

  it("로그인 사용자의 앱 접근을 통과시킨다", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
    const response = await proxy(new NextRequest("https://monibuk.com/app"));

    expect(response.status).toBe(200);
  });

  it("데모 쿠키가 있는 비로그인 사용자의 앱 접근을 통과시킨다", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const request = new NextRequest("https://monibuk.com/app", {
      headers: { cookie: "money-book-demo-mode=true" },
    });
    const response = await proxy(request);

    expect(response.status).toBe(200);
  });
});

describe("proxy session cookie lifetime", () => {
  const refreshedCookie = {
    name: "sb-abc-auth-token",
    value: "base64-value",
    options: { path: "/", sameSite: "lax" as const, maxAge: 400 * 24 * 60 * 60 },
  };

  const proxyRefreshing = async (cookieHeader?: string) => {
    // 토큰 갱신 중 SDK가 setAll로 세션 쿠키를 다시 쓰는 상황을 흉내 낸다.
    vi.mocked(createServerClient).mockImplementationOnce(((_url: string, _key: string, options: {
      cookies: { setAll: (cookies: unknown[], headers: Record<string, string>) => void };
    }) => ({
      auth: {
        getUser: async () => {
          options.cookies.setAll([refreshedCookie], {});
          return { data: { user: { id: "user-1" } } };
        },
      },
    })) as never);

    return proxy(
      new NextRequest("https://monibuk.com/app", {
        headers: cookieHeader ? { cookie: cookieHeader } : {},
      }),
    );
  };

  it("does not turn a browser-session login into a 400-day cookie when refreshing", async () => {
    const response = await proxyRefreshing();

    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("sb-abc-auth-token=base64-value");
    expect(setCookie).not.toMatch(/max-age|expires/i);
  });

  it("marks the refreshed session cookie Secure in production only", async () => {
    const development = await proxyRefreshing();
    expect(development.headers.get("set-cookie") ?? "").not.toMatch(/secure/i);

    vi.stubEnv("NODE_ENV", "production");
    const production = await proxyRefreshing();
    vi.unstubAllEnvs();

    expect(production.headers.get("set-cookie") ?? "").toMatch(/;\s*Secure/i);
  });

  it("keeps the long lifetime for a login the user chose to remember", async () => {
    const response = await proxyRefreshing("money-book-remember-login=true");

    expect(response.headers.get("set-cookie") ?? "").toMatch(/Max-Age=34560000/);
  });
});
