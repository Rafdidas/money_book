import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { browserCookies } from "./browser-cookies";

let jar = "";
let writes: string[] = [];

const authCookie = (maxAge: number) => ({
  name: "sb-abc-auth-token",
  value: "base64-value",
  options: { path: "/", sameSite: "lax" as const, maxAge },
});

describe("browserCookies", () => {
  beforeEach(() => {
    jar = "";
    writes = [];
    Object.defineProperty(document, "cookie", {
      configurable: true,
      get: () => jar,
      set: (value: string) => {
        writes.push(value);
      },
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(document, "cookie");
  });

  it("reads every cookie the browser sends", () => {
    jar = "theme=dark; sb-abc-auth-token=base64-value";

    expect(browserCookies.getAll()).toEqual([
      { name: "theme", value: "dark" },
      { name: "sb-abc-auth-token", value: "base64-value" },
    ]);
  });

  it("writes a browser-session cookie when the user did not choose to stay signed in", () => {
    // 로그인 유지를 끈 채 브라우저를 닫으면 로그인도 끝나야 한다.
    browserCookies.setAll([authCookie(400 * 24 * 60 * 60)]);

    expect(writes).toHaveLength(1);
    expect(writes[0]).toContain("sb-abc-auth-token=base64-value");
    expect(writes[0]).not.toMatch(/max-age|expires/i);
    // 로컬 개발(http)에서는 Secure를 붙이지 않는다. 붙이면 브라우저가 쿠키를 버린다.
    expect(writes[0]).not.toMatch(/secure/i);
  });

  it("keeps the long lifetime when the user chose to stay signed in", () => {
    jar = "money-book-remember-login=true";

    browserCookies.setAll([authCookie(400 * 24 * 60 * 60)]);

    expect(writes[0]).toMatch(/Max-Age=34560000/);
  });

  it("still deletes cookies when the user did not choose to stay signed in", () => {
    browserCookies.setAll([{ ...authCookie(0), value: "" }]);

    expect(writes[0]).toMatch(/Max-Age=0/);
  });
});
