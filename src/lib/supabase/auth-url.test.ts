import { beforeEach, describe, expect, it, vi } from "vitest";

const { setSession } = vi.hoisted(() => ({ setSession: vi.fn() }));

vi.mock("@/lib/supabase/client", () => ({ supabase: { auth: { setSession } } }));

import * as authUrl from "./auth-url";

describe("discardAuthHash", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, "", "/auth/callback");
  });

  it("never turns URL hash tokens into a session", () => {
    // 클라이언트는 PKCE로 고정되어 있으므로 정상 링크는 ?code로 도착한다.
    // 공격자의 토큰이 담긴 링크가 방문자의 세션을 바꾸면 안 된다.
    window.history.replaceState(null, "", "/auth/callback#access_token=a&refresh_token=b");

    expect(authUrl.discardAuthHash()).toBe(true);
    expect(setSession).not.toHaveBeenCalled();
  });

  it("removes the tokens from the address bar and keeps the query string", () => {
    window.history.replaceState(null, "", "/auth/callback?x=1#access_token=a&refresh_token=b");

    authUrl.discardAuthHash();

    expect(window.location.hash).toBe("");
    expect(window.location.search).toBe("?x=1");
  });

  it("leaves unrelated hashes alone", () => {
    window.history.replaceState(null, "", "/auth/callback#section");

    expect(authUrl.discardAuthHash()).toBe(false);
    expect(window.location.hash).toBe("#section");
  });

  it("no longer exposes a helper that consumes hash tokens", () => {
    expect("consumeAuthHashSession" in authUrl).toBe(false);
  });
});
