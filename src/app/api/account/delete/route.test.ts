import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getUser,
  deleteUser,
  createServiceClient,
  verifyPassword,
  expensesEq,
  expensesDelete,
  expensesFrom,
} = vi.hoisted(() => ({
  getUser: vi.fn(),
  deleteUser: vi.fn(),
  createServiceClient: vi.fn(),
  verifyPassword: vi.fn(),
  expensesEq: vi.fn(),
  expensesDelete: vi.fn(),
  expensesFrom: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => Promise.resolve({ auth: { getUser } }),
}));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient }));
vi.mock("@/lib/supabase/verify-password", () => ({ verifyPassword }));

import { POST } from "./route";

const sameOrigin = {
  host: "localhost",
  origin: "http://localhost",
  "content-type": "application/json",
};

const requestWith = (body: unknown, headers: Record<string, string> = sameOrigin) =>
  new Request("http://localhost/api/account/delete", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const signedIn = () =>
  getUser.mockResolvedValue({
    data: { user: { id: "user-1", email: "hong@example.com" } },
    error: null,
  });

describe("POST /api/account/delete", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    deleteUser.mockResolvedValue({ error: null });
    verifyPassword.mockResolvedValue(true);
    expensesEq.mockResolvedValue({ error: null });
    expensesDelete.mockReturnValue({ eq: expensesEq });
    expensesFrom.mockReturnValue({ delete: expensesDelete });
    createServiceClient.mockReturnValue({
      auth: { admin: { deleteUser } },
      from: expensesFrom,
    });
  });

  it("rejects an unauthenticated request", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });

    const response = await POST(requestWith({ password: "password123" }));

    expect(response.status).toBe(401);
    expect(verifyPassword).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("rejects when the session lookup errors", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: "expired" } });

    const response = await POST(requestWith({ password: "password123" }));

    expect(response.status).toBe(401);
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("requires the password in the request body", async () => {
    // 세션 쿠키만으로 계정을 지울 수 없어야 한다. 비밀번호 확인은 서버에서 한다.
    signedIn();

    for (const body of [{}, { password: "" }, { password: 1234 }, "not json"]) {
      const response = await POST(requestWith(body));

      expect(response.status).toBe(400);
    }

    expect(verifyPassword).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("does not delete when the password is wrong", async () => {
    signedIn();
    verifyPassword.mockResolvedValue(false);

    const response = await POST(requestWith({ password: "wrongpass1" }));

    expect(response.status).toBe(403);
    expect(deleteUser).not.toHaveBeenCalled();
    expect(expensesFrom).not.toHaveBeenCalled();
  });

  it("verifies the password against the email the server read from the session", async () => {
    // 본문으로 받은 이메일이나 id를 믿으면 남의 계정을 지우거나 검증을 우회할 수 있다.
    signedIn();

    await POST(requestWith({ password: "password123", email: "other@example.com", id: "user-2" }));

    expect(verifyPassword).toHaveBeenCalledWith("hong@example.com", "password123");
    expect(deleteUser).toHaveBeenCalledWith("user-1");
  });

  it("refuses an account that has no email to verify against", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-1", email: null } }, error: null });

    const response = await POST(requestWith({ password: "password123" }));

    expect(response.status).toBe(403);
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("deletes the user after a correct password", async () => {
    signedIn();

    const response = await POST(requestWith({ password: "password123" }));

    expect(deleteUser).toHaveBeenCalledWith("user-1");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });

  it("returns 500 when deletion fails", async () => {
    signedIn();
    deleteUser.mockResolvedValue({ error: { message: "boom" } });

    const response = await POST(requestWith({ password: "password123" }));

    expect(response.status).toBe(500);
    expect(expensesFrom).not.toHaveBeenCalled();
  });

  it("cleans up the deleted user's expenses via the service client", async () => {
    // 마이그레이션의 ON DELETE CASCADE가 아직 적용되지 않았을 수 있으므로
    // 라우트가 서비스 롤로 직접 expenses를 정리하는지 확인한다.
    signedIn();

    const response = await POST(requestWith({ password: "password123" }));

    expect(expensesFrom).toHaveBeenCalledWith("expenses");
    expect(expensesDelete).toHaveBeenCalled();
    expect(expensesEq).toHaveBeenCalledWith("user_id", "user-1");
    expect(response.status).toBe(200);
  });

  it("still reports success with a warning when expenses cleanup fails", async () => {
    signedIn();
    expensesEq.mockResolvedValue({ error: { message: "boom" } });

    const response = await POST(requestWith({ password: "password123" }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      warning: "일부 데이터를 정리하지 못했습니다.",
    });
  });

  it.each([
    ["다른 출처", { ...sameOrigin, origin: "https://evil.example" }],
    ["Origin 없음", { host: "localhost", "content-type": "application/json" }],
    ["null Origin", { ...sameOrigin, origin: "null" }],
    ["cross-site", { ...sameOrigin, "sec-fetch-site": "cross-site" }],
  ])("%s 요청은 세션을 조회하기 전에 403", async (_name, headers) => {
    const response = await POST(requestWith({ password: "password123" }, headers as Record<string, string>));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ code: "CROSS_ORIGIN" });
    expect(getUser).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it.each([
    ["잘못된 Content-Type", '{"password":"password123"}', { ...sameOrigin, "content-type": "text/plain" }, 415],
    ["큰 본문", JSON.stringify({ password: "x".repeat(20_000) }), sameOrigin, 413],
    ["잘못된 JSON", "{", sameOrigin, 400],
  ])("%s은 비밀번호를 확인하지 않고 거절한다", async (_name, body, headers, status) => {
    signedIn();

    const response = await POST(requestWith(body, headers));

    expect(response.status).toBe(status);
    expect(verifyPassword).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("틀린 비밀번호는 출처 거절과 다른 code를 쓴다", async () => {
    signedIn();
    verifyPassword.mockResolvedValue(false);

    const response = await POST(requestWith({ password: "wrongpass1" }));

    await expect(response.json()).resolves.toMatchObject({ code: "INVALID_PASSWORD" });
  });
});
