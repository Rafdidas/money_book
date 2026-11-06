import { describe, expect, it } from "vitest";

import { REMEMBER_LOGIN_COOKIE, isRememberLogin, withLoginLifetime } from "./login-lifetime";

const persistent = { path: "/", sameSite: "lax" as const, maxAge: 400 * 24 * 60 * 60 };

describe("withLoginLifetime", () => {
  it("keeps the long lifetime when the user chose to stay signed in", () => {
    expect(withLoginLifetime(persistent, true)).toEqual(persistent);
  });

  it("turns the session cookie into a browser-session cookie otherwise", () => {
    const options = withLoginLifetime(
      { ...persistent, expires: new Date("2030-01-01") },
      false,
    );

    expect(options).toEqual({ path: "/", sameSite: "lax" });
    expect(options).not.toHaveProperty("maxAge");
    expect(options).not.toHaveProperty("expires");
  });

  it("never turns a deletion into a session cookie", () => {
    // 삭제는 maxAge 0으로 전달된다. 수명을 지우면 쿠키가 삭제되지 않고 남는다.
    expect(withLoginLifetime({ ...persistent, maxAge: 0 }, false)).toEqual({
      ...persistent,
      maxAge: 0,
    });
  });

  it("does not mutate the options it receives", () => {
    const input = { ...persistent };

    withLoginLifetime(input, false);

    expect(input).toEqual(persistent);
  });
});

describe("isRememberLogin", () => {
  it("accepts only the exact value the app writes", () => {
    expect(REMEMBER_LOGIN_COOKIE).toBe("money-book-remember-login");
    expect(isRememberLogin("true")).toBe(true);
    expect(isRememberLogin("1")).toBe(false);
    expect(isRememberLogin(undefined)).toBe(false);
  });
});
