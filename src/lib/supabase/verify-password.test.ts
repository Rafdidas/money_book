import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createClient, signInWithPassword } = vi.hoisted(() => ({
  createClient: vi.fn(),
  signInWithPassword: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({ createClient }));

import { verifyPassword } from "./verify-password";

describe("verifyPassword", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "publishable-key");
    createClient.mockReturnValue({ auth: { signInWithPassword } });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("accepts the correct password", async () => {
    signInWithPassword.mockResolvedValue({ data: {}, error: null });

    await expect(verifyPassword("hong@example.com", "password123")).resolves.toBe(true);
    expect(signInWithPassword).toHaveBeenCalledWith({
      email: "hong@example.com",
      password: "password123",
    });
  });

  it("rejects a wrong password", async () => {
    signInWithPassword.mockResolvedValue({ data: {}, error: { message: "Invalid login credentials" } });

    await expect(verifyPassword("hong@example.com", "wrongpass1")).resolves.toBe(false);
  });

  it("treats a thrown error as a failed check", async () => {
    signInWithPassword.mockRejectedValue(new Error("network"));

    await expect(verifyPassword("hong@example.com", "password123")).resolves.toBe(false);
  });

  it("uses a throwaway client that never stores a session", async () => {
    // 확인용 로그인이 쿠키나 저장소에 세션을 남기면 안 된다.
    signInWithPassword.mockResolvedValue({ data: {}, error: null });

    await verifyPassword("hong@example.com", "password123");

    expect(createClient).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        auth: expect.objectContaining({ persistSession: false, autoRefreshToken: false }),
      }),
    );
  });
});
