"use client";

import { useMemo, useState } from "react";
import AppIcon from "@/components/common/AppIcon";
import LoadErrorCard from "@/components/common/LoadErrorCard";
import Loading from "@/components/loading/Loading";
import SideMenu from "@/components/common/SideMenu";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useAppData } from "@/app/providers";
import {
  getAccountLimitSummaries,
  getInvestmentTotals,
  getLatestQuoteBaseDate,
  getLatestQuoteUpdatedAt,
  getPortfolioAllocations,
  getPurchaseRecords,
  summarizeInvestments,
} from "@/app/_invest/calculations";
import InvestAllocationSection from "@/app/_invest/InvestAllocationSection";
import InvestDetailSection from "@/app/_invest/InvestDetailSection";
import InvestEditorPanel from "@/app/_invest/InvestEditorPanel";
import InvestHoldingsTable from "@/app/_invest/InvestHoldingsTable";
import InvestLimitSection from "@/app/_invest/InvestLimitSection";
import InvestSummaryCards from "@/app/_invest/InvestSummaryCards";
import type { InvestmentSummary, StockSort, StockSortKey } from "@/app/_invest/types";
import { useInvestmentForm } from "@/app/_invest/useInvestmentForm";
import { useInvestments } from "@/app/_invest/useInvestments";
import { useStockQuotes } from "@/app/_invest/useStockQuotes";
import { useStockSearch } from "@/app/_invest/useStockSearch";
import { DEMO_INVESTMENT_OWNER_KEY } from "@/lib/demo";
import "../../invest/invest.scss";

export default function InvestPage() {
  const today = useMemo(() => new Date(), []);
  const {
    displayName,
    displayEmail,
    isDemoMode,
    isAuthResolved,
  } = useAppData();
  const [stockSort, setStockSort] = useState<StockSort>(null);
  const [selectedGroupKey, setSelectedGroupKey] = useState("");
  const limitYear = today.getFullYear();
  const storageOwnerKey = isDemoMode ? DEMO_INVESTMENT_OWNER_KEY : displayEmail || "local";

  // effect는 검색, 불러오기, 자동 갱신 순서로 실행되어야 하므로 아래 호출 순서를 유지한다.
  const stockSearch = useStockSearch();
  const {
    investmentStocks,
    setInvestmentStocks,
    accountLimits,
    accountLimitInputs,
    setAccountLimitInputs,
    handleAccountLimitSave,
    stockQuotes,
    setStockQuotes,
    stockQuoteMessage,
    setStockQuoteMessage,
    loadedInvestments,
    hasLoadError,
    isRetryingLoad,
    retryLoad,
  } = useInvestments({ today, limitYear, isAuthResolved, isDemoMode, storageOwnerKey });

  const investmentSummaries = useMemo<InvestmentSummary[]>(
    () => summarizeInvestments(investmentStocks, stockQuotes, stockSort),
    [investmentStocks, stockQuotes, stockSort],
  );
  const stockSymbols = useMemo(
    () => [...new Set(investmentStocks.map((stock) => stock.symbol))],
    [investmentStocks],
  );
  const { isStockRefreshing, refreshStockQuotes } = useStockQuotes({
    displayEmail,
    isAuthResolved,
    isDemoMode,
    storageOwnerKey,
    loadedInvestments,
    stockSymbols,
    stockQuotes,
    setStockQuotes,
    setStockQuoteMessage,
  });
  const investmentForm = useInvestmentForm({
    isDemoMode,
    storageOwnerKey,
    investmentStocks,
    setInvestmentStocks,
    setSelectedGroupKey,
    selectedStock: stockSearch.selectedStock,
    setSelectedStock: stockSearch.setSelectedStock,
    setStockQuery: stockSearch.setStockQuery,
    setStockSearchItems: stockSearch.setStockSearchItems,
    refreshStockQuotes,
  });
  const {
    deletingStockId,
    isStockPanelOpen,
    setIsStockPanelOpen,
    startStockCreate,
    startStockEdit,
    handleStockDelete,
  } = investmentForm;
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

  const handleStockSort = (key: StockSortKey) => {
    setStockSort((prev) => {
      if (!prev || prev.key !== key) return { key, direction: "asc" };
      if (prev.direction === "asc") return { key, direction: "desc" };
      return null;
    });
  };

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
          {hasLoadError ? null : (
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
          )}
        </section>

        {hasLoadError ? (
          <div className="invest-load-error">
            <LoadErrorCard
              title="투자 기록을 불러오지 못했어요"
              isRetrying={isRetryingLoad}
              onRetry={retryLoad}
            />
          </div>
        ) : (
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
              <InvestEditorPanel {...stockSearch} {...investmentForm} />
            ) : null}
          </div>
        </section>
        )}
      </main>
      {isRetryingLoad ? (
        <Loading message="투자 기록을 불러오는 중입니다" variant="overlay" />
      ) : null}
    </div>
  );
}
