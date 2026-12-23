import { act, cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import type { InvestmentStock, StockQuote, StockSearchItem } from "@/types/stock";

// 투자 화면 테스트의 공용 틀. 페이지의 기본 export만 렌더하고 API 모듈과 fetch를 가짜로 둔다.
const mocks = vi.hoisted(() => {
  const calls: unknown[][] = [];
  const results = new Map<string, (...args: never[]) => unknown>();
  const api = (name: string) => async (...args: unknown[]) => {
    calls.push([name, ...args]);
    return (results.get(name) as ((...values: unknown[]) => unknown) | undefined)?.(...args);
  };

  return {
    calls,
    results,
    api,
    alert: vi.fn(),
    confirm: vi.fn(),
    fetch: vi.fn(),
    appData: {
      displayName: "테스트",
      displayEmail: "test@example.com",
      isDemoMode: false,
      isAuthResolved: true,
    },
  };
});

export { mocks };

vi.mock("@/app/providers", () => ({ useAppData: () => mocks.appData }));
vi.mock("@/components/app-alert/AppAlertProvider", () => {
  const value = { alert: mocks.alert, confirm: mocks.confirm };
  return { useAppAlert: () => value };
});
vi.mock("@/components/common/SideMenu", () => ({ default: () => null }));
vi.mock("@/components/loading/Loading", () => ({
  default: ({ message, variant }: { message: string; variant: string }) => (
    <p data-loading={variant}>{message}</p>
  ),
}));
vi.mock("@/lib/api/investments", () => ({
  createInvestmentStock: mocks.api("createInvestmentStock"),
  createInvestmentStocks: mocks.api("createInvestmentStocks"),
  deleteInvestmentStock: mocks.api("deleteInvestmentStock"),
  getInvestmentAccountLimits: mocks.api("getInvestmentAccountLimits"),
  getInvestmentStocks: mocks.api("getInvestmentStocks"),
  updateInvestmentStock: mocks.api("updateInvestmentStock"),
  upsertInvestmentAccountLimit: mocks.api("upsertInvestmentAccountLimit"),
}));

export const NOW = new Date(2026, 2, 20, 12, 0, 0);
export const OWNER = "test@example.com";
export const keys = {
  stocks: (owner = OWNER) => `money-book:stock-holdings:${owner}`,
  quotes: (owner = OWNER) => `money-book:stock-quotes:${owner}`,
  limits: (owner = OWNER, year = 2026) => `money-book:investment-account-limits:${owner}:${year}`,
  refresh: (owner = OWNER) => `money-book-stock-last-refresh:${owner}`,
  legacySkip: (owner = OWNER) => `money-book:stock-holdings-legacy-skip:${owner}`,
  legacyPending: (owner = OWNER) => `money-book:stock-holdings-legacy-pending:${owner}`,
  demoVersion: "money-book:demo-stock-holdings-version",
};
export const storedJson = (key: string) => JSON.parse(window.localStorage.getItem(key) ?? "null");

export const stock = (
  id: string,
  symbol: string,
  name: string,
  quantity: number,
  unitPrice: number,
  purchaseDate: string | null,
  extra: Partial<InvestmentStock> = {},
): InvestmentStock => ({
  id,
  symbol,
  name,
  market: "KOSPI",
  quantity,
  unitPrice,
  purchaseDate,
  createdAt: "2026-01-01T00:00:00.000Z",
  accountType: "GENERAL",
  currency: "KRW",
  memo: "",
  ...extra,
});

export const samsungIsa = stock("a", "005930", "삼성전자", 10, 70000, "2026-03-02", {
  accountType: "ISA",
  memo: "장기",
});
export const samsungIsaOld = stock("b", "005930", "삼성전자", 5, 60000, "2025-11-10", {
  accountType: "ISA",
});
export const samsungGeneral = stock("c", "005930", "삼성전자", 2, 80000, null);
export const kakao = stock("d", "035720", "카카오", 4, 50000, "2026-02-01");
export const eco = stock("e", "247540", "에코프로비엠", 1, 100000, "2026-01-15", {
  market: "KOSDAQ",
  accountType: "PENSION",
});
export const unquoted = stock("f", "000660", "가나다", 3, 10000, null);
export const holdings = [samsungIsa, samsungIsaOld, samsungGeneral, kakao, eco];

export const quote = (
  symbol: string,
  currentPrice: number,
  dailyChange: number,
  dailyChangeRate: number,
  extra: Partial<StockQuote> = {},
): StockQuote => ({
  symbol,
  currentPrice,
  dailyChange,
  dailyChangeRate,
  baseDate: "20260319",
  updatedAt: new Date(2026, 2, 20, 9, 5).toISOString(),
  ...extra,
});

export const quotes = {
  "005930": quote("005930", 75000, 1000, 1.35),
  "035720": quote("035720", 45000, -500, -1.1),
  "247540": quote("247540", 100000, 0, 0),
};

export const searchItem: StockSearchItem = { symbol: "005930", name: "삼성전자", market: "KOSPI" };

export const json = (body: unknown, ok = true) => ({ ok, json: async () => body });

export const deferred = <T = unknown,>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};

// fetch 응답기. 기본값은 요청한 종목의 종가를 돌려주고, 그 밖의 주소는 거부한다.
export const network = {
  quotes: (symbols: string[]): unknown =>
    json({ quotes: symbols.map((symbol) => quote(symbol, 1000, 10, 1)), failures: [] }),
  search: (query: string, signal: AbortSignal): unknown =>
    json({ items: [searchItem], message: `${query}:${signal.aborted}` }),
};
const defaultNetwork = { ...network };

export const fetchLog = () => mocks.calls.filter(([name]) => String(name).startsWith("fetch:"));
export const apiNames = () => mocks.calls.map(([name]) => name);

export const installHarness = () => {
  beforeEach(() => {
    // 검색 결과 캐시는 모듈 전역이라 테스트마다 페이지 모듈을 새로 불러온다.
    vi.resetModules();
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    vi.setSystemTime(NOW);
    window.localStorage.clear();
    mocks.calls.length = 0;
    mocks.results.clear();
    mocks.alert.mockReset();
    mocks.confirm.mockReset().mockResolvedValue(true);
    Object.assign(mocks.appData, {
      displayEmail: OWNER,
      isDemoMode: false,
      isAuthResolved: true,
    });
    Object.assign(network, defaultNetwork);
    mocks.results.set("getInvestmentStocks", () => []);
    mocks.results.set("getInvestmentAccountLimits", () => ({ ISA: 0, PENSION: 0 }));
    mocks.fetch.mockReset().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === "/api/stocks/quotes") {
        const { symbols } = JSON.parse(String(init?.body)) as { symbols: string[] };
        mocks.calls.push(["fetch:quotes", symbols]);
        return network.quotes(symbols);
      }
      if (url.startsWith("/api/stocks/search?q=")) {
        mocks.calls.push(["fetch:search", url]);
        return network.search(url.split("=")[1], init!.signal!);
      }
      throw new Error(`허용하지 않은 요청: ${url}`);
    });
    vi.stubGlobal("fetch", mocks.fetch);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
};

export const tick = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

type SetupOptions = {
  stocks?: InvestmentStock[];
  limits?: { ISA: number; PENSION: number };
  storedQuotes?: Record<string, StockQuote> | null;
  // 마지막 자동 갱신 시각. null이면 기록이 없는 상태.
  lastRefresh?: number | null;
  keepCalls?: boolean;
};

export const setup = async ({
  stocks,
  limits,
  storedQuotes = quotes,
  lastRefresh = NOW.getTime(),
  keepCalls = false,
}: SetupOptions = {}) => {
  if (stocks) mocks.results.set("getInvestmentStocks", () => stocks);
  if (limits) mocks.results.set("getInvestmentAccountLimits", () => ({ ...limits }));
  const owner = mocks.appData.isDemoMode ? "demo" : mocks.appData.displayEmail || "local";
  if (storedQuotes) {
    window.localStorage.setItem(keys.quotes(owner), JSON.stringify(storedQuotes));
  }
  if (lastRefresh !== null) {
    window.localStorage.setItem(keys.refresh(owner), String(lastRefresh));
  }

  const { default: InvestPage } = await import("./page");
  const view = render(<InvestPage />);
  await tick();
  if (!keepCalls) mocks.calls.length = 0;

  return { ...view, ...screenOf(view.container), rerenderPage: () => view.rerender(<InvestPage />) };
};

export const screenOf = (container: HTMLElement) => {
  const get = <T extends Element = HTMLElement>(selector: string) =>
    container.querySelector(selector) as T;
  const all = (selector: string) => [...container.querySelectorAll<HTMLElement>(selector)];
  const text = (element: Element | null | undefined) => element?.textContent ?? "";
  const editor = () => within(get(".invest-editor"));
  const field = (label: RegExp) => editor().getByLabelText(label) as HTMLInputElement;
  const rows = () => all(".invest-holdings--table tbody tr");
  const click = async (element: Element) => {
    fireEvent.click(element);
    await tick();
  };
  const type = (element: Element, value: string) =>
    fireEvent.change(element, { target: { value } });

  return {
    get,
    all,
    text,
    click,
    type,
    editor,
    rows,
    rowNames: () => rows().map((row) => text(row.querySelector("td .label--lg"))),
    purchases: () => all(".invest-detail--purchase-copy").map((item) => [...item.children].map(text)),
    purchaseButton: (index: number, name: string) =>
      within(all(".invest-detail--purchase")[index]).getByRole("button", {
        name,
      }) as HTMLButtonElement,
    summary: () => all(".invest-summary > *").map((card) => [...card.children].map(text)),
    notice: () => text(get(".invest-section--notice")),
    searchInput: () => get<HTMLInputElement>("#stock-search-input"),
    quantity: () => field(/^수량/),
    price: () => field(/평균 매입단가/),
    date: () => field(/구매일/),
    memo: () => field(/^메모/),
    account: () => field(/계좌 구분/),
    submit: () => get<HTMLButtonElement>(".main-overview--submit"),
    refreshButton: () => get<HTMLButtonElement>(".refresh-btn"),
    limitCards: () => all(".invest-limit-card"),
    limitInput: (index: number) => all(".invest-limit-card input")[index] as HTMLInputElement,
    search: async (query: string) => {
      type(get("#stock-search-input"), query);
      await tick(150);
    },
    options: () => all(".autocomplete__item").map(text),
  };
};

// 검색 → 선택 → 수량·단가 입력까지 마친다.
export const fillNewStock = async (
  screen: ReturnType<typeof screenOf>,
  quantity = "3",
  price = "50000",
) => {
  await screen.search("삼성");
  await screen.click(screen.get("button.autocomplete__item"));
  screen.type(screen.quantity(), quantity);
  screen.type(screen.price(), price);
};
