"use client";

import {
  useCallback,
  useEffect,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useAppAlert } from "@/components/app-alert/AppAlertProvider";
import type { StockQuote } from "@/types/stock";
import {
  getStockAutoRefreshKey,
  shouldRefreshStockQuotes,
  writeStoredStockQuotes,
} from "./storage";

const stockQuoteBatchSize = 20;

type UseStockQuotesOptions = {
  displayEmail: string;
  isAuthResolved: boolean;
  isDemoMode: boolean;
  storageOwnerKey: string;
  stockSymbols: string[];
  stockQuotes: Record<string, StockQuote>;
  setStockQuotes: Dispatch<SetStateAction<Record<string, StockQuote>>>;
  setStockQuoteMessage: Dispatch<SetStateAction<string>>;
};

export function useStockQuotes({
  displayEmail,
  isAuthResolved,
  isDemoMode,
  storageOwnerKey,
  stockSymbols,
  stockQuotes,
  setStockQuotes,
  setStockQuoteMessage,
}: UseStockQuotesOptions) {
  const { alert } = useAppAlert();
  const [isStockRefreshing, setIsStockRefreshing] = useState(false);

  const refreshStockQuotes = useCallback(async (symbols = stockSymbols) => {
    if (!symbols.length || isDemoMode || !displayEmail) return;

    try {
      setIsStockRefreshing(true);
      const uniqueSymbols = [...new Set(symbols)];
      const quotes: StockQuote[] = [];
      const failures: { symbol: string; message: string }[] = [];

      for (let index = 0; index < uniqueSymbols.length; index += stockQuoteBatchSize) {
        const batch = uniqueSymbols.slice(index, index + stockQuoteBatchSize);
        const response = await fetch("/api/stocks/quotes", {
          method: "POST",
          headers: {
            "content-type": "application/json",
          },
          body: JSON.stringify({ symbols: batch }),
        });
        const data = (await response.json()) as {
          quotes?: StockQuote[];
          failures?: { symbol: string; message: string }[];
          message?: string;
        };

        if (!response.ok) {
          throw new Error(data.message || "최근 종가 업데이트에 실패했습니다.");
        }

        quotes.push(...(data.quotes || []));
        failures.push(...(data.failures || []));
      }

      setStockQuotes((prev) => {
        const next = {
          ...prev,
          ...quotes.reduce<Record<string, StockQuote>>((acc, quote) => {
            acc[quote.symbol] = quote;
            return acc;
          }, {}),
        };
        writeStoredStockQuotes(storageOwnerKey, next);
        return next;
      });
      setStockQuoteMessage(
        failures.length
          ? `${failures.length}개 종목은 최근 종가를 불러오지 못했습니다.`
          : "",
      );
      window.localStorage.setItem(getStockAutoRefreshKey(storageOwnerKey), String(Date.now()));
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "최근 종가 업데이트 중 오류가 발생했습니다.";
      setStockQuoteMessage(
        Object.keys(stockQuotes).length
          ? "최근 종가를 새로 불러오지 못해 마지막 조회 값을 표시하고 있습니다."
          : message,
      );
      if (!Object.keys(stockQuotes).length) {
        alert(message);
      }
    } finally {
      setIsStockRefreshing(false);
    }
  }, [
    alert,
    displayEmail,
    isDemoMode,
    stockQuotes,
    stockSymbols,
    storageOwnerKey,
    // useState의 setter라 참조가 바뀌지 않는다.
    setStockQuotes,
    setStockQuoteMessage,
  ]);

  useEffect(() => {
    if (!isAuthResolved || isDemoMode || !displayEmail || !stockSymbols.length) return;
    if (!shouldRefreshStockQuotes(storageOwnerKey)) return;
    refreshStockQuotes();
  }, [displayEmail, isAuthResolved, isDemoMode, refreshStockQuotes, stockSymbols.length, storageOwnerKey]);

  return { isStockRefreshing, refreshStockQuotes };
}
