import { act, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  apiNames,
  deferred,
  fillNewStock,
  holdings,
  installHarness,
  kakao,
  keys,
  mocks,
  setup,
  storedJson,
  tick,
} from "./investPageHarness";

installHarness();

// 투자 기록 조회가 실패했을 때의 안내와 다시 시도, 옛 기록 이전 실패를 확인한다.
const title = "투자 기록을 불러오지 못했어요";
const description =
  "저장된 기록이 지워진 것은 아니에요. 인터넷 연결을 확인한 뒤 다시 시도해주세요.";
const loading = "투자 기록을 불러오는 중입니다";
const rawError = "RAW_DB_ERROR_DETAIL";
const IMPORT_FAILED =
  "이 브라우저에 남아 있던 옛 투자 기록을 옮기지 못했어요. 기록은 그대로 있고 다음에 자동으로 다시 옮기니, 직접 다시 입력하지 않아도 돼요.";
const ALL = ["005930", "035720", "247540"];
const loaders = ["getInvestmentStocks", "getInvestmentAccountLimits"];

type View = Awaited<ReturnType<typeof setup>>;
const fail = (name: string) =>
  mocks.results.set(name, () => Promise.reject(new Error(rawError)));
const retryButton = () => screen.getByRole("button", { name: "다시 시도" });
const quoteRequests = () =>
  mocks.calls.filter(([name]) => name === "fetch:quotes").map(([, symbols]) => symbols);
const loadCount = () => mocks.calls.filter(([name]) => name === "getInvestmentStocks").length;
const expectFailed = (view: View) => {
  expect(screen.getByRole("alert")).toHaveTextContent(title);
  expect(screen.getByRole("alert")).toHaveTextContent(description);
  expect(screen.getByRole("heading", { name: "투자" })).toBeInTheDocument();
  expect(view.get(".invest-header--description")).not.toBeNull();
  expect(view.get(".invest-overview")).toBeNull();
  expect(view.get(".invest-header--actions")).toBeNull();
};
const expectLoaded = (view: View) => {
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "다시 시도" })).not.toBeInTheDocument();
  expect(view.get(".invest-overview")).not.toBeNull();
  expect(view.get(".invest-header--actions")).not.toBeNull();
};

describe("투자 기록 불러오기 실패", () => {
  it.each(loaders)("%s 조회가 실패하면 알림 없이 본문 대신 안내를 보여준다", async (name) => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
      vi.spyOn(console, method),
    );
    mocks.results.set("getInvestmentStocks", () => holdings);
    fail(name);
    const view = await setup({ lastRefresh: null, keepCalls: true });

    expectFailed(view);
    expect(mocks.alert).not.toHaveBeenCalled();
    expect(quoteRequests()).toEqual([]);
    expect(screen.queryByText(loading)).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(rawError);
    logs.forEach((log) => expect(JSON.stringify(log.mock.calls)).not.toContain(rawError));
  });

  it("첫 로딩 중에는 로딩 표시 없이 본문을 보여준다", async () => {
    mocks.results.set("getInvestmentStocks", () => deferred().promise);
    const view = await setup();

    expectLoaded(view);
    expect(screen.queryByText(loading)).not.toBeInTheDocument();
  });

  it("다시 시도가 성공하면 본문을 보여주고 자동 요청을 한 번 한다", async () => {
    fail("getInvestmentStocks");
    const view = await setup({ lastRefresh: null });

    mocks.results.set("getInvestmentStocks", () => holdings);
    await view.click(retryButton());
    await tick(1000);

    expectLoaded(view);
    expect(screen.queryByText(loading)).not.toBeInTheDocument();
    expect(view.rowNames()).toEqual(["삼성전자", "삼성전자", "카카오", "에코프로비엠"]);
    expect(quoteRequests()).toEqual([ALL]);
  });

  it("재시도 중에는 카드와 포커스를 유지하고 요청이 겹치지 않으며, 다시 실패해도 같다", async () => {
    fail("getInvestmentStocks");
    const view = await setup({ keepCalls: true });
    const button = retryButton();
    button.focus();
    const firstTitle = screen.getByText(title);

    const load = deferred();
    mocks.results.set("getInvestmentStocks", () => load.promise);
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);
    await tick();

    expect(loadCount()).toBe(2);
    expect(screen.getByText(loading)).toHaveAttribute("data-loading", "overlay");
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    expect(retryButton()).toBe(button);
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveFocus();
    expect(view.get(".invest-overview")).toBeNull();

    await act(async () => load.reject(new Error(rawError)));
    await tick();

    expectFailed(view);
    expect(screen.queryByText(loading)).not.toBeInTheDocument();
    expect(screen.getByText(title)).not.toBe(firstTitle);
    expect(retryButton()).toBe(button);
    expect(button).toHaveAttribute("aria-disabled", "false");
    expect(button).toHaveFocus();
    expect(mocks.alert).not.toHaveBeenCalled();
  });

  it("실패와 재시도를 거쳐도 입력을 유지한다", async () => {
    const view = await setup();
    await fillNewStock(view);
    fail("getInvestmentStocks");
    mocks.appData.isAuthResolved = false;
    view.rerenderPage();
    await tick();
    mocks.appData.isAuthResolved = true;
    view.rerenderPage();
    await tick();
    expectFailed(view);

    mocks.results.set("getInvestmentStocks", () => []);
    await view.click(retryButton());

    expectLoaded(view);
    expect([view.searchInput().value, view.quantity().value, view.price().value]).toEqual([
      "삼성전자 (005930)",
      "3",
      "50,000",
    ]);
  });

  it.each(["데모", "인증"])("%s 전환 때 실패 상태를 해제한다", async (kind) => {
    fail("getInvestmentStocks");
    const view = await setup();
    mocks.results.set("getInvestmentStocks", () => deferred().promise);

    if (kind === "데모") {
      mocks.appData.isDemoMode = true;
    } else {
      mocks.appData.isAuthResolved = false;
      view.rerenderPage();
      await tick();
      mocks.appData.isAuthResolved = true;
    }
    view.rerenderPage();
    await tick();

    expectLoaded(view);
  });

  it("데모 모드는 DB 조회가 실패해도 영향이 없다", async () => {
    loaders.forEach(fail);
    mocks.appData.isDemoMode = true;
    const view = await setup({ storedQuotes: null, lastRefresh: null, keepCalls: true });

    expectLoaded(view);
    expect(mocks.calls).toEqual([]);
  });
});

describe("옛 기록 이전만 실패", () => {
  const storeLegacy = () => {
    window.localStorage.setItem(keys.stocks(), JSON.stringify([kakao]));
    window.localStorage.setItem(keys.limits(), JSON.stringify({ ISA: 100, PENSION: 200 }));
  };

  it("종목과 한도가 모두 실패해도 한 번만 알리고 조회한 데이터를 보여준다", async () => {
    storeLegacy();
    mocks.results.set("createInvestmentStocks", () => Promise.reject(new Error("종목 이전 실패")));
    mocks.results.set("upsertInvestmentAccountLimit", () =>
      Promise.reject(new Error("한도 이전 실패")),
    );
    const view = await setup({ limits: { ISA: 0, PENSION: 0 }, keepCalls: true });

    expectLoaded(view);
    expect(mocks.alert.mock.calls).toEqual([[IMPORT_FAILED]]);
    expect(apiNames()).toContain("upsertInvestmentAccountLimit");
    expect(view.limitInput(0).value).toBe("");
    expect(storedJson(keys.stocks())).toHaveLength(1);
    expect(storedJson(keys.limits())).toEqual({ ISA: 100, PENSION: 200 });
    expect(window.localStorage.getItem(keys.legacySkip())).toBeNull();
  });

  it("종목 이전만 실패하면 DB 한도와 이전한 한도를 반영한다", async () => {
    storeLegacy();
    mocks.results.set("createInvestmentStocks", () => Promise.reject(new Error("종목 이전 실패")));
    const view = await setup({ limits: { ISA: 500, PENSION: 0 } });

    expectLoaded(view);
    expect(view.limitInput(0).value).toBe("500");
    expect(view.limitInput(1).value).toBe("200");
    expect(window.localStorage.getItem(keys.limits())).toBeNull();
    expect(storedJson(keys.stocks())).toHaveLength(1);
  });

  it("한도 이전만 실패하면 이전한 종목과 저장된 종가를 보여준다", async () => {
    storeLegacy();
    mocks.results.set("createInvestmentStocks", () => [kakao]);
    mocks.results.set("upsertInvestmentAccountLimit", () =>
      Promise.reject(new Error("한도 이전 실패")),
    );
    const view = await setup();

    expectLoaded(view);
    expect(mocks.alert.mock.calls).toEqual([["한도 이전 실패"]]);
    expect(view.rowNames()).toEqual(["카카오"]);
    expect(view.summary()[0][1]).toBe("180,000원");
    expect(window.localStorage.getItem(keys.stocks())).toBeNull();
    expect(storedJson(keys.limits())).toEqual({ ISA: 100, PENSION: 200 });
  });
});
