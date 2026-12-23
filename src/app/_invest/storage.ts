import type { InvestmentAccountLimits, InvestmentStock, StockQuote } from "@/types/stock";
import { formatDate } from "@/utils/date";

const stockAutoRefreshKeyPrefix = "money-book-stock-last-refresh";
const stockHoldingsStoragePrefix = "money-book:stock-holdings";
const stockQuotesStoragePrefix = "money-book:stock-quotes";
const investmentAccountLimitsStoragePrefix = "money-book:investment-account-limits";
const legacyStockImportSkipStoragePrefix = "money-book:stock-holdings-legacy-skip";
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
