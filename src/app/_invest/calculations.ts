import type {
  InvestmentAccountLimits,
  InvestmentAccountType,
  InvestmentCurrency,
  InvestmentStock,
  LimitAccountType,
  StockQuote,
} from "@/types/stock";
import { formatBaseDate, investmentAccountLabel } from "./format";
import type { InvestmentAllocation, InvestmentSummary, StockSort } from "./types";

export const limitAccountTypes: LimitAccountType[] = ["ISA", "PENSION"];

export const getInvestmentGroupKey = (stock: {
  accountType: InvestmentAccountType;
  market: string;
  symbol: string;
  currency: InvestmentCurrency;
}) => `${stock.accountType}:${stock.market}:${stock.symbol}:${stock.currency}`;
export const toInvestmentStockPayload = (stock: InvestmentStock) => ({
  symbol: stock.symbol,
  name: stock.name,
  market: stock.market,
  quantity: stock.quantity,
  unitPrice: stock.unitPrice,
  purchaseDate: stock.purchaseDate,
  accountType: stock.accountType,
  currency: stock.currency,
  memo: stock.memo,
});

export const summarizeInvestments = (
  investmentStocks: InvestmentStock[],
  stockQuotes: Record<string, StockQuote>,
  stockSort: StockSort,
): InvestmentSummary[] => {
  const grouped = investmentStocks.reduce<Record<string, InvestmentSummary>>((acc, stock) => {
    const quote = stockQuotes[stock.symbol];
    const totalCost = stock.quantity * stock.unitPrice;
    const groupKey = getInvestmentGroupKey(stock);

    if (!acc[groupKey]) {
      acc[groupKey] = {
        groupKey,
        symbol: stock.symbol,
        name: stock.name,
        market: stock.market,
        accountType: stock.accountType,
        currency: stock.currency,
        quantity: 0,
        totalCost: 0,
        averagePrice: 0,
        currentPrice: quote?.currentPrice ?? 0,
        currentValue: 0,
        totalProfit: 0,
        totalProfitRate: 0,
        dailyProfit: 0,
        dailyProfitRate: 0,
        hasQuote: Boolean(quote),
      };
    }

    acc[groupKey].quantity += stock.quantity;
    acc[groupKey].totalCost += totalCost;
    acc[groupKey].currentPrice = quote?.currentPrice ?? acc[groupKey].currentPrice;
    acc[groupKey].dailyProfitRate = quote?.dailyChangeRate ?? acc[groupKey].dailyProfitRate;
    acc[groupKey].dailyProfit += (quote?.dailyChange ?? 0) * stock.quantity;
    acc[groupKey].hasQuote = acc[groupKey].hasQuote || Boolean(quote);

    return acc;
  }, {});

  const summaries = Object.values(grouped).map((summary) => {
    const averagePrice = summary.quantity ? summary.totalCost / summary.quantity : 0;
    const currentValue = summary.currentPrice * summary.quantity;
    const totalProfit = summary.currentPrice ? currentValue - summary.totalCost : 0;

    return {
      ...summary,
      averagePrice,
      currentValue,
      totalProfit,
      totalProfitRate: summary.totalCost ? (totalProfit / summary.totalCost) * 100 : 0,
    };
  });

  if (!stockSort) return summaries;

  return [...summaries].sort((left, right) => {
    const multiplier = stockSort.direction === "asc" ? 1 : -1;
    if (stockSort.key === "name") {
      return left.name.localeCompare(right.name, "ko") * multiplier;
    }
    return (left[stockSort.key] - right[stockSort.key]) * multiplier;
  });
};

export const getInvestmentTotals = (investmentSummaries: InvestmentSummary[]) => {
  const totalCost = investmentSummaries.reduce((sum, stock) => sum + stock.totalCost, 0);
  const currentValue = investmentSummaries.reduce((sum, stock) => sum + stock.currentValue, 0);
  const totalProfit = currentValue - totalCost;
  const dailyProfit = investmentSummaries.reduce((sum, stock) => sum + stock.dailyProfit, 0);
  const previousValue = currentValue - dailyProfit;
  const isValuationReady =
    investmentSummaries.length > 0 &&
    investmentSummaries.every((stock) => stock.hasQuote);

  return {
    totalCost,
    currentValue,
    totalProfit,
    totalProfitRate: totalCost ? (totalProfit / totalCost) * 100 : 0,
    dailyProfit,
    dailyProfitRate: previousValue ? (dailyProfit / previousValue) * 100 : 0,
    isValuationReady,
  };
};

export const getPortfolioAllocations = (
  investmentSummaries: InvestmentSummary[],
  totalCurrentValue: number,
) => {
  const toAllocations = (
    items: Array<Omit<InvestmentAllocation, "rate">>,
  ): InvestmentAllocation[] =>
    items
      .filter((item) => item.currentValue > 0)
      .map((item) => ({
        ...item,
        rate: totalCurrentValue
          ? (item.currentValue / totalCurrentValue) * 100
          : 0,
      }))
      .sort((left, right) => right.currentValue - left.currentValue);

  const stockAllocations = investmentSummaries.reduce<
    Record<string, Omit<InvestmentAllocation, "rate">>
  >((acc, stock) => {
    const key = `${stock.market}:${stock.symbol}:${stock.currency}`;

    if (!acc[key]) {
      acc[key] = {
        key,
        label: stock.name,
        detail: `${stock.symbol} · ${stock.market}`,
        currentValue: 0,
      };
    }

    acc[key].currentValue += stock.currentValue;
    return acc;
  }, {});

  const accountAllocations = investmentSummaries.reduce<
    Record<string, Omit<InvestmentAllocation, "rate">>
  >((acc, stock) => {
    if (!acc[stock.accountType]) {
      acc[stock.accountType] = {
        key: stock.accountType,
        label: investmentAccountLabel[stock.accountType],
        detail: "계좌별 평가금액",
        currentValue: 0,
      };
    }

    acc[stock.accountType].currentValue += stock.currentValue;
    return acc;
  }, {});

  const marketAllocations = investmentSummaries.reduce<
    Record<string, Omit<InvestmentAllocation, "rate">>
  >((acc, stock) => {
    if (!acc[stock.market]) {
      acc[stock.market] = {
        key: stock.market,
        label: stock.market,
        detail: "시장별 평가금액",
        currentValue: 0,
      };
    }

    acc[stock.market].currentValue += stock.currentValue;
    return acc;
  }, {});

  const currencyAllocations = investmentSummaries.reduce<
    Record<string, Omit<InvestmentAllocation, "rate">>
  >((acc, stock) => {
    if (!acc[stock.currency]) {
      acc[stock.currency] = {
        key: stock.currency,
        label: stock.currency,
        detail: "통화별 평가금액",
        currentValue: 0,
      };
    }

    acc[stock.currency].currentValue += stock.currentValue;
    return acc;
  }, {});

  return [
    { title: "종목별 비중", items: toAllocations(Object.values(stockAllocations)) },
    { title: "계좌별 배분", items: toAllocations(Object.values(accountAllocations)) },
    { title: "시장별 배분", items: toAllocations(Object.values(marketAllocations)) },
    { title: "통화별 배분", items: toAllocations(Object.values(currencyAllocations)) },
  ];
};

export const getPurchaseRecords = (
  investmentStocks: InvestmentStock[],
  selectedSummary: InvestmentSummary | null,
) =>
  selectedSummary
    ? investmentStocks
        .filter((stock) => getInvestmentGroupKey(stock) === selectedSummary.groupKey)
        .sort((left, right) => {
          if (left.purchaseDate && right.purchaseDate) {
            return right.purchaseDate.localeCompare(left.purchaseDate);
          }
          if (left.purchaseDate) return -1;
          if (right.purchaseDate) return 1;
          return right.createdAt.localeCompare(left.createdAt);
        })
    : [];

export const getAccountLimitSummaries = (
  investmentStocks: InvestmentStock[],
  accountLimits: InvestmentAccountLimits,
  limitYear: number,
) =>
  limitAccountTypes.map((accountType) => {
    const investedAmount = investmentStocks
      .filter(
        (stock) =>
          stock.accountType === accountType &&
          stock.purchaseDate?.startsWith(`${limitYear}-`),
      )
      .reduce((sum, stock) => sum + stock.quantity * stock.unitPrice, 0);
    const yearlyLimit = accountLimits[accountType];
    const remainingAmount = yearlyLimit ? yearlyLimit - investedAmount : 0;
    const usageRate = yearlyLimit ? (investedAmount / yearlyLimit) * 100 : 0;

    return {
      accountType,
      investedAmount,
      yearlyLimit,
      remainingAmount,
      usageRate,
    };
  });

export const getLatestQuoteUpdatedAt = (stockQuotes: Record<string, StockQuote>) => {
  const updatedTimes = Object.values(stockQuotes)
    .map((quote) => new Date(quote.updatedAt).getTime())
    .filter((value) => Number.isFinite(value));

  if (!updatedTimes.length) return "";

  return new Date(Math.max(...updatedTimes)).toLocaleString("ko-KR", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const getLatestQuoteBaseDate = (stockQuotes: Record<string, StockQuote>) => {
  const baseDates = Object.values(stockQuotes)
    .map((quote) => quote.baseDate)
    .filter((baseDate): baseDate is string => Boolean(baseDate && /^\d{8}$/.test(baseDate)));

  if (!baseDates.length) return "";

  return formatBaseDate(baseDates.sort((left, right) => right.localeCompare(left))[0]);
};
