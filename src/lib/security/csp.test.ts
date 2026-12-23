import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy, getSupabaseOrigin } from "./csp";

const SUPABASE_URL = "https://project.supabase.co";

const parse = (policy: string) =>
  new Map(
    policy.split("; ").map((directive) => {
      const [name, ...sources] = directive.split(" ");
      return [name, sources];
    }),
  );

const build = (supabaseUrl: string | undefined, isDev = false) =>
  parse(buildContentSecurityPolicy({ supabaseUrl, isDev }));

describe("getSupabaseOrigin", () => {
  it("keeps only the origin", () => {
    expect(getSupabaseOrigin(`${SUPABASE_URL}/rest/v1?key=1`)).toBe(SUPABASE_URL);
    expect(getSupabaseOrigin("http://127.0.0.1:54321/")).toBe("http://127.0.0.1:54321");
  });

  it.each([
    undefined,
    "",
    "not a url",
    "ftp://project.supabase.co",
    "https://*",
    "https://*.supabase.co",
    "https://a;script-src",
  ])("rejects %s", (value) => {
    expect(getSupabaseOrigin(value)).toBeNull();
  });
});

describe("buildContentSecurityPolicy", () => {
  it("allows the configured Supabase origin", () => {
    expect(build(SUPABASE_URL).get("connect-src")).toContain(SUPABASE_URL);
  });

  it.each([undefined, "not a url"])("does not widen connect-src when the URL is %s", (value) => {
    expect(build(value).get("connect-src")).toEqual([
      "'self'",
      "https://lottie.host",
      "https://www.googletagmanager.com",
      "https://*.google-analytics.com",
      "https://*.google.com",
      "https://*.google.co.kr",
      "https://*.g.doubleclick.net",
      "https://pagead2.googlesyndication.com",
    ]);
  });

  it("allows the Google Analytics origins including ads features", () => {
    const policy = build(SUPABASE_URL);
    const google = [
      "https://www.googletagmanager.com",
      "https://*.google-analytics.com",
      "https://*.google.com",
      "https://*.google.co.kr",
      "https://*.g.doubleclick.net",
    ];

    expect(policy.get("img-src")).toEqual(["'self'", "data:", "blob:", ...google]);
    expect(policy.get("connect-src")).toEqual(
      expect.arrayContaining([...google, "https://pagead2.googlesyndication.com"]),
    );
    expect(policy.get("frame-src")).toEqual(["https://www.googletagmanager.com"]);
  });

  it.each([false, true])("never uses a scheme-wide https or * source (dev: %s)", (isDev) => {
    const sources = [...build(SUPABASE_URL, isDev).values()].flat();

    expect(sources).not.toContain("https:");
    expect(sources).not.toContain("http:");
    expect(sources).not.toContain("*");
  });

  it("keeps eval, websockets and the debug script host out of production", () => {
    const policy = buildContentSecurityPolicy({ supabaseUrl: SUPABASE_URL, isDev: false });

    expect(policy).not.toContain("'unsafe-eval'");
    expect(policy).not.toMatch(/\bwss?:/);
    expect(policy).not.toContain("va.vercel-scripts.com");
    expect(policy).not.toContain("upgrade-insecure-requests");
  });

  it("adds them only in development", () => {
    const policy = build(SUPABASE_URL, true);

    expect(policy.get("script-src")).toContain("'unsafe-eval'");
    expect(policy.get("script-src")).toContain("https://va.vercel-scripts.com");
    expect(policy.get("connect-src")).toEqual(expect.arrayContaining(["ws:", "wss:"]));
  });
});
