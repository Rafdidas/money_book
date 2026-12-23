// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createClient, createServiceClient, getQuote, getUser, rpc, serviceRpc } = vi.hoisted(() => ({
  createClient: vi.fn(),
  createServiceClient: vi.fn(),
  serviceRpc: vi.fn(),
  getQuote: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient }));
vi.mock("@/lib/fsc/stock", () => ({ getFscDomesticStockQuote: getQuote }));

import { FscError } from "@/lib/fsc/errors";

let POST: (request: Request) => Promise<Response>;

const sameOrigin = {
  host: "localhost",
  origin: "http://localhost",
  "content-type": "application/json",
};

const requestWith = (body: unknown, headers: Record<string, string> = sameOrigin) =>
  new Request("http://localhost/api/stocks/quotes", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const quoteOf = (symbol: string) => ({ symbol, currentPrice: 1 });

describe("POST /api/stocks/quotes", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
    rpc.mockResolvedValue({ data: [{ is_allowed: true }], error: null });
    createClient.mockResolvedValue({ auth: { getUser }, rpc });
    getQuote.mockImplementation(async (symbol: string) => quoteOf(symbol));
    serviceRpc.mockResolvedValue({ data: true, error: null });
    createServiceClient.mockReturnValue({ rpc: serviceRpc });
    // 캐시는 모듈 상태라 테스트마다 새로 불러온다.
    vi.resetModules();
    ({ POST } = await import("./route"));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("does not expose a rate-limit provider error", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "relation missing" } });

    const response = await POST(requestWith({ symbols: ["005930"] }));

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      message: "잠시 후 다시 시도해주세요.",
    });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("relation missing");
  });

  it("asks the database for the rate limit without sending its own limits", async () => {
    // 한도 값을 호출자가 정하면 사용자가 RPC를 직접 불러 카운터를 초기화할 수 있다.
    // 한도는 DB 함수 안에 고정하고, 라우트는 인자 없이 호출만 한다.
    rpc.mockResolvedValue({ data: [{ is_allowed: false, retry_after: 7 }], error: null });

    const response = await POST(requestWith({ symbols: ["005930"] }));

    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0]).toEqual(["take_stock_quote_rate_limit"]);
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("7");
  });

  it.each([
    ["다른 출처", { ...sameOrigin, origin: "https://evil.example" }],
    ["Origin 없음", { host: "localhost", "content-type": "application/json" }],
    ["null Origin", { ...sameOrigin, origin: "null" }],
    ["cross-site", { ...sameOrigin, "sec-fetch-site": "cross-site" }],
  ])("%s 요청은 세션 조회와 요청 제한 소모 전에 403", async (_name, headers) => {
    const response = await POST(requestWith({ symbols: ["005930"] }, headers as Record<string, string>));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ code: "CROSS_ORIGIN" });
    expect(createClient).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["잘못된 Content-Type", "{}", { ...sameOrigin, "content-type": "text/plain" }, 415],
    ["큰 본문", JSON.stringify({ symbols: ["005930"], pad: "x".repeat(20_000) }), sameOrigin, 413],
    ["잘못된 JSON", "{", sameOrigin, 400],
    ["객체가 아닌 본문", "null", sameOrigin, 400],
  ])("%s은 요청 제한을 소모하지 않고 거절한다", async (_name, body, headers, status) => {
    const response = await POST(requestWith(body, headers));

    expect(response.status).toBe(status);
    expect(rpc).not.toHaveBeenCalled();
    expect(getQuote).not.toHaveBeenCalled();
  });

  it("외부 오류 문구와 환경 변수 이름을 내보내지 않는다", async () => {
    getQuote.mockImplementation(async (symbol: string) => {
      if (symbol === "000001") throw new FscError("CONFIG_MISSING");
      if (symbol === "000002") throw new SyntaxError("Unexpected token < in JSON at position 0");
      throw new Error("FSC_STOCK_SERVICE_KEY is not configured. serviceKey=secret");
    });

    const response = await POST(requestWith({ symbols: ["000001", "000002", "000003"] }));
    const text = await response.text();

    expect(response.status).toBe(502);
    expect(text).not.toMatch(/FSC_|secret|Unexpected token|CONFIG/);
    expect(JSON.parse(text)).toMatchObject({
      code: "UPSTREAM_ERROR",
      failures: [
        { symbol: "000001", code: "UPSTREAM_ERROR", message: expect.stringMatching(/[가-힣]/) },
        { symbol: "000002", code: "UPSTREAM_ERROR" },
        { symbol: "000003", code: "UPSTREAM_ERROR" },
      ],
    });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toMatch(/secret|Unexpected token/);
  });

  it("일부만 실패하면 성공한 종가와 고정 문구를 함께 돌려준다", async () => {
    getQuote.mockImplementation(async (symbol: string) => {
      if (symbol === "000000") throw new FscError("NOT_FOUND");
      return quoteOf(symbol);
    });

    const response = await POST(requestWith({ symbols: ["005930", "000000"] }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      quotes: [quoteOf("005930")],
      failures: [
        { symbol: "000000", code: "NOT_FOUND", message: "최근 거래일 종가를 찾지 못했습니다." },
      ],
    });
  });

  it("결과 없음은 10분 동안만 다시 조회하지 않는다", async () => {
    vi.useFakeTimers();
    getQuote.mockRejectedValue(new FscError("NOT_FOUND"));

    await POST(requestWith({ symbols: ["000000"] }));
    const cached = await POST(requestWith({ symbols: ["000000"] }));
    expect(getQuote).toHaveBeenCalledTimes(1);
    await expect(cached.json()).resolves.toMatchObject({ failures: [{ code: "NOT_FOUND" }] });

    vi.advanceTimersByTime(10 * 60 * 1000);
    await POST(requestWith({ symbols: ["000000"] }));
    expect(getQuote).toHaveBeenCalledTimes(2);
  });

  it.each(["UPSTREAM_TIMEOUT", "UPSTREAM_NETWORK", "UPSTREAM_HTTP", "CONFIG_MISSING"] as const)(
    "일시 장애 %s는 실패 캐시하지 않는다",
    async (code) => {
      getQuote.mockRejectedValueOnce(new FscError(code));

      await POST(requestWith({ symbols: ["005930"] }));
      const retried = await POST(requestWith({ symbols: ["005930"] }));

      expect(getQuote).toHaveBeenCalledTimes(2);
      expect(retried.status).toBe(200);
    },
  );
});

describe("POST /api/stocks/quotes 하루 외부 조회 한도", () => {
  const QUOTA_FAILURE = {
    code: "DAILY_LIMIT_EXCEEDED",
    message: "오늘 새로 조회할 수 있는 종목 수를 넘었습니다. 내일 다시 시도해주세요.",
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
    rpc.mockResolvedValue({ data: [{ is_allowed: true }], error: null });
    createClient.mockResolvedValue({ auth: { getUser }, rpc });
    getQuote.mockImplementation(async (symbol: string) => quoteOf(symbol));
    serviceRpc.mockResolvedValue({ data: true, error: null });
    createServiceClient.mockReturnValue({ rpc: serviceRpc });
    vi.resetModules();
    ({ POST } = await import("./route"));
  });
  afterEach(() => vi.restoreAllMocks());

  it("세션 사용자 id와 캐시에 없는 종목 수만 센다", async () => {
    await POST(requestWith({ symbols: ["005930"], userId: "someone-else" }));
    await POST(requestWith({ symbols: ["005930", "000660", "000660"] }));
    await POST(requestWith({ symbols: ["005930", "000660"] }));

    expect(serviceRpc.mock.calls).toEqual([
      ["take_stock_quote_daily_quota", { p_user_id: "user-1", p_symbol_count: 1 }],
      ["take_stock_quote_daily_quota", { p_user_id: "user-1", p_symbol_count: 1 }],
    ]);
  });

  it("결과 없음으로 캐시한 종목은 세지 않는다", async () => {
    getQuote.mockRejectedValue(new FscError("NOT_FOUND"));

    await POST(requestWith({ symbols: ["000000"] }));
    await POST(requestWith({ symbols: ["000000"] }));

    expect(serviceRpc).toHaveBeenCalledTimes(1);
  });

  it("한도를 넘어도 캐시에 있는 종목은 돌려주고 나머지는 failures에 담는다", async () => {
    await POST(requestWith({ symbols: ["005930"] }));
    serviceRpc.mockResolvedValue({ data: false, error: null });

    const response = await POST(requestWith({ symbols: ["005930", "000660"] }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      quotes: [quoteOf("005930")],
      failures: [{ symbol: "000660", ...QUOTA_FAILURE }],
    });
    expect(getQuote).toHaveBeenCalledTimes(1);
  });

  it("돌려줄 종가가 하나도 없으면 429", async () => {
    serviceRpc.mockResolvedValue({ data: false, error: null });

    const response = await POST(requestWith({ symbols: ["005930"] }));

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toEqual({
      ...QUOTA_FAILURE,
      failures: [{ symbol: "005930", ...QUOTA_FAILURE }],
    });
    expect(getQuote).not.toHaveBeenCalled();
  });

  it.each(["PGRST202", "42883"])("함수가 아직 없으면(%s) 조회를 허용하고 code만 남긴다", async (code) => {
    serviceRpc.mockResolvedValue({ data: null, error: { code, message: "secret detail" } });

    const response = await POST(requestWith({ symbols: ["005930"] }));

    expect(response.status).toBe(200);
    expect(getQuote).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).toContain(code);
    expect(logged).not.toContain("secret detail");
  });

  it("서비스 키가 없으면 조회를 허용한다", async () => {
    createServiceClient.mockImplementation(() => {
      throw new Error("Supabase service client is not configured.");
    });

    const response = await POST(requestWith({ symbols: ["005930"] }));

    expect(response.status).toBe(200);
    expect(getQuote).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).toContain("SERVICE_NOT_CONFIGURED");
  });

  it("그 밖의 오류에서는 외부 조회를 하지 않는다", async () => {
    serviceRpc.mockResolvedValue({ data: null, error: { code: "57014", message: "timeout" } });

    const response = await POST(requestWith({ symbols: ["005930"] }));

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toMatchObject({ code: "UPSTREAM_ERROR" });
    expect(getQuote).not.toHaveBeenCalled();
  });
});
