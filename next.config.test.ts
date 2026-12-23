import { describe, expect, it } from "vitest";
import nextConfig from "./next.config";

const getHeader = async (key: string) => {
  const headers = await nextConfig.headers?.();
  return headers?.[0]?.headers.find((header) => header.key === key)?.value;
};

describe("security headers", () => {
  it("enforces the CSP with a report receiver", async () => {
    const policy = await getHeader("Content-Security-Policy");

    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("report-uri /api/csp-reports");
    expect(policy).toContain("report-to csp-endpoint");
    expect(await getHeader("Content-Security-Policy-Report-Only")).toBeUndefined();
  });

  it("allows WebAssembly without allowing JavaScript eval", async () => {
    const policy = await getHeader("Content-Security-Policy");

    expect(policy).toContain("'wasm-unsafe-eval'");
    expect(policy).not.toContain("'unsafe-eval'");
  });

  it("tells browsers to use HTTPS only, so a first plain-HTTP request cannot expose the session cookie", async () => {
    const headers = await nextConfig.headers?.();
    const hsts = headers?.[0]?.headers.find(
      (header) => header.key === "Strict-Transport-Security",
    )?.value;

    expect(hsts).toMatch(/max-age=\d{7,}/);
  });
});

describe("agent file generation", () => {
  it("keeps next dev from rewriting AGENTS.md", () => {
    expect(nextConfig.agentRules).toBe(false);
    expect(nextConfig.experimental?.agentUpgrade).toBe(false);
  });
});
