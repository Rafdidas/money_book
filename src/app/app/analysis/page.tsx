"use client";

import { useEffect, useMemo, useState } from "react";
import CategoryDoughnutChart from "@/components/chart/CategoryDoughnutChart";
import MonthlyFlowChart from "@/components/chart/MonthlyFlowChart";
import AppIcon from "@/components/common/AppIcon";
import LoadErrorCard from "@/components/common/LoadErrorCard";
import SideMenu from "@/components/common/SideMenu";
import Loading from "@/components/loading/Loading";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/FormControl";
import { useAppData } from "@/app/providers";
import {
  getMoneyBookEntriesByYear,
  type MoneyBookEntry,
} from "@/lib/api/moneyBookEntries";
import { readDemoExpenses } from "@/lib/demo";
import { formatSignedWon, formatWon } from "@/utils/money";
import { mapExpenseToAnalysisEntry } from "./entryMapping";

const monthNames = Array.from({ length: 12 }, (_, index) => `${index + 1}월`);
const formatCurrency = formatWon;
const formatSignedCurrency = formatSignedWon;
const formatRate = (value: number) => `${value.toFixed(1)}%`;
type MonthState = "empty" | "complete" | "current" | "scheduled";
const getMonthStateLabel = (state: MonthState) => {
  if (state === "current") return "진행 중";
  if (state === "scheduled") return "예정";
  if (state === "empty") return "기록 없음";
  return "완료";
};
const isSavingsItem = (item: { type: string }) => item.type === "saving";
const isInvestmentItem = (item: { type: string }) => item.type === "investment";
const isSavingsPaymentEntry = (item: MoneyBookEntry) =>
  item.source === "savings_payment";
const getDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export default function AnalysisPage() {
  const today = new Date();
  const todayKey = getDateKey(today);
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth();
  const {
    displayName,
    displayEmail,
    isDemoMode,
    isAuthResolved,
  } = useAppData();
  const [selectedYear, setSelectedYear] = useState(today.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(today.getMonth());
  const [analysisEntries, setAnalysisEntries] = useState<MoneyBookEntry[]>([]);
  const [isFetchPending, setIsFetchPending] = useState(true);
  const [hasLoadError, setHasLoadError] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);

  // 조회 조건이 바뀌면 그 렌더부터 로딩이다. 해만 바꾼 때는 실패 안내를 새 응답까지 남긴다.
  const [loadContext, setLoadContext] = useState({ isAuthResolved, isDemoMode, selectedYear });
  if (
    loadContext.isAuthResolved !== isAuthResolved ||
    loadContext.isDemoMode !== isDemoMode ||
    loadContext.selectedYear !== selectedYear
  ) {
    setLoadContext({ isAuthResolved, isDemoMode, selectedYear });
    setIsFetchPending(true);
    if (
      loadContext.isAuthResolved !== isAuthResolved ||
      loadContext.isDemoMode !== isDemoMode
    ) {
      setHasLoadError(false);
    }
  }
  const isAnalysisLoading = !isAuthResolved || (!isDemoMode && isFetchPending);
  const showLoadError = !isDemoMode && hasLoadError;

  const retryLoad = () => {
    if (isFetchPending) return;
    setIsFetchPending(true);
    setReloadCount((count) => count + 1);
  };

  useEffect(() => {
    if (!isAuthResolved || isDemoMode) return;

    let isCancelled = false;

    const fetchYearlyExpenses = async () => {
      try {
        const data = await getMoneyBookEntriesByYear(selectedYear);
        if (!isCancelled) {
          setAnalysisEntries(data || []);
          setHasLoadError(false);
        }
      } catch {
        if (!isCancelled) {
          setAnalysisEntries([]);
          setHasLoadError(true);
        }
      } finally {
        if (!isCancelled) {
          setIsFetchPending(false);
        }
      }
    };

    fetchYearlyExpenses();

    return () => {
      isCancelled = true;
    };
  }, [isAuthResolved, isDemoMode, reloadCount, selectedYear]);

  const yearlyEntries = useMemo(
    () =>
      isDemoMode
        ? readDemoExpenses()
            .filter((item) => new Date(item.date).getFullYear() === selectedYear)
            .map(mapExpenseToAnalysisEntry)
        : analysisEntries,
    [analysisEntries, isDemoMode, selectedYear],
  );
  const monthlyBreakdown = useMemo(
    () =>
      monthNames.map((label, index) => {
        const items = yearlyEntries.filter(
          (item) => new Date(item.date).getMonth() === index,
        );
        const isFutureMonth =
          selectedYear > currentYear ||
          (selectedYear === currentYear && index > currentMonth);
        const isCurrentMonth =
          selectedYear === currentYear && index === currentMonth;
        const actualItems = items.filter((item) => {
          if (item.date > todayKey) {
            return false;
          }

          if (isSavingsPaymentEntry(item)) {
            return item.status === "paid";
          }

          return true;
        });
        const scheduledItems = items.filter((item) => {
          if (isSavingsPaymentEntry(item)) {
            return item.status === "scheduled";
          }

          return item.date > todayKey;
        });
        const expenseTotal = actualItems
          .filter((item) => item.type === "expense")
          .reduce((sum, item) => sum + item.amount, 0);
        const savingsTotal = actualItems
          .filter(isSavingsItem)
          .reduce((sum, item) => sum + item.amount, 0);
        const investmentTotal = actualItems
          .filter(isInvestmentItem)
          .reduce((sum, item) => sum + item.amount, 0);
        const incomeTotal = actualItems
          .filter((item) => item.type === "income")
          .reduce((sum, item) => sum + item.amount, 0);
        const scheduledExpenseTotal = scheduledItems
          .filter((item) => item.type === "expense")
          .reduce((sum, item) => sum + item.amount, 0);
        const scheduledSavingsTotal = scheduledItems
          .filter(isSavingsItem)
          .reduce((sum, item) => sum + item.amount, 0);
        const scheduledInvestmentTotal = scheduledItems
          .filter(isInvestmentItem)
          .reduce((sum, item) => sum + item.amount, 0);
        const scheduledIncomeTotal = scheduledItems
          .filter((item) => item.type === "income")
          .reduce((sum, item) => sum + item.amount, 0);
        const monthState: MonthState = isCurrentMonth
          ? "current"
          : isFutureMonth
            ? "scheduled"
            : actualItems.length === 0
              ? "empty"
              : "complete";
        return {
          label,
          month: index,
          isFutureMonth,
          monthState,
          expenseTotal,
          savingsTotal,
          investmentTotal,
          incomeTotal,
          net: incomeTotal - expenseTotal - savingsTotal - investmentTotal,
          count: actualItems.length,
          scheduledExpenseTotal,
          scheduledSavingsTotal,
          scheduledInvestmentTotal,
          scheduledIncomeTotal,
          scheduledNet:
            scheduledIncomeTotal -
            scheduledExpenseTotal -
            scheduledSavingsTotal -
            scheduledInvestmentTotal,
          scheduledCount: scheduledItems.length,
        };
      }),
    [currentMonth, currentYear, selectedYear, todayKey, yearlyEntries],
  );
  const yearlyActualSummary = useMemo(
    () =>
      monthlyBreakdown.reduce(
        (summary, item) => ({
          income: summary.income + item.incomeTotal,
          expense: summary.expense + item.expenseTotal,
          assetMove:
            summary.assetMove + item.savingsTotal + item.investmentTotal,
          net: summary.net + item.net,
        }),
        { income: 0, expense: 0, assetMove: 0, net: 0 },
      ),
    [monthlyBreakdown],
  );
  const chartBreakdown = useMemo(
    () =>
      monthlyBreakdown.map((item) =>
        item.isFutureMonth
          ? {
              ...item,
              expenseTotal: 0,
              incomeTotal: 0,
            }
          : item,
      ),
    [monthlyBreakdown],
  );
  const selectedMonthState =
    monthlyBreakdown[selectedMonth]?.monthState ?? "empty";
  const selectedMonthItems = useMemo(
    () =>
      yearlyEntries.filter((item) => new Date(item.date).getMonth() === selectedMonth),
    [selectedMonth, yearlyEntries],
  );
  const selectedActualMonthItems = useMemo(
    () =>
      selectedMonthItems.filter((item) => {
        if (item.date > todayKey) {
          return false;
        }

        if (isSavingsPaymentEntry(item)) {
          return item.status === "paid";
        }

        return true;
      }),
    [selectedMonthItems, todayKey],
  );
  const selectedScheduledMonthItems = useMemo(
    () =>
      selectedMonthItems.filter((item) => {
        if (isSavingsPaymentEntry(item)) {
          return item.status === "scheduled";
        }

        return item.date > todayKey;
      }),
    [selectedMonthItems, todayKey],
  );
  const monthlyExpense = selectedActualMonthItems
    .filter((item) => item.type === "expense")
    .reduce((sum, item) => sum + item.amount, 0);
  const monthlySavings = selectedActualMonthItems
    .filter(isSavingsItem)
    .reduce((sum, item) => sum + item.amount, 0);
  const monthlyInvestment = selectedActualMonthItems
    .filter(isInvestmentItem)
    .reduce((sum, item) => sum + item.amount, 0);
  const monthlyIncome = selectedActualMonthItems
    .filter((item) => item.type === "income")
    .reduce((sum, item) => sum + item.amount, 0);
  const monthlyScheduledExpense = selectedScheduledMonthItems
    .filter((item) => item.type === "expense")
    .reduce((sum, item) => sum + item.amount, 0);
  const monthlyScheduledSavings = selectedScheduledMonthItems
    .filter(isSavingsItem)
    .reduce((sum, item) => sum + item.amount, 0);
  const monthlyScheduledInvestment = selectedScheduledMonthItems
    .filter(isInvestmentItem)
    .reduce((sum, item) => sum + item.amount, 0);
  const monthlyScheduledOutflow =
    monthlyScheduledExpense + monthlyScheduledSavings + monthlyScheduledInvestment;
  const monthlyAssetMove = monthlySavings + monthlyInvestment;
  const monthlyOutflow = monthlyExpense + monthlyAssetMove;
  const monthlyBalance = monthlyIncome - monthlyOutflow;
  const previousMonthBreakdown =
    monthlyBreakdown[(selectedMonth + monthNames.length - 1) % monthNames.length];
  const previousMonthlyExpense =
    selectedMonth === 0 ? 0 : previousMonthBreakdown?.expenseTotal ?? 0;
  const expenseDiff = monthlyExpense - previousMonthlyExpense;
  const monthlyExpenseCount = selectedActualMonthItems.filter(
    (item) => item.type === "expense",
  ).length;
  const categorySummary = Object.entries(
    selectedActualMonthItems
      .filter((item) => item.type === "expense")
      .reduce<Record<string, number>>((acc, item) => {
        acc[item.category] = (acc[item.category] || 0) + item.amount;
        return acc;
      }, {}),
  ).sort(([, left], [, right]) => right - left);
  const topCategory = categorySummary[0];
  const categoryChartData = categorySummary.map(([label, value]) => ({ label, value }));
  const expenseRate = monthlyIncome === 0 ? 0 : (monthlyExpense / monthlyIncome) * 100;
  const assetMoveRate =
    monthlyIncome === 0 ? 0 : (monthlyAssetMove / monthlyIncome) * 100;
  const balanceRate =
    monthlyIncome === 0 ? 0 : (Math.max(monthlyBalance, 0) / monthlyIncome) * 100;
  const topCategoryRate =
    topCategory && monthlyExpense > 0 ? (topCategory[1] / monthlyExpense) * 100 : 0;

  return (
    <div className="home-page analysis-page">
      <SideMenu
        displayName={displayName}
        displayEmail={displayEmail}
        isDemoMode={isDemoMode}
      />
      <main className="main column-group">
        <section className="main-header row-group row-group--center row-group--between">
          <div className="column-group">
            <h2 className="main-header--title headline--sm">월별 분석</h2>
            <p className="analysis-header--meta label--md">
              {displayName} 님의 {selectedYear}년 수입과 지출 흐름
            </p>
          </div>
          <div className="analysis-year-control row-group row-group--center">
            <Button
              type="button"
              variant="subtle" iconOnly size="sm"
              aria-label="이전 해"
              onClick={() => setSelectedYear((prev) => prev - 1)}
            >
              <AppIcon name="chevron_left" />
            </Button>
            <strong className="analysis-year-control--label title--sm">
              {selectedYear}
            </strong>
            <Button
              type="button"
              variant="subtle" iconOnly size="sm"
              aria-label="다음 해"
              onClick={() => setSelectedYear((prev) => prev + 1)}
            >
              <AppIcon name="chevron_right" />
            </Button>
          </div>
        </section>

        {showLoadError ? (
          <div className="analysis-content">
            <LoadErrorCard
              title="분석 기록을 불러오지 못했어요"
              isRetrying={isFetchPending}
              onRetry={retryLoad}
            />
          </div>
        ) : (
        <section className="analysis-content column-group column-group--gap-16">
          <Card as="section" className="analysis-yearly-summary column-group column-group--gap-16">
            <div className="main-overview--section-header row-group row-group--center row-group--between">
              <div>
                <h3 className="main-overview--title title--sm">
                  {selectedYear}년 누적 현황
                </h3>
                <p className="analysis-section--meta label--md">실제 기록 기준 누적</p>
              </div>
            </div>
            <div className="analysis-yearly-summary--grid">
              <div className="analysis-yearly-summary--item">
                <span className="label--sm">누적 수입</span>
                <strong className="title--sm">
                  {formatWon(yearlyActualSummary.income)}
                </strong>
              </div>
              <div className="analysis-yearly-summary--item">
                <span className="label--sm">누적 지출</span>
                <strong className="title--sm">
                  {formatWon(yearlyActualSummary.expense)}
                </strong>
              </div>
              <div className="analysis-yearly-summary--item">
                <span className="label--sm">누적 저축/투자</span>
                <strong className="title--sm">
                  {formatWon(yearlyActualSummary.assetMove)}
                </strong>
              </div>
              <div className="analysis-yearly-summary--item">
                <span className="label--sm">누적 순흐름</span>
                <strong className="title--sm">
                  {formatSignedWon(yearlyActualSummary.net)}
                </strong>
              </div>
            </div>
          </Card>
          <div className="main-overview column-group column-group--gap-16">
            <h3 className="main-common-title title--md">월별 개요</h3>
            <div className="main-overview-analysis-card row-group row-group--stretch row-group--gap-16">
              <Card as="article" className="analysis-summary-card column-group column-group--center column-group--gap-8">
                <h4 className="analysis-card--title title--sm">
                  {monthNames[selectedMonth]} 남은 돈
                </h4>
                <strong className="analysis-card--value title--lg">
                  {formatSignedCurrency(monthlyBalance)}
                </strong>
                <p className="analysis-card--meta label--md">
                  수입 {formatCurrency(monthlyIncome)} - 유출{" "}
                  {formatCurrency(monthlyOutflow)}
                </p>
              </Card>
              <Card as="article" className="analysis-summary-card column-group column-group--center column-group--gap-8">
                <h4 className="analysis-card--title title--sm">
                  {monthNames[selectedMonth]} 지출
                </h4>
                <strong className="analysis-card--value analysis-card--expense title--lg">
                  {formatCurrency(monthlyExpense)}
                </strong>
                <p className="analysis-card--meta label--md">
                  {selectedMonth === 0
                    ? `지출 ${monthlyExpenseCount.toLocaleString()}건`
                    : `전월 대비 ${formatSignedCurrency(expenseDiff)}`}
                </p>
              </Card>
              <Card as="article" className="analysis-summary-card column-group column-group--center column-group--gap-8">
                <h4 className="analysis-card--title title--sm">저축/투자</h4>
                <strong className="analysis-card--value title--lg">
                  {formatCurrency(monthlyAssetMove)}
                </strong>
                <p className="analysis-card--meta label--md">
                  저축 {formatCurrency(monthlySavings)} · 투자{" "}
                  {formatCurrency(monthlyInvestment)}
                </p>
              </Card>
              <Card as="article" className="analysis-summary-card column-group column-group--center column-group--gap-8">
                <h4 className="analysis-card--title title--sm">최대 지출</h4>
                <strong className="analysis-card--value title--lg">
                  {topCategory ? topCategory[0] : "데이터 없음"}
                </strong>
                <p className="analysis-card--meta label--md">
                  {topCategory
                    ? formatCurrency(topCategory[1])
                    : "기록된 지출이 없습니다."}
                </p>
              </Card>
            </div>
          </div>

          <Card as="section" className="analysis-month-panel column-group column-group--gap-16">
            <div className="main-overview--section-header row-group row-group--center row-group--between">
              <h4 className="main-overview--title title--sm">월 선택</h4>
              <Badge tone="teal">
                {monthNames[selectedMonth]} · {getMonthStateLabel(selectedMonthState)}
              </Badge>
            </div>
            <label className="analysis-month-select-field">
              {/* <span className="label--md">월</span> */}
              <Select
                className="analysis-month-select bodyBold--sm"
                value={selectedMonth}
                onChange={(event) => setSelectedMonth(Number(event.target.value))}
              >
                {monthNames.map((label, index) => (
                  <option key={label} value={index}>
                    {label} · {getMonthStateLabel(monthlyBreakdown[index].monthState)}
                  </option>
                ))}
              </Select>
            </label>
            <div className="analysis-month-selector">
              {monthNames.map((label, index) => (
                <button
                  key={label}
                  type="button"
                  className={`analysis-month-chip bodyBold--sm ${selectedMonth === index ? "is-active" : ""}`}
                  onClick={() => setSelectedMonth(index)}
                >
                  <span>{label}</span>
                  <small>{getMonthStateLabel(monthlyBreakdown[index].monthState)}</small>
                </button>
              ))}
            </div>
          </Card>

          <Card as="section" className="analysis-flow-summary-panel column-group column-group--gap-16">
            <div className="main-overview--section-header row-group row-group--center row-group--between">
              <div>
                <h4 className="main-overview--title title--sm">
                  {monthNames[selectedMonth]} 돈의 흐름
                </h4>
                <p className="analysis-section--meta label--md">
                  수입에서 지출과 저축/투자로 이동한 뒤 남은 금액입니다.
                </p>
              </div>
            </div>
            <div className="analysis-flow-summary-grid">
              <div className="analysis-flow-summary-item analysis-flow-summary-item--income">
                <span className="label--md">수입</span>
                <strong className="title--md">{formatCurrency(monthlyIncome)}</strong>
              </div>
              <div className="analysis-flow-summary-item analysis-flow-summary-item--expense">
                <span className="label--md">지출</span>
                <strong className="title--md">-{formatCurrency(monthlyExpense)}</strong>
              </div>
              <div className="analysis-flow-summary-item analysis-flow-summary-item--asset">
                <span className="label--md">저축/투자</span>
                <strong className="title--md">-{formatCurrency(monthlyAssetMove)}</strong>
              </div>
              <div className="analysis-flow-summary-item analysis-flow-summary-item--balance">
                <span className="label--md">남은 돈</span>
                <strong className="title--md">
                  {formatSignedCurrency(monthlyBalance)}
                </strong>
              </div>
            </div>
            <div className="analysis-flow-ratio">
              <div className="analysis-flow-ratio--header row-group row-group--center row-group--between">
                <span className="bodyBold--sm">
                  수입 {formatCurrency(monthlyIncome)} 기준
                </span>
                <span className="label--md">
                  지출률 {formatRate(expenseRate)} · 저축/투자율{" "}
                  {formatRate(assetMoveRate)} · 잔여율 {formatRate(balanceRate)}
                </span>
              </div>
              <div
                className="analysis-flow-ratio-bar"
                aria-label={`${monthNames[selectedMonth]} 돈의 흐름 비율`}
              >
                <span
                  className="analysis-flow-ratio-segment analysis-flow-ratio-segment--expense"
                  style={{ width: `${Math.min(expenseRate, 100)}%` }}
                />
                <span
                  className="analysis-flow-ratio-segment analysis-flow-ratio-segment--asset"
                  style={{ width: `${Math.min(assetMoveRate, 100)}%` }}
                />
                <span
                  className="analysis-flow-ratio-segment analysis-flow-ratio-segment--balance"
                  style={{ width: `${Math.min(balanceRate, 100)}%` }}
                />
              </div>
              <p className="analysis-flow-comment label--md">
                이번 달 수입의 {formatRate(expenseRate)}를 지출했고,{" "}
                {formatRate(assetMoveRate)}를 저축/투자했어요.
              </p>
              {monthlyScheduledOutflow > 0 ? (
                <p className="analysis-flow-scheduled-note label--md">
                  완료되지 않은 예정 {formatCurrency(monthlyScheduledOutflow)}은 실제 남은
                  돈에 아직 반영하지 않았어요.
                </p>
              ) : null}
            </div>
          </Card>

          <Card as="section" className="analysis-chart-panel column-group column-group--gap-16">
            <div className="main-overview--section-header row-group row-group--center row-group--between">
              <div>
                <h4 className="main-overview--title title--sm">월별 분석 그래프</h4>
                <p className="analysis-section--meta label--md">
                  현재 월까지 실제 발생한 수입과 지출을 비교합니다.
                </p>
              </div>
              <div className="analysis-chart-legend row-group row-group--center">
                <span className="label--sm">
                  <i className="analysis-legend-dot analysis-legend-dot--income" />
                  수입
                </span>
                <span className="label--sm">
                  <i className="analysis-legend-dot analysis-legend-dot--expense" />
                  지출
                </span>
              </div>
            </div>
            <div className="analysis-chart-wrap">
              <MonthlyFlowChart data={chartBreakdown} currentMonth={selectedMonth} />
            </div>
          </Card>

          <Card as="section" className="analysis-category-panel column-group column-group--gap-16">
            <div className="main-overview--section-header row-group row-group--center row-group--between">
              <div>
                <h4 className="main-overview--title title--sm">
                  {monthNames[selectedMonth]} 지출 카테고리
                </h4>
                <p className="analysis-section--meta label--md">
                  {topCategory
                    ? `총 지출 ${formatCurrency(monthlyExpense)} 중 ${topCategory[0]}이 ${formatRate(topCategoryRate)}를 차지했어요.`
                    : "선택한 달의 지출 데이터가 없습니다."}
                </p>
              </div>
            </div>
            {categoryChartData.length === 0 ? (
              <div className="analysis-category-empty">
                <span className="analysis-category-empty--icon">
                  <AppIcon name="analytics" />
                </span>
                <div className="analysis-category-empty--content">
                  <strong className="title--sm">아직 지출 카테고리가 없어요</strong>
                  <p className="label--md">
                    {monthNames[selectedMonth]}에 지출을 기록하면 카테고리 비율과 가장 큰
                    지출 항목을 바로 보여드릴게요.
                  </p>
                </div>
              </div>
            ) : (
              <div className="analysis-category-layout">
                <div className="analysis-category-chart">
                  <CategoryDoughnutChart data={categoryChartData} />
                </div>
                <div className="analysis-category-list column-group column-group--gap-16">
                  {categorySummary.map(([label, amount]) => {
                    const ratio =
                      monthlyExpense === 0 ? 0 : (amount / monthlyExpense) * 100;
                    return (
                      <div key={label} className="analysis-category-row">
                        <div className="analysis-category-row--meta row-group row-group--center row-group--between">
                          <span className="bodyBold--sm">{label}</span>
                          <span className="label--md">
                            {formatCurrency(amount)} · {ratio.toFixed(1)}%
                          </span>
                        </div>
                        <div className="analysis-category-track">
                          <div
                            className="analysis-category-fill"
                            style={{ width: `${Math.max(ratio, 4)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>

          <Card as="section" className="analysis-year-panel column-group column-group--gap-16">
            <div className="main-overview--section-header row-group row-group--center row-group--between">
              <h4 className="main-overview--title title--sm">1월부터 12월까지</h4>
              <span className="label--md analysis-section--meta">
                월별 남은 돈, 수입, 지출, 저축/투자
              </span>
            </div>
            <div className="analysis-year-grid">
              {monthlyBreakdown.map((item) => {
                const assetMoveTotal = item.savingsTotal + item.investmentTotal;
                const scheduledAssetMoveTotal =
                  item.scheduledSavingsTotal + item.scheduledInvestmentTotal;
                const displayIncome = item.isFutureMonth
                  ? item.scheduledIncomeTotal
                  : item.incomeTotal;
                const displayExpense = item.isFutureMonth
                  ? item.scheduledExpenseTotal
                  : item.expenseTotal;
                const displayAssetMove = item.isFutureMonth
                  ? scheduledAssetMoveTotal
                  : assetMoveTotal;
                const displayNet = item.isFutureMonth ? item.scheduledNet : item.net;
                return (
                  <button
                    key={item.label}
                    type="button"
                    className={`analysis-month-card ${item.isFutureMonth ? "is-scheduled" : ""} ${selectedMonth === item.month ? "is-active" : ""}`}
                    onClick={() => setSelectedMonth(item.month)}
                  >
                    <div className="analysis-month-card--header row-group row-group--center row-group--between">
                      <strong className="bodyBold--md">{item.label}</strong>
                      <Badge tone="teal">
                        {getMonthStateLabel(item.monthState)}
                      </Badge>
                    </div>
                    <div className="analysis-month-card--highlight">
                      <span className="analysis-card--meta label--md">
                        {item.monthState === "empty"
                          ? "기록 없음"
                          : item.isFutureMonth
                            ? "예상 흐름"
                            : "남은 돈"}
                      </span>
                      <strong
                        className={`${displayNet >= 0 ? "" : "analysis-card--expense"} title--sm`}
                      >
                        {item.monthState === "empty"
                          ? "아직 기록 없음"
                          : formatSignedCurrency(displayNet)}
                      </strong>
                    </div>
                    <div className="analysis-month-card--body">
                      <div>
                        <span className="analysis-card--meta label--md">
                          {item.isFutureMonth ? "예정 수입" : "수입"}
                        </span>
                        <strong className="bodyBold--md">
                          {formatCurrency(displayIncome)}
                        </strong>
                      </div>
                      <div>
                        <span className="analysis-card--meta label--md">
                          {item.isFutureMonth ? "예정 지출" : "지출"}
                        </span>
                        <strong className="analysis-card--expense bodyBold--md">
                          {formatCurrency(displayExpense)}
                        </strong>
                      </div>
                      <div>
                        <span className="analysis-card--meta label--md">
                          {item.isFutureMonth ? "예정 저축/투자" : "저축/투자"}
                        </span>
                        <strong className="bodyBold--md">
                          {formatCurrency(displayAssetMove)}
                        </strong>
                      </div>
                    </div>
                    {!item.isFutureMonth &&
                    item.scheduledExpenseTotal + scheduledAssetMoveTotal > 0 ? (
                      <p className="analysis-month-card--scheduled-note label--md">
                        완료되지 않은 예정{" "}
                        {formatCurrency(
                          item.scheduledExpenseTotal + scheduledAssetMoveTotal,
                        )}{" "}
                        별도
                      </p>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </Card>
        </section>
        )}
      </main>
      {isAnalysisLoading ? (
        <Loading message="월별 분석을 불러오는 중입니다" variant="overlay" />
      ) : null}
    </div>
  );
}
