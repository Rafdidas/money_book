import type { InvestmentAccountLimits, InvestmentStock, StockQuote } from "@/types/stock";
import { formatDate } from "@/utils/date";

const stockAutoRefreshKeyPrefix = "money-book-stock-last-refresh";
const stockHoldingsStoragePrefix = "money-book:stock-holdings";
const stockQuotesStoragePrefix = "money-book:stock-quotes";
const investmentAccountLimitsStoragePrefix = "money-book:investment-account-limits";
const legacyStockImportSkipStoragePrefix = "money-book:stock-holdings-legacy-skip";
const legacyStockImportPendingStoragePrefix = "money-book:stock-holdings-legacy-pending";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const currentDemoStockHoldingsVersion = "1";

export const getStockAutoRefreshKey = (ownerKey: string) =>
  `${stockAutoRefreshKeyPrefix}:${ownerKey || "local"}`;
export const shouldRefreshStockQuotes = (ownerKey: string) => {
  if (typeof window === "undefined") return false;
  const lastRefresh = Number(window.localStorage.getItem(getStockAutoRefreshKey(ownerKey)) || 0);
  if (!lastRefresh) return true;
  return Date.now() - lastRefresh >= 1000 * 60 * 60 * 12;
};

export const getStockHoldingsStorageKey = (ownerKey: string) =>
  `${stockHoldingsStoragePrefix}:${ownerKey || "local"}`;
export const readStoredInvestmentStocks = (ownerKey: string): InvestmentStock[] => {
  if (typeof window === "undefined") return [];

  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(getStockHoldingsStorageKey(ownerKey)) || "[]",
    ) as Partial<InvestmentStock>[];

    return parsed.flatMap((item) => {
      if (
        typeof item.id !== "string" ||
        typeof item.createdAt !== "string" ||
        typeof item.symbol !== "string" ||
        typeof item.name !== "string" ||
        typeof item.market !== "string" ||
        typeof item.quantity !== "number" ||
        typeof item.unitPrice !== "number" ||
        (item.purchaseDate !== null && typeof item.purchaseDate !== "string")
      ) {
        return [];
      }

      return [{
        ...item,
        accountType: item.accountType ?? "GENERAL",
        currency: "KRW",
        memo: typeof item.memo === "string" ? item.memo : "",
      } as InvestmentStock];
    });
  } catch {
    return [];
  }
};

export const writeStoredInvestmentStocks = (ownerKey: string, stocks: InvestmentStock[]) => {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(getStockHoldingsStorageKey(ownerKey), JSON.stringify(stocks));
};

const getLegacyStockImportSkipKey = (ownerKey: string) =>
  `${legacyStockImportSkipStoragePrefix}:${ownerKey || "local"}`;

// 표시가 있으면 이 브라우저의 옛 보유 기록을 DB로 올리지 않는다. 옛 기록 자체는 남겨 둔다.
export const isLegacyStockImportSkipped = (ownerKey: string) => {
  if (typeof window === "undefined") return false;

  try {
    return window.localStorage.getItem(getLegacyStockImportSkipKey(ownerKey)) !== null;
  } catch {
    return false;
  }
};

export const skipLegacyStockImport = (ownerKey: string) => {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(getLegacyStockImportSkipKey(ownerKey), "1");
  } catch {
    // 저장이 막혀도 불러오기는 계속한다. 다음에 불러올 때 다시 남긴다.
  }
};

const getLegacyStockImportPendingKey = (ownerKey: string) =>
  `${legacyStockImportPendingStoragePrefix}:${ownerKey || "local"}`;

// 옛 기록을 올릴 때 쓴 DB id. 옛 기록 순서대로 저장하며, 지금 기록과 맞지 않으면 null이다.
export const readLegacyStockImportIds = (
  ownerKey: string,
  legacyStocks: InvestmentStock[],
): string[] | null => {
  if (typeof window === "undefined") return null;

  try {
    const stored = JSON.parse(
      window.localStorage.getItem(getLegacyStockImportPendingKey(ownerKey)) || "null",
    ) as { legacyId?: unknown; id?: unknown }[] | null;
    if (!Array.isArray(stored) || stored.length !== legacyStocks.length) return null;

    const ids = stored.flatMap((item, index) =>
      item?.legacyId === legacyStocks[index].id &&
      typeof item.id === "string" &&
      uuidPattern.test(item.id)
        ? [item.id]
        : [],
    );
    return new Set(ids).size === legacyStocks.length ? ids : null;
  } catch {
    return null;
  }
};

export const writeLegacyStockImportIds = (
  ownerKey: string,
  legacyStocks: InvestmentStock[],
  ids: string[],
) => {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(
      getLegacyStockImportPendingKey(ownerKey),
      JSON.stringify(legacyStocks.map((stock, index) => ({ legacyId: stock.id, id: ids[index] }))),
    );
  } catch {
    // 저장이 막혀도 이전은 시도한다. 실패하면 DB에 기록이 생긴 뒤에는 다시 올리지 않는다.
  }
};

export const removeImportedLegacyStocks = (ownerKey: string) => {
  if (typeof window === "undefined") return;

  try {
    // 옛 기록을 먼저 지운다. 지우지 못하면 id가 남아 있어야 중복 저장을 막을 수 있다.
    window.localStorage.removeItem(getStockHoldingsStorageKey(ownerKey));
    window.localStorage.removeItem(getLegacyStockImportPendingKey(ownerKey));
  } catch {
    // 이전은 이미 끝났으므로 실패로 알리지 않는다. 다음에 불러올 때 다시 지운다.
  }
};

const getStockQuotesStorageKey = (ownerKey: string) =>
  `${stockQuotesStoragePrefix}:${ownerKey || "local"}`;

export const readStoredStockQuotes = (ownerKey: string): Record<string, StockQuote> => {
  if (typeof window === "undefined") return {};

  try {
    const stored = JSON.parse(
      window.localStorage.getItem(getStockQuotesStorageKey(ownerKey)) || "{}",
    ) as Record<string, Partial<StockQuote>>;

    return Object.entries(stored).reduce<Record<string, StockQuote>>((quotes, [symbol, quote]) => {
      if (
        typeof quote.symbol === "string" &&
        typeof quote.currentPrice === "number" &&
        typeof quote.dailyChange === "number" &&
        typeof quote.dailyChangeRate === "number" &&
        typeof quote.updatedAt === "string"
      ) {
        quotes[symbol] = quote as StockQuote;
      }
      return quotes;
    }, {});
  } catch {
    return {};
  }
};

export const writeStoredStockQuotes = (ownerKey: string, quotes: Record<string, StockQuote>) => {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(getStockQuotesStorageKey(ownerKey), JSON.stringify(quotes));
};

export const getInvestmentAccountLimitsStorageKey = (ownerKey: string, year: number) =>
  `${investmentAccountLimitsStoragePrefix}:${ownerKey || "local"}:${year}`;

export const readStoredInvestmentAccountLimits = (
  ownerKey: string,
  year: number,
): InvestmentAccountLimits => {
  if (typeof window === "undefined") return { ISA: 0, PENSION: 0 };

  try {
    const stored = JSON.parse(
      window.localStorage.getItem(getInvestmentAccountLimitsStorageKey(ownerKey, year)) || "{}",
    ) as Partial<InvestmentAccountLimits>;

    return {
      ISA: typeof stored.ISA === "number" && stored.ISA >= 0 ? stored.ISA : 0,
      PENSION: typeof stored.PENSION === "number" && stored.PENSION >= 0 ? stored.PENSION : 0,
    };
  } catch {
    return { ISA: 0, PENSION: 0 };
  }
};

export const writeStoredInvestmentAccountLimits = (
  ownerKey: string,
  year: number,
  limits: InvestmentAccountLimits,
) => {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    getInvestmentAccountLimitsStorageKey(ownerKey, year),
    JSON.stringify(limits),
  );
};

export const createDemoInvestmentStocks = (referenceDate: Date): InvestmentStock[] => {
  const formatPurchaseDate = (monthOffset: number, day: number) =>
    formatDate(new Date(referenceDate.getFullYear(), referenceDate.getMonth() + monthOffset, day));

  return [
    {
      id: "demo-stock-samsung-current",
      symbol: "005930",
      name: "삼성전자",
      market: "KOSPI",
      quantity: 6,
      unitPrice: 70000,
      purchaseDate: formatPurchaseDate(0, 8),
      createdAt: new Date().toISOString(),
      accountType: "ISA",
      currency: "KRW",
      memo: "ISA 장기 보유",
    },
    {
      id: "demo-stock-samsung-prev",
      symbol: "005930",
      name: "삼성전자",
      market: "KOSPI",
      quantity: 5,
      unitPrice: 70000,
      purchaseDate: formatPurchaseDate(-1, 8),
      createdAt: new Date().toISOString(),
      accountType: "GENERAL",
      currency: "KRW",
      memo: "일반계좌 적립식 매수",
    },
  ];
};

export const createDemoStockQuotes = (): Record<string, StockQuote> => ({
  "005930": {
    symbol: "005930",
    currentPrice: 74500,
    dailyChange: 900,
    dailyChangeRate: 1.22,
    baseDate: formatDate(new Date()).replaceAll("-", ""),
    updatedAt: new Date().toISOString(),
  },
});
