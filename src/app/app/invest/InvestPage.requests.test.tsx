import { act, fireEvent, render } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  NOW,
  apiNames,
  deferred,
  fillNewStock,
  holdings,
  installHarness,
  json,
  kakao,
  keys,
  mocks,
  network,
  quotes,
  samsungIsa,
  screenOf,
  setup,
  stock,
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
    ["12시간 안", NOW.getTime(), [["005930"]]],
    ["갱신 기록 없음(이어서 전체 자동 요청)", null, [["005930"], ALL]],
  ])("수정 저장 때 요청 (%s)", async (_, lastRefresh, expected) => {
    network.quotes = () => json({}, false);
    mocks.results.set("updateInvestmentStock", () => ({ ...samsungIsa, quantity: 1 }));
    const view = await setup({ stocks: holdings, lastRefresh });
    await view.click(view.purchaseButton(0, "수정"));
    await view.click(view.submit());
    await tick(1000);

    expect(quoteRequests()).toEqual(expected);
  });

  it.each([
    ["12시간 안", NOW.getTime(), []],
    ["갱신 기록 없이 종목 수가 줄면", null, [["005930"]]],
  ])("삭제는 %s 남은 종목으로만 요청한다", async (_, lastRefresh, expected) => {
    network.quotes = () => json({}, false);
    const view = await setup({ stocks: [samsungIsa, kakao], lastRefresh });
    await view.click(view.purchaseButton(0, "삭제"));
    await tick(1000);

    expect(quoteRequests()).toHaveLength(expected.length);
    expect(quoteRequests()).toEqual(expected.length ? [["035720"]] : []);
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

  it("계정이 바뀌면 불러온 다음, 직전 종목으로 요청하고 새 종목으로 다시 요청하지 않는다", async () => {
    const view = await setup({ stocks: holdings });
    mocks.results.set("getInvestmentStocks", () => [kakao]);
    mocks.appData.displayEmail = "other@example.com";
    view.rerenderPage();
    await tick(1000);

    expect(mocks.calls).toEqual([
      ["getInvestmentStocks"],
      ["getInvestmentAccountLimits", 2026],
      ["fetch:quotes", ALL],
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
