// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getFscDomesticStockQuote } from "./stock";

const ok = (items: unknown) =>
  Response.json({ response: { header: { resultCode: "00" }, body: { items } } });

const fetchMock = vi.fn();

describe("getFscDomesticStockQuote", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("FSC_STOCK_SERVICE_KEY", "stock-key");
    vi.stubEnv("FSC_SECURITIES_PRODUCT_SERVICE_KEY", "product-key");
    fetchMock.mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("외부 요청에 타임아웃 신호를 넣는다", async () => {
    fetchMock.mockResolvedValue(ok({ item: { srtnCd: "005930", basDt: "20260101", clpr: "1,000" } }));

    await expect(getFscDomesticStockQuote("005930")).resolves.toMatchObject({ currentPrice: 1000 });
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it("주식 결과가 비면 ETF로 넘어가며 두 요청 모두 V3 경로를 쓴다", async () => {
    // 배포 환경에 옛 주소가 남아 있어도 무시해야 한다.
    vi.stubEnv("FSC_STOCK_BASE_URL", "https://apis.data.go.kr/1160100/service/GetStockSecuritiesInfoService");
    vi.stubEnv(
      "FSC_SECURITIES_PRODUCT_BASE_URL",
      "https://apis.data.go.kr/1160100/service/GetSecuritiesProductInfoService",
    );
    fetchMock
      .mockResolvedValueOnce(ok(""))
      .mockResolvedValueOnce(ok({ item: { srtnCd: "360750", basDt: "20260101", clpr: "2,000" } }));

    await expect(getFscDomesticStockQuote("360750")).resolves.toMatchObject({ currentPrice: 2000 });
    expect(
      fetchMock.mock.calls.map(([url]) => {
        const { origin, pathname } = new URL(url);
        return `${origin}${pathname}`;
      }),
    ).toEqual([
      "https://apis.data.go.kr/1160100/GetStockSecuritiesInfoService_V3/getStockPriceInfo_V3",
      "https://apis.data.go.kr/1160100/GetSecuritiesProductInfoService_V3/getETFPriceInfo_V3",
    ]);
  });

  it("조회했지만 결과가 없으면 NOT_FOUND", async () => {
    fetchMock.mockImplementation(async () => ok(""));

    await expect(getFscDomesticStockQuote("000000")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it.each([
    ["타임아웃", () => Promise.reject(new DOMException("t", "TimeoutError")), "UPSTREAM_TIMEOUT"],
    ["네트워크", () => Promise.reject(new TypeError("fetch failed")), "UPSTREAM_NETWORK"],
    ["XML 오류 응답", async () => new Response("<OpenAPI_ServiceResponse/>"), "UPSTREAM_PARSE"],
    ["HTTP 오류", async () => Response.json({}, { status: 500 }), "UPSTREAM_HTTP"],
    [
      "결과 코드 오류",
      async () =>
        Response.json({ response: { header: { resultCode: "30", resultMsg: "SERVICE KEY IS NOT REGISTERED" } } }),
      "UPSTREAM_RESULT",
    ],
  ])("%s는 외부 문구 없이 %s 코드로 실패한다", async (_name, respond, code) => {
    fetchMock.mockImplementation(respond);

    const error = await getFscDomesticStockQuote("005930").catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code });
    expect((error as Error).message).not.toMatch(/SERVICE|fetch failed|OpenAPI|stock-key/);
  });

  it("서비스 키가 없으면 CONFIG_MISSING", async () => {
    vi.stubEnv("FSC_STOCK_SERVICE_KEY", "");

    await expect(getFscDomesticStockQuote("005930")).rejects.toMatchObject({ code: "CONFIG_MISSING" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
