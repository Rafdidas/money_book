"use client";

import { useEffect, useRef, useState } from "react";
import type { StockSearchItem } from "@/types/stock";
import { normalizeStockSearchText } from "@/utils/stock";

const stockSearchResultCache = new Map<string, StockSearchItem[]>();
const stockSearchResultCacheLimit = 50;

export function useStockSearch() {
  const [stockQuery, setStockQuery] = useState("");
  const [isStockQueryComposing, setIsStockQueryComposing] = useState(false);
  const [stockSearchItems, setStockSearchItems] = useState<StockSearchItem[]>([]);
  const [selectedStock, setSelectedStock] = useState<StockSearchItem | null>(null);
  const [isStockSearching, setIsStockSearching] = useState(false);
  const stockSearchRequestId = useRef(0);

  // 입력이 바뀐 렌더에서 바로 보일 결과와 서버에 물을 검색어를 정한다.
  // request는 물을 때마다 새 객체라 effect가 입력 변경마다 디바운스를 다시 시작한다.
  const [searchInput, setSearchInput] = useState<{
    stockQuery: string;
    isStockQueryComposing: boolean;
    selectedStock: StockSearchItem | null;
    request: { query: string } | null;
  }>({ stockQuery, isStockQueryComposing, selectedStock, request: null });
  if (
    searchInput.stockQuery !== stockQuery ||
    searchInput.isStockQueryComposing !== isStockQueryComposing ||
    searchInput.selectedStock !== selectedStock
  ) {
    const normalizedQuery = normalizeStockSearchText(stockQuery.trim());
    const selectedStockLabel = selectedStock
      ? `${selectedStock.name} (${selectedStock.symbol})`
      : "";
    const isBlocked =
      isStockQueryComposing ||
      normalizedQuery.length < 2 ||
      normalizeStockSearchText(selectedStockLabel) === normalizedQuery;
    const readyItems = isBlocked ? [] : stockSearchResultCache.get(normalizedQuery);

    if (readyItems) {
      setStockSearchItems(readyItems);
      setIsStockSearching(false);
    }
    setSearchInput({
      stockQuery,
      isStockQueryComposing,
      selectedStock,
      request: readyItems ? null : { query: normalizedQuery },
    });
  }
  const searchRequest = searchInput.request;

  useEffect(() => {
    const requestId = ++stockSearchRequestId.current;
    if (!searchRequest) return;
    const normalizedQuery = searchRequest.query;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      try {
        setIsStockSearching(true);
        const response = await fetch(`/api/stocks/search?q=${encodeURIComponent(normalizedQuery)}`, {
          signal: controller.signal,
        });
        const data = (await response.json()) as {
          items?: StockSearchItem[];
          message?: string;
        };

        if (!response.ok) {
          throw new Error(data.message || "종목 검색에 실패했습니다.");
        }
        const items = data.items || [];
        if (stockSearchResultCache.size >= stockSearchResultCacheLimit) {
          const oldestKey = stockSearchResultCache.keys().next().value;
          if (oldestKey) stockSearchResultCache.delete(oldestKey);
        }
        stockSearchResultCache.set(normalizedQuery, items);
        if (requestId === stockSearchRequestId.current) {
          setStockSearchItems(items);
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (requestId === stockSearchRequestId.current) {
          setStockSearchItems([]);
        }
      } finally {
        if (requestId === stockSearchRequestId.current) {
          setIsStockSearching(false);
        }
      }
    }, 150);

    return () => {
      controller.abort();
      window.clearTimeout(timeoutId);
    };
  }, [searchRequest]);

  return {
    stockQuery,
    setStockQuery,
    setIsStockQueryComposing,
    stockSearchItems,
    setStockSearchItems,
    selectedStock,
    setSelectedStock,
    isStockSearching,
  };
}
