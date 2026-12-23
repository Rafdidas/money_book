import type { InvestmentAccountType, InvestmentCurrency } from "@/types/stock";

export type StockSortKey = "name" | "totalProfit" | "averagePrice" | "totalCost" | "dailyProfit";
export type SortDirection = "asc" | "desc";
export type StockSort = {
  key: StockSortKey;
  direction: SortDirection;
} | null;

export type InvestmentSummary = {
  groupKey: string;
  symbol: string;
  name: string;
  market: string;
  accountType: InvestmentAccountType;
  currency: InvestmentCurrency;
  quantity: number;
  totalCost: number;
  averagePrice: number;
  currentPrice: number;
  currentValue: number;
  totalProfit: number;
  totalProfitRate: number;
  dailyProfit: number;
  dailyProfitRate: number;
  hasQuote: boolean;
};

export type InvestmentAllocation = {
  key: string;
  label: string;
  detail: string;
  currentValue: number;
  rate: number;
};
