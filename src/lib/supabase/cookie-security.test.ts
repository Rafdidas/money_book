import { describe, expect, it } from "vitest";

import { withSecureFlag } from "./cookie-security";

describe("withSecureFlag", () => {
  const options = { path: "/", sameSite: "lax" as const, maxAge: 100 };

  it("marks the cookie Secure over HTTPS", () => {
    expect(withSecureFlag(options, true)).toEqual({ ...options, secure: true });
  });

  it("leaves the cookie alone over plain HTTP, such as local development", () => {
    expect(withSecureFlag(options, false)).toEqual(options);
  });

  it("does not mutate the options it receives", () => {
    const input = { ...options };

    withSecureFlag(input, true);

    expect(input).toEqual(options);
  });
});
