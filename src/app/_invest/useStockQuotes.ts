"use client";

import {
  useCallback,
  useEffect,
  useRef,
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
  loadedInvestments: { ownerKey: string } | null;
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
  loadedInvestments,
  stockSymbols,
  stockQuotes,
  setStockQuotes,
  setStockQuoteMessage,
}: UseStockQuotesOptions) {
  const autoCheckedLoadRef = useRef<object | null>(null);
  const { alert } = useAppAlert();
  const [isStockRefreshing, setIsStockRefreshing] = useState(false);

  // holdingSymbols는 요청 시점의 보유 종목이다. 저장 직후에는 호출하는 쪽이 새 목록을 넘긴다.
  const refreshStockQuotes = useCallback(async (
    symbols = stockSymbols,
    holdingSymbols = stockSymbols,
  ) => {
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
      // 보유 종목 전체를 갱신했을 때만 남겨, 나머지 종목의 자동 갱신이 밀리지 않게 한다.
      if (holdingSymbols.every((symbol) => uniqueSymbols.includes(symbol))) {
        window.localStorage.setItem(getStockAutoRefreshKey(storageOwnerKey), String(Date.now()));
      }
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
    if (!isAuthResolved || isDemoMode || !displayEmail) return;
    // 계정이 바뀐 직후에는 이전 계정의 결과가 남아 있으므로 새로 불러올 때까지 기다린다.
    if (loadedInvestments?.ownerKey !== storageOwnerKey) return;
    if (autoCheckedLoadRef.current === loadedInvestments) return;
    autoCheckedLoadRef.current = loadedInvestments;
    if (!stockSymbols.length || !shouldRefreshStockQuotes(storageOwnerKey)) return;
    refreshStockQuotes();
  }, [
    displayEmail,
    isAuthResolved,
    isDemoMode,
    loadedInvestments,
    refreshStockQuotes,
    stockSymbols.length,
    storageOwnerKey,
  ]);

  return { isStockRefreshing, refreshStockQuotes };
}
