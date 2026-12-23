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

  useEffect(() => {
    const requestId = ++stockSearchRequestId.current;
    const query = stockQuery.trim();
    const normalizedQuery = normalizeStockSearchText(query);
    const selectedStockLabel = selectedStock
      ? `${selectedStock.name} (${selectedStock.symbol})`
      : "";

    if (
      isStockQueryComposing ||
      normalizedQuery.length < 2 ||
      normalizeStockSearchText(selectedStockLabel) === normalizedQuery
    ) {
      setStockSearchItems([]);
      setIsStockSearching(false);
      return;
    }

    const cachedItems = stockSearchResultCache.get(normalizedQuery);
    if (cachedItems) {
      if (requestId === stockSearchRequestId.current) {
        setStockSearchItems(cachedItems);
        setIsStockSearching(false);
      }
      return;
    }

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
  }, [isStockQueryComposing, selectedStock, stockQuery]);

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
