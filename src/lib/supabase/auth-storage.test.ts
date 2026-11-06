import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { setRememberLogin } from "./auth-storage";

let writes: string[] = [];

describe("setRememberLogin", () => {
  beforeEach(() => {
    writes = [];
    Object.defineProperty(document, "cookie", {
      configurable: true,
      get: () => "",
      set: (value: string) => {
        writes.push(value);
      },
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(document, "cookie");
  });

  it("records the choice in a cookie the server can read too", () => {
    // 서버(프록시)도 세션 쿠키를 다시 쓰므로, 같은 선택을 서버가 볼 수 있어야 한다.
    setRememberLogin(true);

    expect(writes[0]).toContain("money-book-remember-login=true");
    expect(writes[0]).toMatch(/Max-Age=\d+/);
    expect(writes[0]).toMatch(/Path=\//);
  });

  it("removes the cookie when the user does not want to stay signed in", () => {
    setRememberLogin(false);

    expect(writes[0]).toContain("money-book-remember-login=");
    expect(writes[0]).toMatch(/Max-Age=0/);
  });
});
