// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createServiceClient, insert } = vi.hoisted(() => ({
  createServiceClient: vi.fn(),
  insert: vi.fn(),
}));

vi.mock("@/lib/supabase/service", () => ({ createServiceClient }));

let POST: (request: Request) => Promise<Response>;

const HOST = "moneybook.kr";

const legacyRequest = (fields: Record<string, unknown> = {}, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/csp-reports", {
    method: "POST",
    headers: { "content-type": "application/csp-report", host: HOST, ...headers },
    body: JSON.stringify({
      "csp-report": {
        "document-uri": "https://moneybook.kr/app",
        "blocked-uri": "https://tracker.example/path",
        "effective-directive": "script-src",
        disposition: "report",
        ...fields,
      },
    }),
  });

describe("POST /api/csp-reports", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://monibuk.com");
    createServiceClient.mockReturnValue({ from: vi.fn(() => ({ insert })) });
    insert.mockResolvedValue({ error: null });
    // 저장 상한과 중복 제거는 모듈 상태라 테스트마다 새로 불러온다.
    vi.resetModules();
    ({ POST } = await import("./route"));
  });

  it("stores only sanitized CSP report metadata", async () => {
    const response = await POST(
      new Request("http://localhost/api/csp-reports", {
        method: "POST",
        headers: { "content-type": "application/csp-report", host: HOST },
        body: JSON.stringify({
          "csp-report": {
            "document-uri": "https://moneybook.kr/app?token=secret#details",
            "blocked-uri": "https://tracker.example/path?user=private#hash",
            "effective-directive": "script-src-elem",
            disposition: "report",
            "status-code": 200,
          },
        }),
      }),
    );

    expect(response.status).toBe(204);
    expect(insert).toHaveBeenCalledWith({
      document_uri: "https://moneybook.kr/app",
      blocked_uri: "https://tracker.example/path",
      effective_directive: "script-src-elem",
      disposition: "report",
      status_code: 200,
    });
  });

  it("stores a report from the enforced policy", async () => {
    await POST(legacyRequest({ disposition: "enforce", "effective-directive": "connect-src" }));

    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ effective_directive: "connect-src", disposition: "enforce" }),
    );
  });

  it("stores a sanitized Reporting API CSP violation", async () => {
    const response = await POST(
      new Request("http://localhost/api/csp-reports", {
        method: "POST",
        headers: { "content-type": "application/reports+json", host: HOST },
        body: JSON.stringify([
          {
            type: "csp-violation",
            url: "https://moneybook.kr/app?token=secret#details",
            body: {
              blockedURL: "https://tracker.example/path?user=private#hash",
              effectiveDirective: "script-src",
              disposition: "reporting",
              statusCode: 200,
            },
          },
        ]),
      }),
    );

    expect(response.status).toBe(204);
    expect(insert).toHaveBeenCalledWith({
      document_uri: "https://moneybook.kr/app",
      blocked_uri: "https://tracker.example/path",
      effective_directive: "script-src",
      disposition: "report",
      status_code: 200,
    });
  });

  it("accepts the configured site origin even when the Host differs", async () => {
    await POST(legacyRequest({ "document-uri": "https://monibuk.com/app" }, { host: "internal:3000" }));

    expect(insert).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["another origin", { "document-uri": "https://evil.example/app" }],
    ["a non-web document", { "document-uri": "data:text/html,hello" }],
    ["an unknown directive", { "effective-directive": "made-up-src" }],
    ["a directive with values", { "effective-directive": "script-src 'self'" }],
    ["a URI that grows past the limit when normalized", { "document-uri": `https://moneybook.kr/${"가".repeat(500)}` }],
  ])("ignores %s", async (_name, fields) => {
    const response = await POST(legacyRequest(fields));

    expect(response.status).toBe(204);
    expect(insert).not.toHaveBeenCalled();
  });

  it("drops an over-long normalized blocked URI and keeps only the scheme of data URIs", async () => {
    await POST(legacyRequest({ "blocked-uri": `https://a.example/${"가".repeat(500)}` }));
    await POST(legacyRequest({ "blocked-uri": "data:text/plain,private", "effective-directive": "img-src" }));

    expect(insert.mock.calls[0][0].blocked_uri).toBeNull();
    expect(insert.mock.calls[1][0].blocked_uri).toBe("data:");
  });

  it("rejects an oversized body", async () => {
    const response = await POST(legacyRequest({ pad: "x".repeat(20_000) }));

    expect(response.status).toBe(413);
    expect(insert).not.toHaveBeenCalled();
  });

  it("stores a repeated report once per minute", async () => {
    vi.useFakeTimers();

    await POST(legacyRequest());
    await POST(legacyRequest());
    expect(insert).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(60_000);
    await POST(legacyRequest());
    expect(insert).toHaveBeenCalledTimes(2);
  });

  it("caps the number of stored reports per minute", async () => {
    vi.useFakeTimers();
    const send = (from: number) =>
      Promise.all(
        Array.from({ length: 80 }, (_, index) =>
          POST(legacyRequest({ "blocked-uri": `https://tracker.example/${from + index}` })),
        ),
      );

    await send(0);
    expect(insert).toHaveBeenCalledTimes(60);

    vi.advanceTimersByTime(60_000);
    await send(100);
    expect(insert).toHaveBeenCalledTimes(120);
  });
});
