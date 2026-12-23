"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AppIcon from "@/components/common/AppIcon";
import SideMenu from "@/components/common/SideMenu";
import { useAppAlert } from "@/components/app-alert/AppAlertProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Select, TextInput } from "@/components/ui/FormControl";
import { useAppData } from "@/app/providers";
import {
  getAccountLimitSummaries,
  getInvestmentGroupKey,
  getInvestmentTotals,
  getLatestQuoteBaseDate,
  getLatestQuoteUpdatedAt,
  getPortfolioAllocations,
  getPurchaseRecords,
  limitAccountTypes,
  summarizeInvestments,
  toInvestmentStockPayload,
} from "@/app/_invest/calculations";
import {
  formatEditableNumber,
} from "@/app/_invest/format";
import InvestAllocationSection from "@/app/_invest/InvestAllocationSection";
import InvestDetailSection from "@/app/_invest/InvestDetailSection";
import InvestHoldingsTable from "@/app/_invest/InvestHoldingsTable";
import InvestLimitSection from "@/app/_invest/InvestLimitSection";
import InvestSummaryCards from "@/app/_invest/InvestSummaryCards";
import {
  createDemoInvestmentStocks,
  createDemoStockQuotes,
  currentDemoStockHoldingsVersion,
  getInvestmentAccountLimitsStorageKey,
  getStockAutoRefreshKey,
  getStockHoldingsStorageKey,
  isLegacyStockImportSkipped,
  readStoredInvestmentAccountLimits,
  readStoredInvestmentStocks,
  readStoredStockQuotes,
  shouldRefreshStockQuotes,
  skipLegacyStockImport,
  writeStoredInvestmentAccountLimits,
  writeStoredInvestmentStocks,
  writeStoredStockQuotes,
} from "@/app/_invest/storage";
import type { InvestmentSummary, StockSort, StockSortKey } from "@/app/_invest/types";
import {
  DEMO_INVESTMENT_OWNER_KEY,
  DEMO_STOCK_HOLDINGS_VERSION_STORAGE_KEY,
} from "@/lib/demo";
import {
  createInvestmentStock,
  createInvestmentStocks,
  deleteInvestmentStock,
  getInvestmentAccountLimits,
  getInvestmentStocks,
  updateInvestmentStock,
  upsertInvestmentAccountLimit,
} from "@/lib/api/investments";
import type {
  InvestmentAccountLimits,
  InvestmentAccountType,
  InvestmentStock,
  LimitAccountType,
  StockQuote,
  StockSearchItem,
} from "@/types/stock";
import {
  formatDecimalInput,
  parseFormattedNumber,
} from "@/utils/numberInput";
import { normalizeStockSearchText } from "@/utils/stock";
import "../../invest/invest.scss";

const stockSearchResultCache = new Map<string, StockSearchItem[]>();
const stockSearchResultCacheLimit = 50;
const stockQuoteBatchSize = 20;

export default function InvestPage() {
  const today = useMemo(() => new Date(), []);
  const {
    displayName,
    displayEmail,
    isDemoMode,
    isAuthResolved,
  } = useAppData();
  const { alert, confirm } = useAppAlert();
  const [stockQuery, setStockQuery] = useState("");
  const [isStockQueryComposing, setIsStockQueryComposing] = useState(false);
  const [stockSearchItems, setStockSearchItems] = useState<StockSearchItem[]>([]);
  const [selectedStock, setSelectedStock] = useState<StockSearchItem | null>(null);
  const [stockPurchaseDate, setStockPurchaseDate] = useState("");
  const [stockQuantity, setStockQuantity] = useState("");
  const [stockUnitPrice, setStockUnitPrice] = useState("");
  const [stockAccountType, setStockAccountType] = useState<InvestmentAccountType>("GENERAL");
  const [stockMemo, setStockMemo] = useState("");
  const [stockQuotes, setStockQuotes] = useState<Record<string, StockQuote>>({});
  const [stockSort, setStockSort] = useState<StockSort>(null);
  const [investmentStocks, setInvestmentStocks] = useState<InvestmentStock[]>([]);
  const [selectedGroupKey, setSelectedGroupKey] = useState("");
  const [editingStockId, setEditingStockId] = useState("");
  const [isStockSearching, setIsStockSearching] = useState(false);
  const [isStockSubmitting, setIsStockSubmitting] = useState(false);
  const [deletingStockId, setDeletingStockId] = useState("");
  const [isStockRefreshing, setIsStockRefreshing] = useState(false);
  const [stockQuoteMessage, setStockQuoteMessage] = useState("");
  const [isStockPanelOpen, setIsStockPanelOpen] = useState(true);
  const limitYear = today.getFullYear();
  const [accountLimits, setAccountLimits] = useState<InvestmentAccountLimits>({
    ISA: 0,
    PENSION: 0,
  });
  const [accountLimitInputs, setAccountLimitInputs] = useState<Record<LimitAccountType, string>>({
    ISA: "",
    PENSION: "",
  });
  const stockSearchRequestId = useRef(0);
  const storageOwnerKey = isDemoMode ? DEMO_INVESTMENT_OWNER_KEY : displayEmail || "local";

  const investmentSummaries = useMemo<InvestmentSummary[]>(
    () => summarizeInvestments(investmentStocks, stockQuotes, stockSort),
    [investmentStocks, stockQuotes, stockSort],
  );
  const stockSymbols = useMemo(
    () => [...new Set(investmentStocks.map((stock) => stock.symbol))],
    [investmentStocks],
  );
  const investmentTotals = useMemo(
    () => getInvestmentTotals(investmentSummaries),
    [investmentSummaries],
  );
  const portfolioAllocations = useMemo(
    () => getPortfolioAllocations(investmentSummaries, investmentTotals.currentValue),
    [investmentSummaries, investmentTotals.currentValue],
  );
  const selectedSummary = useMemo(
    () =>
      investmentSummaries.find((stock) => stock.groupKey === selectedGroupKey) ??
      investmentSummaries[0] ??
      null,
    [investmentSummaries, selectedGroupKey],
  );
  const selectedPurchaseRecords = useMemo(
    () => getPurchaseRecords(investmentStocks, selectedSummary),
    [investmentStocks, selectedSummary],
  );
  const accountLimitSummaries = useMemo(
    () => getAccountLimitSummaries(investmentStocks, accountLimits, limitYear),
    [accountLimits, investmentStocks, limitYear],
  );
  const latestQuoteUpdatedAt = useMemo(
    () => getLatestQuoteUpdatedAt(stockQuotes),
    [stockQuotes],
  );
  const latestQuoteBaseDate = useMemo(() => getLatestQuoteBaseDate(stockQuotes), [stockQuotes]);

  const resetStockForm = useCallback(() => {
    setStockQuery("");
    setStockSearchItems([]);
    setSelectedStock(null);
    setStockPurchaseDate("");
    setStockQuantity("");
    setStockUnitPrice("");
    setStockAccountType("GENERAL");
    setStockMemo("");
    setEditingStockId("");
  }, []);

  const startStockCreate = () => {
    resetStockForm();
    setIsStockPanelOpen(true);
  };

  const startStockEdit = (stock: InvestmentStock) => {
    setSelectedStock({
      symbol: stock.symbol,
      name: stock.name,
      market: stock.market,
    });
    setStockQuery(`${stock.name} (${stock.symbol})`);
    setStockSearchItems([]);
    setStockPurchaseDate(stock.purchaseDate ?? "");
    setStockQuantity(formatEditableNumber(stock.quantity));
    setStockUnitPrice(formatEditableNumber(stock.unitPrice));
    setStockAccountType(stock.accountType);
    setStockMemo(stock.memo);
    setEditingStockId(stock.id);
    setIsStockPanelOpen(true);
  };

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
  }, [alert, displayEmail, isDemoMode, stockQuotes, stockSymbols, storageOwnerKey]);

  const handleStockSort = (key: StockSortKey) => {
    setStockSort((prev) => {
      if (!prev || prev.key !== key) return { key, direction: "asc" };
      if (prev.direction === "asc") return { key, direction: "desc" };
      return null;
    });
  };

  const handleStockSubmit = async () => {
    const quantity = parseFormattedNumber(stockQuantity);
    const unitPrice = parseFormattedNumber(stockUnitPrice);
    if (!selectedStock) {
      alert("종목을 선택해주세요.");
      return;
    }
    if (
      stockPurchaseDate &&
      Number.isNaN(new Date(`${stockPurchaseDate}T00:00:00`).getTime())
    ) {
      alert("구매일을 올바르게 입력해주세요.");
      return;
    }
    if (!quantity || quantity <= 0) {
      alert("수량을 입력해주세요.");
      return;
    }
    if (!unitPrice || unitPrice <= 0) {
      alert("매입단가를 입력해주세요.");
      return;
    }

    const stockPayload: Omit<InvestmentStock, "id" | "createdAt"> = {
      ...selectedStock,
      quantity,
      unitPrice,
      purchaseDate: stockPurchaseDate || null,
      accountType: stockAccountType,
      currency: "KRW",
      memo: stockMemo.trim(),
    };

    try {
      setIsStockSubmitting(true);
      let savedStock: InvestmentStock;

      if (isDemoMode) {
        savedStock = {
          ...stockPayload,
          id: editingStockId || `stock-${selectedStock.symbol}-${Date.now()}`,
          createdAt:
            investmentStocks.find((stock) => stock.id === editingStockId)?.createdAt ??
            new Date().toISOString(),
        };
        setInvestmentStocks((prev) => {
          const next = editingStockId
            ? prev.map((stock) => (stock.id === editingStockId ? savedStock : stock))
            : [savedStock, ...prev];
          writeStoredInvestmentStocks(storageOwnerKey, next);
          return next;
        });
      } else {
        savedStock = editingStockId
          ? await updateInvestmentStock(editingStockId, stockPayload)
          : await createInvestmentStock(stockPayload);
        setInvestmentStocks((prev) =>
          editingStockId
            ? prev.map((stock) => (stock.id === editingStockId ? savedStock : stock))
            : [savedStock, ...prev],
        );
      }

      setSelectedGroupKey(getInvestmentGroupKey(savedStock));
      await refreshStockQuotes([selectedStock.symbol]);

      resetStockForm();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "주식 저장 중 오류가 발생했습니다.";
      alert(message);
    } finally {
      setIsStockSubmitting(false);
    }
  };

  const handleStockDelete = async (stock: InvestmentStock) => {
    const confirmed = await confirm(
      `${stock.name} 보유 기록을 삭제할까요?`,
    );
    if (!confirmed) return;

    try {
      setDeletingStockId(stock.id);
      if (!isDemoMode) {
        await deleteInvestmentStock(stock.id);
      }
      setInvestmentStocks((prev) => {
        const next = prev.filter((item) => item.id !== stock.id);
        if (isDemoMode) writeStoredInvestmentStocks(storageOwnerKey, next);
        return next;
      });

      if (editingStockId === stock.id) {
        resetStockForm();
      }
    } catch (error) {
      alert(error instanceof Error ? error.message : "보유 기록 삭제에 실패했습니다.");
    } finally {
      setDeletingStockId("");
    }
  };

  const handleAccountLimitSave = async (accountType: LimitAccountType) => {
    const value = parseFormattedNumber(accountLimitInputs[accountType]);

    if (!Number.isFinite(value) || value < 0) {
      alert("연간 한도는 0원 이상의 금액으로 입력해주세요.");
      return;
    }

    const next = { ...accountLimits, [accountType]: value };
    try {
      if (isDemoMode) {
        writeStoredInvestmentAccountLimits(storageOwnerKey, limitYear, next);
      } else {
        await upsertInvestmentAccountLimit(limitYear, accountType, value);
      }
      setAccountLimits(next);
    } catch (error) {
      alert(error instanceof Error ? error.message : "연간 한도 저장에 실패했습니다.");
    }
  };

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

  useEffect(() => {
    if (!isAuthResolved) return;
    let isCancelled = false;

    const loadInvestments = async () => {
      const storedQuotes = readStoredStockQuotes(storageOwnerKey);
      setStockQuoteMessage("");

      if (isDemoMode) {
        let storedStocks = readStoredInvestmentStocks(storageOwnerKey);
        const storedLimits = readStoredInvestmentAccountLimits(storageOwnerKey, limitYear);

        if (
          window.localStorage.getItem(DEMO_STOCK_HOLDINGS_VERSION_STORAGE_KEY) !==
          currentDemoStockHoldingsVersion
        ) {
          if (!storedStocks.length) {
            storedStocks = createDemoInvestmentStocks(today);
            writeStoredInvestmentStocks(storageOwnerKey, storedStocks);
          }
          window.localStorage.setItem(
            DEMO_STOCK_HOLDINGS_VERSION_STORAGE_KEY,
            currentDemoStockHoldingsVersion,
          );
        }
        setStockQuotes(createDemoStockQuotes());
        if (!isCancelled) {
          setInvestmentStocks(storedStocks);
          setAccountLimits(storedLimits);
          setAccountLimitInputs({
            ISA: storedLimits.ISA ? storedLimits.ISA.toLocaleString() : "",
            PENSION: storedLimits.PENSION ? storedLimits.PENSION.toLocaleString() : "",
          });
        }
        return;
      }

      try {
        let [stocks, limits] = await Promise.all([
          getInvestmentStocks(),
          getInvestmentAccountLimits(limitYear),
        ]);
        const legacyStocks = readStoredInvestmentStocks(storageOwnerKey);
        const legacyLimits = readStoredInvestmentAccountLimits(storageOwnerKey, limitYear);

        if (stocks.length) {
          // DB에 기록이 있었다면 나중에 모두 지워도 옛 기록이 되살아나지 않게 한다.
          if (!isCancelled && legacyStocks.length) skipLegacyStockImport(storageOwnerKey);
        } else if (legacyStocks.length && !isLegacyStockImportSkipped(storageOwnerKey)) {
          stocks = await createInvestmentStocks(legacyStocks.map(toInvestmentStockPayload));
          window.localStorage.removeItem(getStockHoldingsStorageKey(storageOwnerKey));
        }

        for (const accountType of limitAccountTypes) {
          if (!limits[accountType] && legacyLimits[accountType]) {
            await upsertInvestmentAccountLimit(limitYear, accountType, legacyLimits[accountType]);
            limits = { ...limits, [accountType]: legacyLimits[accountType] };
          }
        }
        window.localStorage.removeItem(
          getInvestmentAccountLimitsStorageKey(storageOwnerKey, limitYear),
        );

        if (!isCancelled) {
          setStockQuotes(storedQuotes);
          setInvestmentStocks(stocks);
          setAccountLimits(limits);
          setAccountLimitInputs({
            ISA: limits.ISA ? limits.ISA.toLocaleString() : "",
            PENSION: limits.PENSION ? limits.PENSION.toLocaleString() : "",
          });
        }
      } catch (error) {
        if (!isCancelled) {
          alert(error instanceof Error ? error.message : "투자 데이터를 불러오지 못했습니다.");
        }
      }
    };

    void loadInvestments();

    return () => {
      isCancelled = true;
    };
  }, [alert, isAuthResolved, isDemoMode, limitYear, storageOwnerKey, today]);

  useEffect(() => {
    if (!isAuthResolved || isDemoMode || !displayEmail || !stockSymbols.length) return;
    if (!shouldRefreshStockQuotes(storageOwnerKey)) return;
    refreshStockQuotes();
  }, [displayEmail, isAuthResolved, isDemoMode, refreshStockQuotes, stockSymbols.length, storageOwnerKey]);

  if (!isAuthResolved) {
    return null;
  }

  return (
    <div className="home-page">
      <SideMenu
        displayName={displayName}
        displayEmail={displayEmail}
        isDemoMode={isDemoMode}
      />
      <main className="main invest-page column-group">
        <section className="main-header invest-header row-group row-group--center row-group--between">
          <div>
            <h2 className="main-header--title headline--sm">투자</h2>
            <p className="invest-header--description label--md">
              직접 입력한 보유 종목의 최근 거래일 종가 기준 평가금액과 수익률을
              확인합니다.
            </p>
          </div>
          <div className="invest-header--actions row-group row-group--center row-group--gap-8">
            <Button
              type="button"
              variant="outline" size="md" className="refresh-btn"
              onClick={() => refreshStockQuotes()}
              disabled={isStockRefreshing || !stockSymbols.length || isDemoMode}
            >
              <AppIcon name="refresh" />
              {isStockRefreshing ? "업데이트 중" : "최근 종가 업데이트"}
            </Button>
            <Button
              type="button"
              variant="primary" size="md"
              onClick={() => {
                if (isStockPanelOpen) {
                  setIsStockPanelOpen(false);
                  return;
                }
                startStockCreate();
              }}
            >
              {isStockPanelOpen ? "입력 닫기" : "+ 종목 추가"}
            </Button>
          </div>
        </section>

        <section className="main-overview invest-overview column-group column-group--gap-16">
          <InvestSummaryCards
            investmentTotals={investmentTotals}
            latestQuoteBaseDate={latestQuoteBaseDate}
            latestQuoteUpdatedAt={latestQuoteUpdatedAt}
          />

          <InvestLimitSection
            limitYear={limitYear}
            accountLimitSummaries={accountLimitSummaries}
            accountLimitInputs={accountLimitInputs}
            setAccountLimitInputs={setAccountLimitInputs}
            handleAccountLimitSave={handleAccountLimitSave}
          />

          <InvestAllocationSection
            portfolioAllocations={portfolioAllocations}
            investmentTotals={investmentTotals}
            investmentSummaries={investmentSummaries}
          />

          <div className={`invest-layout ${isStockPanelOpen ? "has-panel" : ""}`}>
            <Card as="section" className="invest-holdings column-group column-group--gap-16">
              <InvestHoldingsTable
                investmentSummaries={investmentSummaries}
                selectedSummary={selectedSummary}
                stockQuoteMessage={stockQuoteMessage}
                handleStockSort={handleStockSort}
                setSelectedGroupKey={setSelectedGroupKey}
              />
              {selectedSummary ? (
                <InvestDetailSection
                  selectedSummary={selectedSummary}
                  selectedPurchaseRecords={selectedPurchaseRecords}
                  deletingStockId={deletingStockId}
                  startStockEdit={startStockEdit}
                  handleStockDelete={handleStockDelete}
                />
              ) : null}
            </Card>

            {isStockPanelOpen ? (
              <Card as="aside" className="invest-editor column-group column-group--gap-16">
                <div className="main-overview--section-header row-group row-group--center row-group--between">
                  <div>
                    <h3 className="main-overview--title title--sm">
                      {editingStockId ? "보유 기록 수정" : "종목 추가"}
                    </h3>
                    <p className="caption--md invest-section--description">
                      {editingStockId
                        ? "선택한 보유 기록을 변경합니다."
                        : "현재 보유 중인 종목을 기록합니다."}
                    </p>
                  </div>
                  <Badge tone="success">KRW</Badge>
                </div>
                {editingStockId ? (
                  <Button
                    type="button"
                    variant="outline" size="sm" full
                    onClick={startStockCreate}
                  >
                    새 종목 추가로 전환
                  </Button>
                ) : null}
                <div className="main-overview--form">
                  <div className="main-overview--field">
                    <label className="label--md" htmlFor="stock-search-input">
                      종목 검색
                    </label>
                    <div className="autocomplete">
                      <div className={`autocomplete__control ${selectedStock ? "is-selected" : ""}`}>
                        <input
                          id="stock-search-input"
                          className="autocomplete__input"
                          type="text"
                          placeholder="종목명 또는 코드"
                          aria-label="종목 검색"
                          value={stockQuery}
                          readOnly={Boolean(selectedStock)}
                          onChange={(event) => {
                            setStockQuery(event.target.value);
                            setSelectedStock(null);
                          }}
                          onCompositionStart={() => setIsStockQueryComposing(true)}
                          onCompositionEnd={(event) => {
                            setIsStockQueryComposing(false);
                            setStockQuery(event.currentTarget.value);
                          }}
                        />
                        {selectedStock ? (
                          <button
                            type="button"
                            className="autocomplete__clear"
                            aria-label="선택한 종목 지우기"
                            onClick={() => {
                              setSelectedStock(null);
                              setStockQuery("");
                              setStockSearchItems([]);
                            }}
                          >
                            <AppIcon name="close" />
                          </button>
                        ) : (
                          <AppIcon name="arrow_drop_down" className="autocomplete__icon" />
                        )}
                      </div>
                      {stockSearchItems.length || isStockSearching ? (
                        <ul className="autocomplete__list">
                          {isStockSearching ? (
                            <li className="autocomplete__item label--md">검색 중...</li>
                          ) : (
                            stockSearchItems.map((stock) => (
                              <li key={`${stock.market}-${stock.symbol}`}>
                                <button
                                  type="button"
                                  className="autocomplete__item"
                                  onClick={() => {
                                    setSelectedStock(stock);
                                    setStockQuery(`${stock.name} (${stock.symbol})`);
                                    setStockSearchItems([]);
                                  }}
                                >
                                  <span className="label--md">{stock.name}</span>
                                  <span className="caption--md color-gray">
                                    {stock.symbol} · {stock.market}
                                  </span>
                                </button>
                              </li>
                            ))
                          )}
                        </ul>
                      ) : null}
                    </div>
                  </div>
                  <label className="main-overview--field">
                    <span className="label--md">계좌 구분</span>
                    <Select
                      className="main-overview--control body--sm"
                      value={stockAccountType}
                      onChange={(event) =>
                        setStockAccountType(event.target.value as InvestmentAccountType)
                      }
                    >
                      <option value="GENERAL">일반계좌</option>
                      <option value="ISA">ISA</option>
                      <option value="PENSION">연금저축</option>
                    </Select>
                  </label>
                  <label className="main-overview--field">
                    <span className="label--md">구매일 (선택)</span>
                    <TextInput
                      className="main-overview--control body--sm"
                      type="date"
                      value={stockPurchaseDate}
                      onChange={(event) => setStockPurchaseDate(event.target.value)}
                    />
                  </label>
                  <div className="grid-col-2">
                    <label className="main-overview--field">
                      <span className="label--md">수량</span>
                      <TextInput
                        className="main-overview--control body--sm"
                        type="text"
                        inputMode="decimal"
                        placeholder="0"
                        value={stockQuantity}
                        onChange={(event) =>
                          setStockQuantity(formatDecimalInput(event.target.value, 6))
                        }
                      />
                    </label>
                    <label className="main-overview--field">
                      <span className="label--md">평균 매입단가</span>
                      <TextInput
                        className="main-overview--control body--sm"
                        type="text"
                        inputMode="decimal"
                        placeholder="1주 단가"
                        value={stockUnitPrice}
                        onChange={(event) =>
                          setStockUnitPrice(formatDecimalInput(event.target.value, 2))
                        }
                      />
                    </label>
                  </div>
                  <label className="main-overview--field">
                    <span className="label--md">메모</span>
                    <TextInput
                      className="main-overview--control body--sm"
                      type="text"
                      placeholder="선택 입력"
                      value={stockMemo}
                      onChange={(event) => setStockMemo(event.target.value)}
                    />
                  </label>
                  <Button
                    type="button"
                    variant="primary" size="md" full className="main-overview--submit"
                    onClick={handleStockSubmit}
                    disabled={isStockSubmitting}
                  >
                    {isStockSubmitting
                      ? "저장 중..."
                      : editingStockId
                        ? "수정 저장"
                        : "종목 추가"}
                  </Button>
                </div>
              </Card>
            ) : null}
          </div>
        </section>
      </main>
    </div>
  );
}
