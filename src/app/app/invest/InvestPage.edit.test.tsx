import { fireEvent } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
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
  samsungIsa,
  searchItem,
  setup,
  stock,
  storedJson,
  tick,
} from "./investPageHarness";

installHarness();

type View = Awaited<ReturnType<typeof setup>>;
const formValues = (view: View) => [
  view.searchInput().value,
  view.account().value,
  view.date().value,
  view.quantity().value,
  view.price().value,
  view.memo().value,
];
const blank = ["", "GENERAL", "", "", "", ""];
const saved = stock("new", "005930", "삼성전자", 3, 50000, null, { accountType: "PENSION" });
const payload = {
  ...searchItem,
  quantity: 1234.5,
  unitPrice: 50000.25,
  purchaseDate: "2026-03-01",
  accountType: "PENSION",
  currency: "KRW",
  memo: "메모",
};
const fillAll = async (view: View) => {
  await fillNewStock(view, "1234.5", "50000.25");
  view.type(view.account(), "PENSION");
  view.type(view.date(), "2026-03-01");
  view.type(view.memo(), "  메모  ");
};

describe("추가", () => {
  it("종목, 수량, 단가 순서로 검증한다", async () => {
    const view = await setup();
    await view.click(view.submit());
    await view.search("삼성");
    await view.click(view.submit());
    await view.click(view.get("button.autocomplete__item"));
    await view.click(view.submit());
    view.type(view.quantity(), ".");
    await view.click(view.submit());
    view.type(view.quantity(), "1");
    await view.click(view.submit());
    view.type(view.price(), "0");
    await view.click(view.submit());

    expect(mocks.alert.mock.calls.map(([message]) => message)).toEqual([
      "종목을 선택해주세요.",
      "종목을 선택해주세요.",
      "수량을 입력해주세요.",
      "수량을 입력해주세요.",
      "매입단가를 입력해주세요.",
      "매입단가를 입력해주세요.",
    ]);
    expect(apiNames()).toEqual(["fetch:search"]);
  });

  it("저장된 구매일이 날짜가 아니면 수량보다 먼저 알린다", async () => {
    const view = await setup({
      stocks: [stock("x", "005930", "삼성전자", 0, 0, "bad-date")],
    });
    await view.click(view.purchaseButton(0, "수정"));
    await view.click(view.submit());

    expect(mocks.alert.mock.calls).toEqual([["구매일을 올바르게 입력해주세요."]]);
    expect(mocks.calls).toEqual([]);
  });

  it("입력을 다듬어 보내고, 폼을 비우고, 그 종목을 선택해 종가를 요청한다", async () => {
    mocks.results.set("createInvestmentStock", () => saved);
    const view = await setup({ stocks: [kakao] });
    await fillAll(view);
    expect([view.quantity().value, view.price().value]).toEqual(["1,234.5", "50,000.25"]);
    mocks.calls.length = 0;
    await view.click(view.submit());

    expect(mocks.calls).toEqual([
      ["createInvestmentStock", payload],
      ["fetch:quotes", ["005930"]],
    ]);
    expect(formValues(view)).toEqual(blank);
    expect(view.rowNames()).toEqual(["삼성전자", "카카오"]);
    expect(view.rows()[0]).toHaveAttribute("aria-pressed", "true");
    expect(view.get(".invest-editor")).not.toBeNull();
  });

  it.each([
    ["응답이 늦으면 자동 갱신도 겹쳐 요청한다", true, 2],
    ["바로 응답하면 한 번만 요청한다", false, 1],
  ])("갱신 기록 없이 첫 종목을 추가할 때 %s", async (_, slow, count) => {
    mocks.results.set("createInvestmentStock", () => saved);
    if (slow) network.quotes = () => deferred().promise;
    const view = await setup({ lastRefresh: null });
    await fillNewStock(view);
    mocks.calls.length = 0;
    await view.click(view.submit());

    expect(mocks.calls.slice(1)).toEqual(Array(count).fill(["fetch:quotes", ["005930"]]));
  });

  it("저장과 종가 요청이 끝날 때까지 버튼을 막고 입력을 남긴다", async () => {
    const save = deferred();
    const prices = deferred();
    mocks.results.set("createInvestmentStock", () => save.promise);
    network.quotes = () => prices.promise;
    const view = await setup();
    await fillNewStock(view);
    await view.click(view.submit());
    expect(view.submit()).toBeDisabled();
    expect(view.submit()).toHaveTextContent("저장 중...");

    save.resolve(saved);
    await tick();
    expect(view.submit()).toBeDisabled();
    expect(view.quantity().value).toBe("3");

    prices.resolve(json({ quotes: [] }));
    await tick();
    expect(view.submit()).toBeEnabled();
    expect(view.submit()).toHaveTextContent("종목 추가");
    expect(formValues(view)).toEqual(blank);
  });

  it.each([
    [new Error("서버 오류"), "서버 오류"],
    [null, "주식 저장 중 오류가 발생했습니다."],
  ])("저장에 실패하면 입력을 남긴다 (%s)", async (error, message) => {
    mocks.results.set("createInvestmentStock", () => Promise.reject(error));
    const view = await setup();
    await fillAll(view);
    mocks.calls.length = 0;
    await view.click(view.submit());

    expect(mocks.alert.mock.calls).toEqual([[message]]);
    expect(formValues(view)).toEqual([
      "삼성전자 (005930)",
      "PENSION",
      "2026-03-01",
      "1,234.5",
      "50,000.25",
      "  메모  ",
    ]);
    expect(apiNames()).toEqual(["createInvestmentStock"]);
    expect(view.submit()).toBeEnabled();
  });

  it("패널을 닫았다 다시 열면 폼을 비운다", async () => {
    const view = await setup();
    await fillNewStock(view);
    await view.click(view.get(".invest-header--actions button:last-child"));
    expect(view.get(".invest-editor")).toBeNull();
    await view.click(view.get(".invest-header--actions button:last-child"));

    expect(formValues(view)).toEqual(blank);
  });
});

describe("수정과 삭제", () => {
  const startEdit = async (view: View) => {
    await view.click(view.purchaseButton(0, "수정"));
  };

  it("기록을 폼에 채우고 같은 id로 저장한다", async () => {
    mocks.results.set("updateInvestmentStock", () => ({ ...samsungIsa, quantity: 1 }));
    const view = await setup({ stocks: holdings });
    await view.click(view.get(".invest-header--actions button:last-child"));
    await startEdit(view);

    expect(view.text(view.get(".invest-editor h3"))).toBe("보유 기록 수정");
    expect(view.submit()).toHaveTextContent("수정 저장");
    expect(view.searchInput()).toHaveAttribute("readonly");
    expect(formValues(view)).toEqual([
      "삼성전자 (005930)",
      "ISA",
      "2026-03-02",
      "10",
      "70,000",
      "장기",
    ]);
    view.type(view.quantity(), "1");
    view.type(view.date(), "");
    await view.click(view.submit());

    expect(mocks.calls).toEqual([
      [
        "updateInvestmentStock",
        "a",
        {
          ...searchItem,
          quantity: 1,
          unitPrice: 70000,
          purchaseDate: null,
          accountType: "ISA",
          currency: "KRW",
          memo: "장기",
        },
      ],
      ["fetch:quotes", ["005930"]],
    ]);
    expect(view.text(view.rows()[0])).toContain("6주");
    expect(view.text(view.get(".invest-editor h3"))).toBe("종목 추가");
    expect(formValues(view)).toEqual(blank);
  });

  it.each([
    [0.123456, "0.123456"],
    [0.0001, "0.0001"],
    [1234.5678, "1,234.5678"],
    [123456789012, "123,456,789,012"],
    [9007199254740991, "9,007,199,254,740,991"],
    [1e-7, "0.0000001"],
    [0.1 + 0.2, "0.30000000000000004"],
    [0.123, "0.123"],
  ])("수량 %s은 손실 없이 채워지고 그대로 저장된다", async (quantity, shown) => {
    const precise = stock("p", "005930", "삼성전자", quantity, 70000, null);
    mocks.results.set("updateInvestmentStock", () => precise);
    const view = await setup({ stocks: [precise] });
    await startEdit(view);
    expect(view.quantity().value).toBe(shown);
    await view.click(view.submit());

    expect(mocks.alert).not.toHaveBeenCalled();
    expect(mocks.calls[0][2]).toMatchObject({ quantity, unitPrice: 70000 });
  });

  it.each([
    [1000.555, "1,000.555"],
    [1234.5678, "1,234.5678"],
    [0.0001, "0.0001"],
    [1e-7, "0.0000001"],
    [0.1 + 0.2, "0.30000000000000004"],
  ])("단가 %s은 손실 없이 채워지고 그대로 저장된다", async (unitPrice, shown) => {
    const precise = stock("p", "005930", "삼성전자", 2, unitPrice, null);
    mocks.results.set("updateInvestmentStock", () => precise);
    const view = await setup({ stocks: [precise] });
    await startEdit(view);
    expect(view.price().value).toBe(shown);
    await view.click(view.submit());

    expect(mocks.alert).not.toHaveBeenCalled();
    expect(mocks.calls[0][2]).toMatchObject({ quantity: 2, unitPrice });
  });

  it("데모 모드에서 손대지 않고 저장하면 저장된 숫자가 유지된다", async () => {
    mocks.appData.isDemoMode = true;
    const precise = stock("p", "005930", "삼성전자", 0.123456, 1234.5678, null);
    window.localStorage.setItem(keys.demoVersion, "1");
    window.localStorage.setItem(keys.stocks("demo"), JSON.stringify([precise]));
    const view = await setup({ storedQuotes: null });
    await startEdit(view);
    await view.click(view.submit());

    expect(mocks.alert).not.toHaveBeenCalled();
    expect(storedJson(keys.stocks("demo"))).toEqual([precise]);
  });

  it("새 종목 추가로 전환하면 폼을 비운다", async () => {
    const view = await setup({ stocks: holdings });
    await startEdit(view);
    await view.click(view.editor().getByRole("button", { name: "새 종목 추가로 전환" }));

    expect(formValues(view)).toEqual(blank);
    expect(view.submit()).toHaveTextContent("종목 추가");
  });

  it("삭제를 취소하면 요청하지 않는다", async () => {
    mocks.confirm.mockResolvedValue(false);
    const view = await setup({ stocks: holdings });
    await view.click(view.purchaseButton(0, "삭제"));

    expect(mocks.confirm.mock.calls).toEqual([["삼성전자 보유 기록을 삭제할까요?"]]);
    expect(mocks.calls).toEqual([]);
    expect(view.purchases()).toHaveLength(2);
  });

  it("삭제 중에는 그 버튼만 막고, 수정 중이던 기록이면 폼을 비운다", async () => {
    const remove = deferred();
    mocks.results.set("deleteInvestmentStock", () => remove.promise);
    const view = await setup({ stocks: holdings });
    await startEdit(view);
    await view.click(view.purchaseButton(0, "삭제"));

    expect(view.purchaseButton(0, "삭제 중")).toBeDisabled();
    expect(view.purchaseButton(1, "삭제")).toBeEnabled();
    remove.resolve(undefined);
    await tick();

    expect(mocks.calls).toEqual([["deleteInvestmentStock", "a"]]);
    expect(view.purchases()).toHaveLength(1);
    expect(formValues(view)).toEqual(blank);
  });

  it("다른 기록을 삭제하면 수정 중인 폼은 남긴다", async () => {
    const view = await setup({ stocks: holdings });
    await startEdit(view);
    await view.click(view.purchaseButton(1, "삭제"));

    expect(view.quantity().value).toBe("10");
    expect(view.submit()).toHaveTextContent("수정 저장");
  });

  it.each([
    [new Error("권한 없음"), "권한 없음"],
    [null, "보유 기록 삭제에 실패했습니다."],
  ])("삭제에 실패하면 기록과 폼을 남긴다 (%s)", async (error, message) => {
    mocks.results.set("deleteInvestmentStock", () => Promise.reject(error));
    const view = await setup({ stocks: holdings });
    await startEdit(view);
    await view.click(view.purchaseButton(0, "삭제"));

    expect(mocks.alert.mock.calls).toEqual([[message]]);
    expect(view.purchases()).toHaveLength(2);
    expect(view.quantity().value).toBe("10");
    expect(view.purchaseButton(0, "삭제")).toBeEnabled();
  });
});

describe("종목 검색", () => {
  const searches = () => mocks.calls.map(([, url]) => url);
  const url = (query: string) => `/api/stocks/search?q=${encodeURIComponent(query)}`;

  it("공백과 기호를 뺀 2글자 미만은 요청하지 않는다", async () => {
    const view = await setup();
    await view.search(" 삼 ");
    await view.search("a-.");

    expect(mocks.calls).toEqual([]);
  });

  it("150ms를 기다린 뒤 정리한 검색어로 요청한다", async () => {
    const view = await setup();
    view.type(view.searchInput(), "S K-하이");
    await tick(149);
    expect(mocks.calls).toEqual([]);
    await tick(1);

    expect(searches()).toEqual([url("sk하이")]);
    expect(view.options()).toEqual(["삼성전자005930 · KOSPI"]);
  });

  it("조합 입력 중에는 요청하지 않는다", async () => {
    const view = await setup();
    fireEvent.compositionStart(view.searchInput());
    await view.search("삼성");
    expect(mocks.calls).toEqual([]);
    fireEvent.compositionEnd(view.searchInput());
    await tick(150);

    expect(searches()).toEqual([url("삼성")]);
  });

  it("결과를 고르면 입력을 잠그고 다시 검색하지 않으며, 지우면 비운다", async () => {
    const view = await setup();
    await view.search("삼성");
    await view.click(view.get("button.autocomplete__item"));
    await tick(150);

    expect(view.searchInput().value).toBe("삼성전자 (005930)");
    expect(view.searchInput()).toHaveAttribute("readonly");
    expect(view.options()).toEqual([]);
    expect(mocks.calls).toHaveLength(1);

    await view.click(view.get(".autocomplete__clear"));
    await tick(150);
    expect(view.searchInput().value).toBe("");
    expect(view.searchInput()).not.toHaveAttribute("readonly");
  });

  it("늦게 온 이전 응답은 중단하고 무시한다", async () => {
    const first = deferred();
    const signals: AbortSignal[] = [];
    network.search = (query, signal) => {
      signals.push(signal);
      return signals.length === 1
        ? first.promise
        : json({ items: [{ ...searchItem, name: "두번째" }] });
    };
    const view = await setup();
    await view.search("첫번");
    expect(view.options()).toEqual(["검색 중..."]);
    await view.search("둘째");
    first.resolve(json({ items: [{ ...searchItem, name: "첫번째" }] }));
    await tick();

    expect(signals.map((signal) => signal.aborted)).toEqual([true, false]);
    expect(view.options()).toEqual(["두번째005930 · KOSPI"]);
  });

  it.each([
    ["응답 오류", () => json({ message: "x" }, false)],
    ["연결 오류", () => Promise.reject(new Error("x"))],
  ])("%s면 결과를 비우고 캐시하지 않는다", async (_, respond) => {
    const view = await setup();
    await view.search("삼성");
    network.search = respond;
    await view.search("카카");
    expect(view.options()).toEqual([]);
    await view.search("카카오");
    await view.search("카카");

    expect(searches()).toEqual([url("삼성"), url("카카"), url("카카오"), url("카카")]);
    expect(mocks.alert).not.toHaveBeenCalled();
  });

  it("같은 검색어는 캐시를 지연 없이 쓴다", async () => {
    const view = await setup();
    await view.search("삼성");
    await view.search("삼");
    expect(view.options()).toEqual([]);
    view.type(view.searchInput(), "삼 성");

    expect(view.options()).toHaveLength(1);
    await tick(150);
    expect(mocks.calls).toHaveLength(1);
  });
});

describe("최근 종가", () => {
  const HOUR = 1000 * 60 * 60;
  const now = new Date(2026, 2, 20, 12, 0, 0).getTime();
  const many = Array.from({ length: 45 }, (_, index) =>
    stock(`s${index}`, `S${index}`, `종목${index}`, 1, 100, null),
  );
  const symbols = many.map((item) => item.symbol);

  it("12시간이 안 지났으면 자동 요청하지 않는다", async () => {
    await setup({ stocks: holdings, lastRefresh: now - 12 * HOUR + 1, keepCalls: true });

    expect(apiNames()).not.toContain("fetch:quotes");
  });

  it.each([now - 12 * HOUR, null])("12시간이 지났으면 한 번만 요청한다 (%s)", async (last) => {
    await setup({ stocks: holdings, lastRefresh: last, keepCalls: true });
    await tick(1000);

    expect(mocks.calls.slice(2)).toEqual([["fetch:quotes", ["005930", "035720", "247540"]]]);
    expect(window.localStorage.getItem(keys.refresh())).toBe(String(now));
  });

  it("버튼을 누르면 20개씩 차례로 요청하고 결과를 저장한다", async () => {
    const first = deferred();
    const defaultQuotes = network.quotes;
    network.quotes = (batch) => (batch[0] === "S0" ? first.promise : defaultQuotes(batch));
    const view = await setup({ stocks: many, storedQuotes: null });
    await view.click(view.refreshButton());
    expect(view.refreshButton()).toBeDisabled();
    expect(view.refreshButton()).toHaveTextContent("업데이트 중");
    expect(mocks.calls).toHaveLength(1);

    first.resolve(json({ quotes: [], failures: [{ symbol: "S0", message: "x" }] }));
    await tick(1000);

    expect(mocks.calls).toEqual([
      ["fetch:quotes", symbols.slice(0, 20)],
      ["fetch:quotes", symbols.slice(20, 40)],
      ["fetch:quotes", symbols.slice(40)],
    ]);
    expect(view.notice()).toBe("1개 종목은 최근 종가를 불러오지 못했습니다.");
    expect(Object.keys(JSON.parse(window.localStorage.getItem(keys.quotes())!))).toHaveLength(25);
    expect(window.localStorage.getItem(keys.refresh())).toBe(String(now));
    expect(view.refreshButton()).toBeEnabled();
    expect(view.refreshButton()).toHaveTextContent("최근 종가 업데이트");
  });

  it("성공하면 기존 종가에 합치고 안내를 지운다", async () => {
    network.quotes = () => json({ failures: [{ symbol: "005930", message: "x" }] });
    const view = await setup({ stocks: holdings });
    await view.click(view.refreshButton());
    expect(view.notice()).not.toBe("");

    network.quotes = () =>
      json({
        quotes: [
          {
            symbol: "005930",
            currentPrice: 80000,
            dailyChange: 0,
            dailyChangeRate: 0,
            updatedAt: new Date().toISOString(),
          },
        ],
      });
    await view.click(view.refreshButton());

    expect(view.notice()).toBe("");
    expect(view.summary()[0][1]).toBe("1,640,000원");
    expect(JSON.parse(window.localStorage.getItem(keys.quotes())!)["035720"].currentPrice).toBe(
      45000,
    );
  });

  it.each([
    [() => json({ message: "한도 초과" }, false), "한도 초과"],
    [() => json({}, false), "최근 종가 업데이트에 실패했습니다."],
    [() => Promise.reject("x"), "최근 종가 업데이트 중 오류가 발생했습니다."],
  ])("전체 실패이고 기존 값이 없으면 알린다 (%#)", async (respond, message) => {
    network.quotes = respond;
    const view = await setup({ stocks: holdings, storedQuotes: null, lastRefresh: null });

    expect(mocks.alert.mock.calls).toEqual([[message]]);
    expect(view.notice()).toBe(message);
    expect(window.localStorage.getItem(keys.refresh())).toBeNull();
    expect(window.localStorage.getItem(keys.quotes())).toBeNull();
  });

  it("전체 실패여도 기존 값이 있으면 알림 없이 안내한다", async () => {
    network.quotes = () => json({}, false);
    const view = await setup({ stocks: holdings, lastRefresh: null });

    expect(mocks.alert).not.toHaveBeenCalled();
    expect(view.notice()).toBe(
      "최근 종가를 새로 불러오지 못해 마지막 조회 값을 표시하고 있습니다.",
    );
    expect(view.summary()[0][1]).toBe("1,555,000원");
  });

  it("뒤 묶음이 실패하면 앞 묶음 결과도 반영하지 않는다", async () => {
    const defaultQuotes = network.quotes;
    network.quotes = (batch) => (batch[0] === "S20" ? json({}, false) : defaultQuotes(batch));
    const view = await setup({ stocks: many, storedQuotes: null });
    await view.click(view.refreshButton());

    expect(mocks.calls).toHaveLength(2);
    expect(window.localStorage.getItem(keys.quotes())).toBeNull();
  });
});
