// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const { cookieStore, createServerClient } = vi.hoisted(() => ({
  cookieStore: { get: vi.fn(), getAll: vi.fn(), set: vi.fn() },
  createServerClient: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: () => Promise.resolve(cookieStore) }));
vi.mock("@supabase/ssr", () => ({ createServerClient }));

import { createClient } from "./server";

type SetAll = (cookies: { name: string; value: string; options: object }[]) => void;

const refreshed = {
  name: "sb-abc-auth-token",
  value: "base64-value",
  options: { path: "/", sameSite: "lax", maxAge: 400 * 24 * 60 * 60 },
};

const writeSessionCookie = async () => {
  await createClient();
  const { setAll } = createServerClient.mock.calls[0][2].cookies as { setAll: SetAll };

  setAll([refreshed]);
};

describe("server client cookies", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("writes a browser-session cookie when the user did not choose to stay signed in", async () => {
    cookieStore.get.mockReturnValue(undefined);

    await writeSessionCookie();

    const options = cookieStore.set.mock.calls[0][2];
    expect(cookieStore.set.mock.calls[0][0]).toBe("sb-abc-auth-token");
    expect(options).not.toHaveProperty("maxAge");
  });

  it("keeps the long lifetime for a login the user chose to remember", async () => {
    cookieStore.get.mockReturnValue({ name: "money-book-remember-login", value: "true" });

    await writeSessionCookie();

    expect(cookieStore.set.mock.calls[0][2]).toHaveProperty("maxAge", 400 * 24 * 60 * 60);
  });

  it("marks the session cookie Secure in production only", async () => {
    cookieStore.get.mockReturnValue(undefined);

    await writeSessionCookie();
    expect(cookieStore.set.mock.calls[0][2]).not.toHaveProperty("secure");

    vi.stubEnv("NODE_ENV", "production");
    await writeSessionCookie();
    vi.unstubAllEnvs();

    expect(cookieStore.set.mock.calls[1][2]).toHaveProperty("secure", true);
  });
});
