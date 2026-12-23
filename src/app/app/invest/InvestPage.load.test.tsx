import { describe, expect, it, vi } from "vitest";
import {
  NOW,
  apiNames,
  fillNewStock,
  holdings,
  installHarness,
  kakao,
  keys,
  mocks,
  quotes,
  samsungIsa,
  setup,
  storedJson,
  tick,
} from "./investPageHarness";

installHarness();

const EMPTY = "등록된 주식이 없습니다. 종목을 추가해 투자 현황을 확인해보세요.";
const legacy = (stock: typeof kakao) => {
  const { symbol, name, market, quantity, unitPrice, purchaseDate, accountType, currency, memo } =
    stock;
  return {
    symbol,
    name,
    market,
    quantity,
    unitPrice,
    purchaseDate,
    accountType,
    currency,
    memo,
  };
};

describe("로드", () => {
  it("인증 전에는 아무것도 그리지 않고 요청하지 않는다", async () => {
    mocks.appData.isAuthResolved = false;
    const view = await setup({ lastRefresh: null, keepCalls: true });

    expect(view.container).toBeEmptyDOMElement();
    expect(mocks.calls).toEqual([]);
  });

  it("보유 종목과 올해 한도를 불러오고 저장된 종가를 표시한다", async () => {
    const view = await setup({
      stocks: holdings,
      limits: { ISA: 20000000, PENSION: 0 },
      keepCalls: true,
    });

    expect(mocks.calls).toEqual([
      ["getInvestmentStocks"],
      ["getInvestmentAccountLimits", 2026],
    ]);
    expect(view.summary()[0]).toEqual(["총 평가금액", "1,555,000원", "기준일 2026.03.19"]);
    expect(view.limitInput(0).value).toBe("20,000,000");
    expect(view.limitInput(1).value).toBe("");
    expect(mocks.alert).not.toHaveBeenCalled();
  });

  it.each([
    [new Error("조회 실패"), "조회 실패"],
    ["문자열 오류", "투자 데이터를 불러오지 못했습니다."],
  ])("조회에 실패하면 알리고 빈 화면을 유지한다 (%s)", async (error, message) => {
    mocks.results.set("getInvestmentStocks", () => Promise.reject(error));
    const view = await setup({ lastRefresh: null, keepCalls: true });

    expect(mocks.alert.mock.calls).toEqual([[message]]);
    expect(view.text(view.rows()[0])).toBe(EMPTY);
    expect(view.summary()[0]).toEqual(["총 평가금액", "-", "최근 종가 업데이트 후 표시"]);
    expect(view.refreshButton()).toBeDisabled();
    expect(apiNames()).not.toContain("fetch:quotes");
  });

  it("저장된 종가 중 형식이 맞지 않는 항목과 깨진 값은 버린다", async () => {
    const view = await setup({
      stocks: holdings,
      storedQuotes: { ...quotes, "035720": { symbol: "035720" } } as typeof quotes,
    });
    expect(view.text(view.rows()[2])).toContain("조회 전");

    view.unmount();
    window.localStorage.setItem(keys.quotes(), "{깨짐");
    const broken = await setup({ stocks: holdings, storedQuotes: null });
    expect(broken.summary()[0][1]).toBe("-");
  });

  it("이메일이 없으면 local 키를 쓰고 종가를 요청하지 않는다", async () => {
    mocks.appData.displayEmail = "";
    const view = await setup({ stocks: holdings, lastRefresh: null, keepCalls: true });

    expect(view.summary()[0][1]).toBe("1,555,000원");
    await view.click(view.refreshButton());
    expect(apiNames()).not.toContain("fetch:quotes");
  });
});

describe("옛 브라우저 기록 이전", () => {
  const storeLegacy = () =>
    window.localStorage.setItem(
      keys.stocks(),
      JSON.stringify([
        { ...kakao, accountType: undefined, memo: undefined, currency: "USD" },
        { ...samsungIsa, quantity: "10" },
        { ...samsungIsa, purchaseDate: undefined },
      ]),
    );

  it("DB가 비었으면 형식이 맞는 기록을 만든 뒤 키를 지운다", async () => {
    storeLegacy();
    let keyWhileCreating: string | null = null;
    mocks.results.set("createInvestmentStocks", () => {
      keyWhileCreating = window.localStorage.getItem(keys.stocks());
      return [kakao];
    });
    const view = await setup({ keepCalls: true });

    expect(mocks.calls.slice(2)).toEqual([
      ["createInvestmentStocks", [{ ...legacy(kakao), accountType: "GENERAL", memo: "" }]],
    ]);
    expect(keyWhileCreating).not.toBeNull();
    expect(window.localStorage.getItem(keys.stocks())).toBeNull();
    expect(view.rowNames()).toEqual(["카카오"]);
  });

  it("DB에 기록이 있으면 이전하지 않고 옛 기록을 남긴다", async () => {
    storeLegacy();
    await setup({ stocks: [samsungIsa], keepCalls: true });

    expect(apiNames()).toEqual(["getInvestmentStocks", "getInvestmentAccountLimits"]);
    expect(storedJson(keys.stocks())).toHaveLength(3);
    expect(window.localStorage.getItem(keys.legacySkip())).not.toBeNull();
  });

  it("DB에 있던 기록을 모두 지우고 다시 방문해도 옛 기록을 올리지 않고 보존한다", async () => {
    storeLegacy();
    const raw = window.localStorage.getItem(keys.stocks());
    const view = await setup({ stocks: [samsungIsa] });
    await view.click(view.purchaseButton(0, "삭제"));
    view.unmount();

    const again = await setup({ stocks: [], keepCalls: true });
    expect(apiNames()).not.toContain("createInvestmentStocks");
    expect(again.text(again.rows()[0])).toBe(EMPTY);
    expect(window.localStorage.getItem(keys.stocks())).toBe(raw);
  });

  it("옛 기록이 없으면 표시를 남기지 않는다", async () => {
    await setup({ stocks: [samsungIsa] });

    expect(window.localStorage.getItem(keys.legacySkip())).toBeNull();
  });

  it("다른 사용자의 표시는 이전에 영향을 주지 않는다", async () => {
    storeLegacy();
    window.localStorage.setItem(keys.legacySkip("other@example.com"), "1");
    mocks.results.set("createInvestmentStocks", () => [kakao]);
    await setup({ keepCalls: true });

    expect(apiNames()).toContain("createInvestmentStocks");
    expect(window.localStorage.getItem(keys.legacySkip())).toBeNull();
    expect(window.localStorage.getItem(keys.legacySkip("other@example.com"))).toBe("1");
  });

  it("이전에 실패하면 표시 없이 남겨 두고 다음 방문에 다시 시도한다", async () => {
    storeLegacy();
    mocks.results.set("createInvestmentStocks", () => Promise.reject(new Error("이전 실패")));
    const view = await setup();
    expect(window.localStorage.getItem(keys.legacySkip())).toBeNull();
    view.unmount();

    mocks.results.set("createInvestmentStocks", () => [kakao]);
    const again = await setup({ keepCalls: true });
    expect(apiNames()).toContain("createInvestmentStocks");
    expect(again.rowNames()).toEqual(["카카오"]);
    expect(window.localStorage.getItem(keys.stocks())).toBeNull();
  });

  it("표시를 저장하지 못해도 불러온 화면을 보여준다", async () => {
    storeLegacy();
    const original = Storage.prototype.setItem;
    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(function (this: Storage, key: string, value: string) {
        if (key === keys.legacySkip()) throw new DOMException("가득 참", "QuotaExceededError");
        original.call(this, key, value);
      });
    const view = await setup({ stocks: [samsungIsa] });

    expect(setItem).toHaveBeenCalledWith(keys.legacySkip(), "1");
    expect(mocks.alert).not.toHaveBeenCalled();
    expect(view.rowNames()).toEqual(["삼성전자"]);
    expect(storedJson(keys.stocks())).toHaveLength(3);
    setItem.mockRestore();
  });

  it("DB에 없는 한도만 이전하고 한도 키는 항상 지운다", async () => {
    window.localStorage.setItem(keys.limits(), JSON.stringify({ ISA: 100, PENSION: 200 }));
    const view = await setup({ limits: { ISA: 500, PENSION: 0 }, keepCalls: true });

    expect(mocks.calls.slice(2)).toEqual([["upsertInvestmentAccountLimit", 2026, "PENSION", 200]]);
    expect(view.limitInput(0).value).toBe("500");
    expect(view.limitInput(1).value).toBe("200");
    expect(window.localStorage.getItem(keys.limits())).toBeNull();
  });

  it("음수나 문자열 한도는 옛 기록으로 보지 않는다", async () => {
    window.localStorage.setItem(keys.limits(), JSON.stringify({ ISA: -1, PENSION: "200" }));
    await setup({ keepCalls: true });

    expect(apiNames()).not.toContain("upsertInvestmentAccountLimit");
  });

  it("종목 이전에 실패하면 기록을 남기고 알린다", async () => {
    storeLegacy();
    window.localStorage.setItem(keys.limits(), JSON.stringify({ ISA: 100, PENSION: 0 }));
    mocks.results.set("createInvestmentStocks", () => Promise.reject(new Error("이전 실패")));
    await setup({ keepCalls: true });

    expect(mocks.alert.mock.calls).toEqual([["이전 실패"]]);
    expect(storedJson(keys.stocks())).toHaveLength(3);
    expect(storedJson(keys.limits())).toEqual({ ISA: 100, PENSION: 0 });
    expect(apiNames()).not.toContain("upsertInvestmentAccountLimit");
  });

  it("한도 이전에 실패하면 한도 기록을 남기고 화면에 반영하지 않는다", async () => {
    window.localStorage.setItem(keys.limits(), JSON.stringify({ ISA: 100, PENSION: 200 }));
    mocks.results.set("upsertInvestmentAccountLimit", (...args: never[]) =>
      (args[1] as string) === "PENSION" ? Promise.reject(new Error("한도 실패")) : undefined,
    );
    const view = await setup({ stocks: holdings });

    expect(mocks.alert.mock.calls).toEqual([["한도 실패"]]);
    expect(storedJson(keys.limits())).toEqual({ ISA: 100, PENSION: 200 });
    expect(view.text(view.rows()[0])).toBe(EMPTY);
    expect(view.limitInput(0).value).toBe("");
  });
});

describe("데모 모드", () => {
  const demo = () => {
    mocks.appData.isDemoMode = true;
    mocks.appData.displayEmail = "demo@example.com";
  };
  const demoStocks = () => storedJson(keys.stocks("demo"));
  const noRemote = () => {
    expect(mocks.calls).toEqual([]);
    expect(mocks.fetch).not.toHaveBeenCalled();
  };

  it("처음에는 기본 데이터와 버전 키를 저장한다", async () => {
    demo();
    const view = await setup({ storedQuotes: null, lastRefresh: null, keepCalls: true });

    const base = { symbol: "005930", name: "삼성전자", market: "KOSPI", currency: "KRW" };
    expect(demoStocks()).toEqual([
      {
        ...base,
        id: "demo-stock-samsung-current",
        quantity: 6,
        unitPrice: 70000,
        purchaseDate: "2026-03-08",
        createdAt: NOW.toISOString(),
        accountType: "ISA",
        memo: "ISA 장기 보유",
      },
      {
        ...base,
        id: "demo-stock-samsung-prev",
        quantity: 5,
        unitPrice: 70000,
        purchaseDate: "2026-02-08",
        createdAt: NOW.toISOString(),
        accountType: "GENERAL",
        memo: "일반계좌 적립식 매수",
      },
    ]);
    expect(window.localStorage.getItem(keys.demoVersion)).toBe("1");
    expect(view.summary()[0]).toEqual(["총 평가금액", "819,500원", "기준일 2026.03.20"]);
    expect(view.summary()[4]).toEqual(["전일 대비", "+9,900원", "전일 대비 +1.2%"]);
    expect(view.refreshButton()).toBeDisabled();
    expect(window.localStorage.getItem(keys.quotes("demo"))).toBeNull();
    noRemote();
  });

  it("다시 방문하면 저장한 기록과 한도를 그대로 쓴다", async () => {
    demo();
    window.localStorage.setItem(keys.demoVersion, "1");
    window.localStorage.setItem(keys.stocks("demo"), JSON.stringify([kakao]));
    window.localStorage.setItem(keys.limits("demo"), JSON.stringify({ ISA: 1000, PENSION: 0 }));
    const view = await setup({ storedQuotes: null, lastRefresh: null, keepCalls: true });

    expect(view.rowNames()).toEqual(["카카오"]);
    expect(view.limitInput(0).value).toBe("1,000");
    expect(window.localStorage.getItem(keys.legacySkip("demo"))).toBeNull();
    expect(storedJson(keys.limits("demo"))).toEqual({ ISA: 1000, PENSION: 0 });
    noRemote();
  });

  it("버전 키가 없어도 기록이 있으면 덮어쓰지 않는다", async () => {
    demo();
    window.localStorage.setItem(keys.stocks("demo"), JSON.stringify([kakao]));
    await setup({ storedQuotes: null });

    expect(demoStocks()).toHaveLength(1);
    expect(window.localStorage.getItem(keys.demoVersion)).toBe("1");
  });

  it("모두 삭제한 뒤 다시 방문하면 빈 상태를 유지한다", async () => {
    demo();
    const view = await setup({ storedQuotes: null });
    await view.click(view.purchaseButton(0, "삭제"));
    await view.click(view.purchaseButton(0, "삭제"));
    expect(demoStocks()).toEqual([]);
    view.unmount();

    const again = await setup({ storedQuotes: null });
    expect(again.text(again.rows()[0])).toBe(EMPTY);
    expect(demoStocks()).toEqual([]);
    noRemote();
  });

  it("추가, 수정, 삭제, 한도 저장을 브라우저에만 남긴다", async () => {
    demo();
    const view = await setup({ storedQuotes: null });
    await fillNewStock(view);
    mocks.calls.length = 0;
    mocks.fetch.mockClear();

    await view.click(view.submit());
    expect(demoStocks()).toHaveLength(3);
    expect(demoStocks()[0]).toEqual({
      symbol: "005930",
      name: "삼성전자",
      market: "KOSPI",
      quantity: 3,
      unitPrice: 50000,
      purchaseDate: null,
      accountType: "GENERAL",
      currency: "KRW",
      memo: "",
      id: `stock-005930-${NOW.getTime() + 150}`,
      createdAt: new Date(NOW.getTime() + 150).toISOString(),
    });

    await tick(1000);
    const createdAt = demoStocks()[0].createdAt;
    await view.click(view.purchaseButton(1, "수정"));
    view.type(view.quantity(), "7");
    await view.click(view.submit());
    expect(demoStocks()[0]).toMatchObject({ quantity: 7, createdAt });
    expect(demoStocks()).toHaveLength(3);

    await view.click(view.purchaseButton(1, "삭제"));
    expect(demoStocks().map((item: { quantity: number }) => item.quantity)).toEqual([6, 5]);

    view.type(view.limitInput(1), "300000");
    await view.click(view.get(".invest-limit-card:nth-child(2) button"));
    expect(storedJson(keys.limits("demo"))).toEqual({ ISA: 0, PENSION: 300000 });
    noRemote();
  });
});
