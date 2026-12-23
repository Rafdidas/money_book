import { act, fireEvent, render } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  NOW,
  apiNames,
  deferred,
  eco,
  fillNewStock,
  holdings,
  installHarness,
  json,
  kakao,
  keys,
  mocks,
  network,
  quote,
  quotes,
  samsungIsa,
  screenOf,
  setup,
  stock,
  storedJson,
  tick,
} from "./investPageHarness";

installHarness();

type View = Awaited<ReturnType<typeof setup>>;
const ALL = ["005930", "035720", "247540"];
const quoteRequests = () =>
  mocks.calls.filter(([name]) => name === "fetch:quotes").map(([, symbols]) => symbols);
const searchRequests = () => mocks.calls.filter(([name]) => name === "fetch:search");
const panelButton = (view: View) => view.get(".invest-header--actions button:last-child");

// 종가와 무관한 조작을 한 번씩 한다.
const interact = async (view: View) => {
  await view.click(view.get('button[aria-label="종목명 정렬"]'));
  await view.click(view.rows()[1]);
  view.type(view.quantity(), "3");
  view.type(view.memo(), "메모");
  await view.click(panelButton(view));
  await view.click(panelButton(view));
  view.type(view.limitInput(0), "1000");
  await view.click(view.limitCards()[0].querySelector("button")!);
  await tick(1000);
};

describe("종가 요청 횟수", () => {
  it.each([
    ["성공", () => json({ quotes: [quotes["005930"]] }), [ALL]],
    ["실패", () => json({}, false), [ALL]],
  ])("자동 요청이 %s한 뒤에는 다른 조작으로 다시 요청하지 않는다", async (_, respond, expected) => {
    network.quotes = respond;
    const view = await setup({ stocks: holdings, lastRefresh: null, keepCalls: true });
    await interact(view);

    expect(quoteRequests()).toEqual(expected);
  });

  it("12시간 안이면 조작해도 요청하지 않는다", async () => {
    const view = await setup({ stocks: holdings });
    await interact(view);

    expect(quoteRequests()).toEqual([]);
  });

  it.each([
    ["12시간 안", NOW.getTime()],
    ["갱신 기록 없음(자동 요청 실패 뒤)", null],
  ])("수정 저장 때는 그 종목만 요청한다 (%s)", async (_, lastRefresh) => {
    network.quotes = () => json({}, false);
    mocks.results.set("updateInvestmentStock", () => ({ ...samsungIsa, quantity: 1 }));
    const view = await setup({ stocks: holdings, lastRefresh });
    await view.click(view.purchaseButton(0, "수정"));
    await view.click(view.submit());
    await tick(1000);

    expect(quoteRequests()).toEqual([["005930"]]);
  });

  it.each([
    ["12시간 안", NOW.getTime()],
    ["갱신 기록 없음(자동 요청 실패 뒤)", null],
  ])("삭제는 요청하지 않는다 (%s)", async (_, lastRefresh) => {
    network.quotes = () => json({}, false);
    const view = await setup({ stocks: [samsungIsa, kakao], lastRefresh });
    await view.click(view.purchaseButton(0, "삭제"));
    await tick(1000);

    expect(quoteRequests()).toEqual([]);
  });

  it("12시간 안에 새 종목을 추가하면 그 종목만 한 번 요청한다", async () => {
    mocks.results.set("createInvestmentStock", () => stock("n", "005930", "삼성전자", 3, 1, null));
    const view = await setup({ stocks: [kakao] });
    await fillNewStock(view);
    await view.click(view.submit());
    await tick(1000);

    expect(quoteRequests()).toEqual([["005930"]]);
  });

  it("인증 상태가 바뀌었다 돌아오면 입력을 유지하고 다시 불러온다", async () => {
    const view = await setup({ stocks: holdings });
    view.type(view.memo(), "유지");
    mocks.appData.isAuthResolved = false;
    view.rerenderPage();
    await tick();
    expect(view.container).toBeEmptyDOMElement();
    expect(mocks.calls).toEqual([]);

    mocks.appData.isAuthResolved = true;
    view.rerenderPage();
    await tick();

    expect(view.memo().value).toBe("유지");
    expect(apiNames()).toEqual(["getInvestmentStocks", "getInvestmentAccountLimits"]);
  });

  it("계정이 바뀌면 직전 종목이 아니라 새로 불러온 종목으로 한 번 요청한다", async () => {
    const view = await setup({ stocks: holdings });
    mocks.results.set("getInvestmentStocks", () => [kakao]);
    mocks.appData.displayEmail = "other@example.com";
    view.rerenderPage();
    await tick(1000);

    expect(mocks.calls).toEqual([
      ["getInvestmentStocks"],
      ["getInvestmentAccountLimits", 2026],
      ["fetch:quotes", ["035720"]],
    ]);
  });

  it("언마운트한 뒤에 응답이 와도 경고 없이 끝난다", async () => {
    const error = vi.spyOn(console, "error");
    const prices = deferred();
    network.quotes = () => prices.promise;
    const view = await setup({ stocks: holdings, lastRefresh: null, keepCalls: true });
    view.unmount();
    prices.resolve(json({ quotes: [] }));
    await tick(1000);

    expect(quoteRequests()).toEqual([ALL]);
    expect(error).not.toHaveBeenCalled();
  });

  it.each([
    ["12시간 안", NOW.getTime(), []],
    ["갱신 기록 없음", null, [ALL]],
  ])("StrictMode에서 %s일 때 요청 수", async (_, lastRefresh, expected) => {
    mocks.results.set("getInvestmentStocks", () => holdings);
    if (lastRefresh !== null) window.localStorage.setItem(keys.refresh(), String(lastRefresh));
    const { default: InvestPage } = await import("./page");
    const { container } = render(
      <StrictMode>
        <InvestPage />
      </StrictMode>,
    );
    await tick(1000);

    expect(quoteRequests()).toEqual(expected);
    expect(apiNames().filter((name) => name === "getInvestmentStocks")).toHaveLength(2);

    mocks.calls.length = 0;
    const view = screenOf(container);
    await view.search("삼성");
    expect(searchRequests()).toHaveLength(1);
  });
});

describe("자동 새로고침과 마지막 성공 시각", () => {
  const HOUR = 1000 * 60 * 60;
  const STALE = NOW.getTime() - 13 * HOUR;
  const FRESH = NOW.getTime() - HOUR;
  const lastSuccess = () => window.localStorage.getItem(keys.refresh());
  const savedSamsung = stock("n", "005930", "삼성전자", 3, 50000, null);
  const fail = () => {
    network.quotes = () => json({}, false);
  };
  const succeed = () => {
    network.quotes = (symbols) => json({ quotes: symbols.map((symbol) => quote(symbol, 1, 0, 0)) });
  };
  const add = async (view: View) => {
    await fillNewStock(view);
    await view.click(view.submit());
    await tick(1000);
  };
  const changeToSamsung = async (view: View) => {
    await view.click(view.purchaseButton(0, "수정"));
    await view.click(view.get(".autocomplete__clear"));
    await view.search("삼성");
    await view.click(view.get("button.autocomplete__item"));
    view.type(view.quantity(), "3");
    view.type(view.price(), "50000");
    await view.click(view.submit());
  };

  it("자동 요청이 실패한 뒤에는 추가, 수정, 삭제로 전체를 다시 요청하지 않는다", async () => {
    fail();
    mocks.results.set("createInvestmentStock", () => savedSamsung);
    mocks.results.set("updateInvestmentStock", () => savedSamsung);
    const view = await setup({
      stocks: [kakao, eco],
      storedQuotes: null,
      lastRefresh: null,
      keepCalls: true,
    });
    expect(quoteRequests()).toEqual([["035720", "247540"]]);
    expect(mocks.alert).toHaveBeenCalledTimes(1);

    mocks.calls.length = 0;
    mocks.alert.mockClear();
    await add(view);
    expect(quoteRequests()).toEqual([["005930"]]);
    expect(mocks.alert).toHaveBeenCalledTimes(1);

    mocks.calls.length = 0;
    await view.click(view.purchaseButton(0, "수정"));
    await view.click(view.submit());
    await tick(1000);
    expect(quoteRequests()).toEqual([["005930"]]);

    mocks.calls.length = 0;
    await view.click(view.purchaseButton(0, "삭제"));
    await tick(1000);
    expect(quoteRequests()).toEqual([]);
    expect(lastSuccess()).toBeNull();
  });

  it("빈 계정에서 첫 종목을 추가하면 한 번 요청하고 시각을 남긴다", async () => {
    mocks.results.set("createInvestmentStock", () => savedSamsung);
    const view = await setup({ lastRefresh: null });
    await add(view);

    expect(quoteRequests()).toEqual([["005930"]]);
    expect(lastSuccess()).toBe(String(NOW.getTime() + 150));
  });

  it.each([
    ["12시간 안의 기록", FRESH, [kakao]],
    ["자동 요청이 실패한 옛 기록", STALE, [kakao]],
    ["기록 없음", null, [kakao]],
    ["이미 있는 종목 추가 매수", STALE, [samsungIsa, kakao]],
  ])("일부 종목만 요청한 성공은 시각을 바꾸지 않는다: %s", async (_, lastRefresh, stocks) => {
    fail();
    mocks.results.set("createInvestmentStock", () => savedSamsung);
    const view = await setup({ stocks, lastRefresh });
    succeed();
    await add(view);

    expect(quoteRequests()).toEqual([["005930"]]);
    expect(lastSuccess()).toBe(lastRefresh === null ? null : String(lastRefresh));
  });

  it("보유 종목이 하나일 때 그 종목을 추가 매수하면 시각을 남긴다", async () => {
    fail();
    mocks.results.set("createInvestmentStock", () => savedSamsung);
    const view = await setup({ stocks: [samsungIsa], lastRefresh: STALE });
    succeed();
    await add(view);

    expect(quoteRequests()).toEqual([["005930"]]);
    expect(lastSuccess()).toBe(String(NOW.getTime() + 150));
  });

  it.each([
    ["하나뿐인 종목을 바꾸면 남긴다", [kakao], true],
    ["다른 종목을 같은 종목으로 합치면 남긴다", [kakao, samsungIsa], true],
    ["다른 종목이 남으면 남기지 않는다", [kakao, eco], false],
  ])("수정으로 종목을 바꿀 때 %s", async (_, stocks, recorded) => {
    fail();
    mocks.results.set("updateInvestmentStock", () => ({ ...savedSamsung, id: kakao.id }));
    const view = await setup({ stocks, lastRefresh: STALE });
    succeed();
    await changeToSamsung(view);

    expect(quoteRequests()).toEqual([["005930"]]);
    expect(lastSuccess()).toBe(String(recorded ? NOW.getTime() + 150 : STALE));
  });

  it("저장하는 동안 다른 종목이 삭제되면 남은 종목을 기준으로 남긴다", async () => {
    const save = deferred();
    mocks.results.set("createInvestmentStock", () => save.promise);
    const view = await setup({ stocks: [kakao] });
    window.localStorage.removeItem(keys.refresh());
    await fillNewStock(view);
    await view.click(view.submit());
    await view.click(view.purchaseButton(0, "삭제"));
    save.resolve(savedSamsung);
    await tick(1000);

    expect(quoteRequests()).toEqual([["005930"]]);
    expect(lastSuccess()).toBe(String(NOW.getTime() + 150));
  });

  it("21개 이상이면 20개씩 한 번만 요청하고, 추가 매수는 그 종목만 요청한다", async () => {
    const many = Array.from({ length: 25 }, (_, index) =>
      stock(`s${index}`, `S${index}`, `종목${index}`, 1, 100, null),
    );
    const symbols = many.map((item) => item.symbol);
    network.quotes = (batch) => (batch[0] === "S20" ? json({}, false) : json({ quotes: [] }));
    mocks.results.set("createInvestmentStock", () => savedSamsung);
    const view = await setup({ stocks: many, lastRefresh: null, keepCalls: true });
    expect(quoteRequests()).toEqual([symbols.slice(0, 20), symbols.slice(20)]);
    expect(lastSuccess()).toBeNull();

    mocks.calls.length = 0;
    succeed();
    await add(view);
    expect(quoteRequests()).toEqual([["005930"]]);
    expect(lastSuccess()).toBeNull();
  });

  it("새로고침 버튼은 전체를 한 번 요청하고 시각을 남긴다", async () => {
    fail();
    const view = await setup({ stocks: holdings, lastRefresh: STALE });
    mocks.calls.length = 0;
    succeed();
    await view.click(view.refreshButton());
    await tick(1000);

    expect(quoteRequests()).toEqual([ALL]);
    expect(lastSuccess()).toBe(String(NOW.getTime()));
  });

  it("계정을 바꾸는 동안에는 요청하지 않고, 새 계정의 종목만 새 키에 남긴다", async () => {
    fail();
    const view = await setup({ stocks: holdings, lastRefresh: STALE });
    succeed();
    const load = deferred();
    mocks.results.set("getInvestmentStocks", () => load.promise);
    mocks.appData.displayEmail = "other@example.com";
    view.rerenderPage();
    await tick(1000);
    expect(quoteRequests()).toEqual([]);
    expect(window.localStorage.getItem(keys.refresh("other@example.com"))).toBeNull();

    load.resolve([kakao]);
    await tick(1000);
    expect(quoteRequests()).toEqual([["035720"]]);
    expect(Object.keys(storedJson(keys.quotes("other@example.com")))).toContain("035720");
    expect(window.localStorage.getItem(keys.refresh("other@example.com"))).not.toBeNull();
    expect(lastSuccess()).toBe(String(STALE));
  });

  it("StrictMode에서 자동 요청이 실패해도 한 번만 요청한다", async () => {
    fail();
    mocks.results.set("getInvestmentStocks", () => holdings);
    const { default: InvestPage } = await import("./page");
    render(
      <StrictMode>
        <InvestPage />
      </StrictMode>,
    );
    await tick(1000);

    expect(quoteRequests()).toEqual([ALL]);
  });
});

describe("검색 요청 횟수", () => {
  it("수정 시작, 새 종목 전환, 패널 다시 열기, 선택 해제로는 요청하지 않는다", async () => {
    const view = await setup({ stocks: holdings });
    await view.click(view.purchaseButton(0, "수정"));
    await tick(150);
    await view.click(view.editor().getByRole("button", { name: "새 종목 추가로 전환" }));
    await tick(150);
    await view.click(view.purchaseButton(0, "수정"));
    await view.click(view.get(".autocomplete__clear"));
    await view.click(panelButton(view));
    await view.click(panelButton(view));
    await tick(150);

    expect(mocks.calls).toEqual([]);
  });

  it("저장 뒤 폼을 비워도 검색하지 않는다", async () => {
    mocks.results.set("createInvestmentStock", () => samsungIsa);
    const view = await setup();
    await fillNewStock(view);
    mocks.calls.length = 0;
    await view.click(view.submit());
    await tick(150);

    expect(searchRequests()).toEqual([]);
  });

  it("언마운트하면 보낸 요청은 중단하고 기다리던 요청은 보내지 않는다", async () => {
    const error = vi.spyOn(console, "error");
    const response = deferred();
    const signals: AbortSignal[] = [];
    network.search = (_, signal) => {
      signals.push(signal);
      return response.promise;
    };
    const view = await setup();
    await view.search("삼성");
    view.unmount();
    response.resolve(json({ items: [] }));
    await tick();
    expect(signals.map((signal) => signal.aborted)).toEqual([true]);

    const again = await setup();
    fireEvent.change(again.searchInput(), { target: { value: "카카" } });
    await act(async () => {});
    again.unmount();
    await tick(150);

    expect(signals).toHaveLength(1);
    expect(error).not.toHaveBeenCalled();
  });
});
