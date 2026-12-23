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
import { getStockAutoRefreshKey, writeStoredStockQuotes } from "./storage";

const stockQuoteBatchSize = 20;

type UseStockQuotesOptions = {
  displayEmail: string;
  isAuthResolved: boolean;
  isDemoMode: boolean;
  storageOwnerKey: string;
  loadedInvestments: { ownerKey: string; needsQuoteRefresh: boolean } | null;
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
  const sentAutoCheckRef = useRef<object | null>(null);
  const { alert } = useAppAlert();
  const [isStockRefreshing, setIsStockRefreshing] = useState(false);

  // 불러온 기록에 대한 자동 갱신 판단. 기록마다 한 번만 정한다.
  const [autoCheck, setAutoCheck] = useState<{ load: object; shouldRefresh: boolean } | null>(null);

  // 갱신 중 표시는 호출하는 쪽에서 켠다. effect에서 바로 부를 수 있게 나눴다.
  const requestStockQuotes = useCallback(async (symbols: string[], holdingSymbols: string[]) => {
    try {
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
    stockQuotes,
    storageOwnerKey,
    // useState의 setter라 참조가 바뀌지 않는다.
    setStockQuotes,
    setStockQuoteMessage,
  ]);

  // holdingSymbols는 요청 시점의 보유 종목이다. 저장 직후에는 호출하는 쪽이 새 목록을 넘긴다.
  const refreshStockQuotes = useCallback(async (
    symbols = stockSymbols,
    holdingSymbols = stockSymbols,
  ) => {
    if (!symbols.length || isDemoMode || !displayEmail) return;
    setIsStockRefreshing(true);
    await requestStockQuotes(symbols, holdingSymbols);
  }, [displayEmail, isDemoMode, requestStockQuotes, stockSymbols]);

  // 계정이 바뀐 직후에는 이전 계정의 결과가 남아 있으므로 새로 불러올 때까지 기다린다.
  if (
    isAuthResolved &&
    !isDemoMode &&
    displayEmail &&
    loadedInvestments?.ownerKey === storageOwnerKey &&
    autoCheck?.load !== loadedInvestments
  ) {
    const shouldRefresh = loadedInvestments.needsQuoteRefresh && stockSymbols.length > 0;
    setAutoCheck({ load: loadedInvestments, shouldRefresh });
    if (shouldRefresh) setIsStockRefreshing(true);
  }

  useEffect(() => {
    if (!autoCheck?.shouldRefresh || sentAutoCheckRef.current === autoCheck) return;
    sentAutoCheckRef.current = autoCheck;
    void requestStockQuotes(stockSymbols, stockSymbols);
  }, [autoCheck, requestStockQuotes, stockSymbols]);

  return { isStockRefreshing, refreshStockQuotes };
}
