import { describe, expect, it, vi } from "vitest";
import {
  NOW,
  apiNames,
  fillNewStock,
  holdings,
  installHarness,
  json,
  network,
  kakao,
  keys,
  deferred,
  mocks,
  quotes,
  samsungIsa,
  setup,
  stock,
  storedJson,
  tick,
} from "./investPageHarness";

installHarness();

const EMPTY = "등록된 주식이 없습니다. 종목을 추가해 투자 현황을 확인해보세요.";
const IMPORT_FAILED =
  "이 브라우저에 남아 있던 옛 투자 기록을 옮기지 못했어요. 기록은 그대로 있고 다음에 자동으로 다시 옮기니, 직접 다시 입력하지 않아도 돼요.";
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
      [
        "createInvestmentStocks",
        [{ ...legacy(kakao), accountType: "GENERAL", memo: "", id: expect.any(String) }],
      ],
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

  it("종목 이전에 실패하면 종목 기록을 남기고 알리되 한도는 이전한다", async () => {
    storeLegacy();
    window.localStorage.setItem(keys.limits(), JSON.stringify({ ISA: 100, PENSION: 0 }));
    mocks.results.set("createInvestmentStocks", () => Promise.reject(new Error("이전 실패")));
    await setup({ keepCalls: true });

    expect(mocks.alert.mock.calls).toEqual([[IMPORT_FAILED]]);
    expect(storedJson(keys.stocks())).toHaveLength(3);
    expect(window.localStorage.getItem(keys.limits())).toBeNull();
    expect(mocks.calls.slice(3)).toEqual([["upsertInvestmentAccountLimit", 2026, "ISA", 100]]);
  });

  it("한도 이전에 실패하면 기록을 남기고 성공한 한도와 조회한 종목을 표시한다", async () => {
    window.localStorage.setItem(keys.limits(), JSON.stringify({ ISA: 100, PENSION: 200 }));
    mocks.results.set("upsertInvestmentAccountLimit", (...args: never[]) =>
      (args[1] as string) === "PENSION" ? Promise.reject(new Error("한도 실패")) : undefined,
    );
    const view = await setup({ stocks: holdings });

    expect(mocks.alert.mock.calls).toEqual([["한도 실패"]]);
    expect(storedJson(keys.limits())).toEqual({ ISA: 100, PENSION: 200 });
    expect(view.rowNames()).toEqual(["삼성전자", "삼성전자", "카카오", "에코프로비엠"]);
    expect(view.limitInput(0).value).toBe("100");
    expect(view.limitInput(1).value).toBe("");
  });
});

describe("옛 브라우저 기록 이전 재시도", () => {
  type Row = typeof kakao;
  const oldA = stock("old-1", "035720", "카카오", 4, 50000, "2026-02-01");
  // 옛 기록의 id가 겹쳐도 기록마다 다른 DB id를 받아야 한다.
  const oldB = stock("old-1", "000660", "가나다", 3, 10000, "2026-01-10");
  const storeLegacy = (items: Row[] = [oldA, oldB], owner?: string) =>
    window.localStorage.setItem(keys.stocks(owner), JSON.stringify(items));
  const raw = () => window.localStorage.getItem(keys.stocks());
  const pending = () => window.localStorage.getItem(keys.legacyPending());
  const pendingIds = () =>
    (storedJson(keys.legacyPending()) as { id: string }[]).map((item) => item.id);

  // id가 겹치는 행은 건너뛰고 새로 들어간 행만 돌려주는 DB.
  const fakeDb = (initial: Row[] = []) => {
    const db = { rows: [...initial], sent: [] as string[][], fail: "" as "" | "before" | "after" };
    mocks.results.set("getInvestmentStocks", () => [...db.rows]);
    mocks.results.set("createInvestmentStock", (payload: never) => {
      const row = { ...(payload as Row), id: "added", createdAt: "2026-03-20T00:00:00.000Z" };
      db.rows.unshift(row);
      return row;
    });
    mocks.results.set("createInvestmentStocks", async (payloads: never) => {
      const items = payloads as Row[];
      db.sent.push(items.map((item) => item.id));
      if (db.fail === "before") throw new Error("이전 실패");
      const created = items
        .filter((item) => !db.rows.some((row) => row.id === item.id))
        .map((item) => ({ ...item, createdAt: "2026-03-20T00:00:00.000Z" }));
      db.rows.push(...created);
      if (db.fail === "after") throw new Error("응답 유실");
      return created;
    });
    return db;
  };
  const expectDone = () => {
    expect(raw()).toBeNull();
    expect(pending()).toBeNull();
  };
  const spyStorage = (method: "setItem" | "removeItem", blocked: string) => {
    const original = Storage.prototype[method] as (...args: string[]) => void;
    return vi.spyOn(Storage.prototype, method).mockImplementation(function (
      this: Storage,
      ...args: string[]
    ) {
      if (args[0] === blocked) throw new DOMException("막힘", "QuotaExceededError");
      original.apply(this, args);
    });
  };

  it("보내기 전에 새 id를 저장하고 그 id로 보낸다", async () => {
    storeLegacy();
    const db = fakeDb();
    const insert = mocks.results.get("createInvestmentStocks")!;
    let saved: string[] = [];
    mocks.results.set("createInvestmentStocks", (payloads: never) => {
      saved = pendingIds();
      return insert(payloads);
    });
    await setup({ keepCalls: true });

    expect(saved).toEqual(db.sent[0]);
    expect(new Set(saved).size).toBe(2);
    expect(apiNames()).toEqual([
      "getInvestmentStocks",
      "getInvestmentAccountLimits",
      "createInvestmentStocks",
    ]);
    expectDone();
  });

  it("실패한 뒤 종목을 추가해도 다음 방문에 같은 id로 옮겨 모두 보여준다", async () => {
    storeLegacy([oldA]);
    const db = fakeDb();
    db.fail = "before";
    const view = await setup({ storedQuotes: null });
    expect(mocks.alert.mock.calls).toEqual([[IMPORT_FAILED]]);
    await fillNewStock(view);
    await view.click(view.submit());
    view.unmount();

    db.fail = "";
    mocks.alert.mockClear();
    const again = await setup({ keepCalls: true });

    expect(db.sent).toHaveLength(2);
    expect(db.sent[1]).toEqual(db.sent[0]);
    expect(again.rowNames()).toEqual(expect.arrayContaining(["삼성전자", "카카오"]));
    expect(again.rowNames()).toHaveLength(2);
    expect(apiNames().filter((name) => name === "getInvestmentStocks")).toHaveLength(2);
    expect(window.localStorage.getItem(keys.legacySkip())).toBeNull();
    expect(mocks.alert).not.toHaveBeenCalled();
    expectDone();
  });

  it.each([
    ["모두 남아 있으면", 2],
    ["일부를 지웠으면", 1],
  ])("저장되고 응답만 잃은 뒤 옮긴 행이 %s 다시 넣지 않고 키를 지운다", async (_, kept) => {
    storeLegacy();
    const db = fakeDb();
    db.fail = "after";
    const view = await setup();
    expect(mocks.alert.mock.calls).toEqual([[IMPORT_FAILED]]);
    view.unmount();

    db.fail = "";
    db.rows = db.rows.slice(0, kept);
    const again = await setup({ keepCalls: true });

    expect(apiNames()).not.toContain("createInvestmentStocks");
    expect(again.rows()).toHaveLength(kept);
    expect(db.rows).toHaveLength(kept);
    expectDone();
  });

  it("거듭 실패해도 같은 id를 쓰고 기록을 남긴다", async () => {
    storeLegacy();
    const original = raw();
    const db = fakeDb();
    db.fail = "before";
    (await setup()).unmount();
    (await setup()).unmount();
    db.rows = [samsungIsa];
    await setup();

    expect(db.sent).toHaveLength(3);
    expect(db.sent[1]).toEqual(db.sent[0]);
    expect(db.sent[2]).toEqual(db.sent[0]);
    expect(pendingIds()).toEqual(db.sent[0]);
    expect(raw()).toBe(original);
    expect(window.localStorage.getItem(keys.legacySkip())).toBeNull();
    expect(mocks.alert.mock.calls).toEqual([[IMPORT_FAILED], [IMPORT_FAILED], [IMPORT_FAILED]]);
  });

  it("옮기지 않기로 한 표시가 있으면 대기 표시가 있어도 옮기지 않는다", async () => {
    storeLegacy();
    const db = fakeDb();
    db.fail = "before";
    (await setup()).unmount();
    window.localStorage.setItem(keys.legacySkip(), "1");
    db.fail = "";

    await setup();
    db.rows = [samsungIsa];
    await setup();

    expect(db.sent).toHaveLength(1);
    expect(raw()).not.toBeNull();
  });

  const uuid = "00000000-0000-4000-8000-000000000001";
  const uuid2 = "00000000-0000-4000-8000-000000000002";
  it.each([
    ["깨진 JSON", "{깨짐"],
    ["배열이 아님", JSON.stringify({ "old-1": uuid })],
    ["개수가 다름", JSON.stringify([{ legacyId: "old-1", id: uuid }])],
    [
      "옛 id가 다름",
      JSON.stringify([
        { legacyId: "old-1", id: uuid },
        { legacyId: "other", id: uuid2 },
      ]),
    ],
    [
      "uuid가 아님",
      JSON.stringify([
        { legacyId: "old-1", id: uuid },
        { legacyId: "old-1", id: "x" },
      ]),
    ],
    [
      "id가 겹침",
      JSON.stringify([
        { legacyId: "old-1", id: uuid },
        { legacyId: "old-1", id: uuid },
      ]),
    ],
  ])("대기 표시가 %s: DB가 비었으면 새 id로 옮긴다", async (_, stored) => {
    storeLegacy();
    window.localStorage.setItem(keys.legacyPending(), stored);
    const db = fakeDb();
    await setup();

    expect(new Set(db.sent[0]).size).toBe(2);
    expect(db.sent[0]).not.toContain(uuid);
    expect(mocks.alert).not.toHaveBeenCalled();
    expectDone();
  });

  it.each([
    ["깨진 JSON", "{깨짐"],
    ["맞지 않는 값", JSON.stringify([{ legacyId: "old-1", id: uuid }])],
  ])("대기 표시가 %s: DB에 기록이 있으면 옮기지 않는다", async (_, stored) => {
    storeLegacy();
    window.localStorage.setItem(keys.legacyPending(), stored);
    const db = fakeDb([samsungIsa]);
    await setup();

    expect(db.sent).toEqual([]);
    expect(raw()).not.toBeNull();
    expect(window.localStorage.getItem(keys.legacySkip())).not.toBeNull();
    expect(mocks.alert).not.toHaveBeenCalled();
  });

  it("대기 표시를 저장하지 못해도 DB가 비었으면 옮긴다", async () => {
    storeLegacy();
    const db = fakeDb();
    const spy = spyStorage("setItem", keys.legacyPending());
    const view = await setup();

    expect(spy).toHaveBeenCalledWith(keys.legacyPending(), expect.any(String));
    expect(db.sent).toHaveLength(1);
    expect(view.rows()).toHaveLength(2);
    expect(mocks.alert).not.toHaveBeenCalled();
    expect(raw()).toBeNull();
    spy.mockRestore();
  });

  it("옛 기록 키를 지우지 못하면 대기 표시를 남기고 실패로 알리지 않는다", async () => {
    storeLegacy();
    const db = fakeDb();
    const spy = spyStorage("removeItem", keys.stocks());
    (await setup()).unmount();
    await setup();

    expect(db.sent).toHaveLength(1);
    expect(pendingIds()).toEqual(db.sent[0]);
    expect(mocks.alert).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("대기 표시를 지우지 못해도 실패로 알리지 않는다", async () => {
    storeLegacy();
    fakeDb();
    const spy = spyStorage("removeItem", keys.legacyPending());
    const view = await setup();

    expect(raw()).toBeNull();
    expect(view.rows()).toHaveLength(2);
    expect(mocks.alert).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("다른 사용자의 대기 표시와 옛 기록은 쓰지 않는다", async () => {
    storeLegacy([oldA], "other@example.com");
    const other = JSON.stringify([{ legacyId: "old-1", id: uuid }]);
    window.localStorage.setItem(keys.legacyPending("other@example.com"), other);
    storeLegacy([oldA]);
    const db = fakeDb([samsungIsa]);
    await setup();

    expect(db.sent).toEqual([]);
    expect(window.localStorage.getItem(keys.legacyPending("other@example.com"))).toBe(other);
    expect(window.localStorage.getItem(keys.stocks("other@example.com"))).not.toBeNull();
  });

  it("조회 중에 화면을 벗어나면 종목도 한도도 옮기지 않는다", async () => {
    storeLegacy();
    window.localStorage.setItem(keys.limits(), JSON.stringify({ ISA: 100, PENSION: 0 }));
    const request = deferred<Row[]>();
    mocks.results.set("getInvestmentStocks", () => request.promise);
    const view = await setup({ keepCalls: true });
    view.unmount();
    request.resolve([]);
    await tick();

    expect(apiNames()).toEqual(["getInvestmentStocks", "getInvestmentAccountLimits"]);
    expect(raw()).not.toBeNull();
    expect(pending()).toBeNull();
    expect(storedJson(keys.limits())).toEqual({ ISA: 100, PENSION: 0 });
  });

  it("종목을 옮기는 중에 화면을 벗어나면 한도는 옮기지 않는다", async () => {
    storeLegacy([oldA]);
    window.localStorage.setItem(keys.limits(), JSON.stringify({ ISA: 100, PENSION: 0 }));
    const request = deferred<Row[]>();
    mocks.results.set("createInvestmentStocks", () => request.promise);
    const view = await setup({ keepCalls: true });
    view.unmount();
    request.resolve([oldA]);
    await tick();

    expect(apiNames()).not.toContain("upsertInvestmentAccountLimit");
    expect(storedJson(keys.limits())).toEqual({ ISA: 100, PENSION: 0 });
    expect(raw()).toBeNull();
  });

  it("일부만 새로 들어가면 다시 조회해 보여준다", async () => {
    storeLegacy();
    let reads = 0;
    mocks.results.set("getInvestmentStocks", () => (reads++ ? [kakao, samsungIsa] : []));
    mocks.results.set("createInvestmentStocks", () => [kakao]);
    const view = await setup({ keepCalls: true });

    expect(reads).toBe(2);
    expect(view.rowNames()).toEqual(expect.arrayContaining(["카카오", "삼성전자"]));
    expect(mocks.alert).not.toHaveBeenCalled();
    expectDone();
  });

  it("옮긴 뒤 다시 조회만 실패하면 옮긴 행과 앞서 조회한 행을 보여준다", async () => {
    storeLegacy([oldA]);
    const db = fakeDb();
    db.fail = "before";
    (await setup()).unmount();
    db.fail = "";
    mocks.alert.mockClear();
    let reads = 0;
    mocks.results.set("getInvestmentStocks", () =>
      reads++ ? Promise.reject(new Error("조회 실패")) : [samsungIsa],
    );
    const view = await setup();

    expect(view.rowNames()).toEqual(expect.arrayContaining(["카카오", "삼성전자"]));
    expect(view.rows()).toHaveLength(2);
    expect(mocks.alert).not.toHaveBeenCalled();
    expectDone();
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

describe("자동 종가 갱신 중 표시", () => {
  const prices = () => {
    const pending = deferred();
    network.quotes = () => pending.promise;
    return pending;
  };

  it.each([
    ["성공", true],
    ["실패", false],
  ])("자동 요청 중에는 업데이트 중을 보이고 %s하면 되돌린다", async (_, ok) => {
    const pending = prices();
    const view = await setup({ stocks: holdings, lastRefresh: null, keepCalls: true });

    expect(view.refreshButton()).toHaveTextContent("업데이트 중");
    expect(view.refreshButton()).toBeDisabled();

    pending.resolve(json({ quotes: [] }, ok));
    await tick(1000);

    expect(view.refreshButton()).toHaveTextContent("최근 종가 업데이트");
    expect(view.refreshButton()).toBeEnabled();
  });

  it("계정을 바꾸면 새 계정을 불러온 뒤에 업데이트 중이 된다", async () => {
    const view = await setup({ stocks: holdings });
    const load = deferred();
    mocks.results.set("getInvestmentStocks", () => load.promise);
    const pending = prices();
    mocks.appData.displayEmail = "other@example.com";
    view.rerenderPage();
    await tick();
    expect(view.refreshButton()).not.toHaveTextContent("업데이트 중");

    load.resolve([kakao]);
    await tick();
    expect(view.refreshButton()).toHaveTextContent("업데이트 중");

    pending.resolve(json({ quotes: [] }));
    await tick();
    expect(view.refreshButton()).not.toHaveTextContent("업데이트 중");
  });
});
