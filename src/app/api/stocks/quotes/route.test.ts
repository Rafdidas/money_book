// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/fsc/stock", () => ({ getFscDomesticStockQuote: vi.fn() }));

import { POST } from "./route";

describe("POST /api/stocks/quotes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not expose a rate-limit provider error", async () => {
    createClient.mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } } }) },
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: "relation missing" } }),
    });

    const response = await POST(
      new Request("http://localhost/api/stocks/quotes", {
        method: "POST",
        body: JSON.stringify({ symbols: ["005930"] }),
      }),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      message: "잠시 후 다시 시도해주세요.",
    });
  });

  it("asks the database for the rate limit without sending its own limits", async () => {
    // 한도 값을 호출자가 정하면 사용자가 RPC를 직접 불러 카운터를 초기화할 수 있다.
    // 한도는 DB 함수 안에 고정하고, 라우트는 인자 없이 호출만 한다.
    const rpc = vi.fn().mockResolvedValue({
      data: [{ is_allowed: false, retry_after: 7 }],
      error: null,
    });
    createClient.mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } } }) },
      rpc,
    });

    const response = await POST(
      new Request("http://localhost/api/stocks/quotes", {
        method: "POST",
        body: JSON.stringify({ symbols: ["005930"] }),
      }),
    );

    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0]).toEqual(["take_stock_quote_rate_limit"]);
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("7");
  });
});
