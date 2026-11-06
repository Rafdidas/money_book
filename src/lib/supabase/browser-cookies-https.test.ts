// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://monibuk.com/auth/login" }

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { setRememberLogin } from "./auth-storage";
import { browserCookies } from "./browser-cookies";

let writes: string[] = [];

describe("cookies written over HTTPS", () => {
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

  it("marks the session cookie Secure so it never travels over plain HTTP", () => {
    browserCookies.setAll([
      {
        name: "sb-abc-auth-token",
        value: "base64-value",
        options: { path: "/", sameSite: "lax", maxAge: 100 },
      },
    ]);

    expect(writes[0]).toMatch(/;\s*Secure/i);
  });

  it("marks the remember-login cookie Secure too", () => {
    setRememberLogin(true);

    expect(writes[0]).toMatch(/;\s*Secure/i);
  });
});
