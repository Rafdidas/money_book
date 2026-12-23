"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import Calendar from "react-calendar";
import type { Value } from "react-calendar/dist/shared/types.js";
import Modal from "@/components/common/Modal";
import CategoryManager from "@/components/CategoryManager";
import AppIcon from "@/components/common/AppIcon";
import SideMenu from "@/components/common/SideMenu";
import Loading from "@/components/loading/Loading";
import LoadErrorCard from "@/components/common/LoadErrorCard";
import { Button } from "@/components/ui/Button";
import { useAppData } from "@/app/providers";
import { useCustomCategories } from "@/lib/hooks/useCustomCategories";
import { getEffectiveSavingsPaymentStatus } from "@/lib/savingsPaymentStatus";
import { readDemoExpenses } from "@/lib/demo";
import "@/lib/chart";
import {
  getExpensesByRange,
} from "@/lib/api/expense";
import {
  getFixedExpensePaymentsByRange,
  getFixedExpenseRules,
} from "@/lib/api/fixedExpense";
import {
  getSavingsAccounts,
  getSavingsPaidPayments,
  getSavingsPaymentsByRange,
} from "@/lib/api/savings";
import type { Expense } from "@/types/expense";
import type {
  FixedExpensePayment,
  FixedExpenseRule,
  SavingsAccount as StoredSavingsAccount,
  SavingsPayment,
} from "@/types/recurring";
import { getDateMap } from "@/utils/calendar";
import { formatDate } from "@/utils/date";
import CategoryRateCard from "./CategoryRateCard";
import DashboardCalendarCard from "./DashboardCalendarCard";
import DashboardDetailSection from "./DashboardDetailSection";
import DashboardScheduleCard from "./DashboardScheduleCard";
import DashboardSummaryCards from "./DashboardSummaryCards";
import EntryFormCard from "./EntryFormCard";
import FixedExpenseCard from "./FixedExpenseCard";
import SavingsCard from "./SavingsCard";
import SavingsMaturityModal from "./SavingsMaturityModal";
import {
  getCategoryExpenseItems,
  toFixedExpenseItems,
  toSavingsExpenseItems,
} from "./dashboardItems";
import {
  buildFixedExpenseAccounts,
  buildSavingsAccounts,
  filterAccountsForMonth,
  sumSavingsPaidByAccount,
} from "./recurringAccounts";
import {
  getEffectiveActivePayments,
  getEffectivePausedPayments,
  groupPaymentsByOwner,
  isLegacyRecurringPaused,
  mapLegacyPausedExpense,
  type DashboardExpense,
} from "./recurringPayments";
import {
  getDashboardMonthlySummary,
  getDashboardScheduleSummary,
} from "./dashboardSummary";
import {
  defaultCategoryOptionsByType,
} from "./constants";
import type {
  InlineEntryType,
} from "./types";
import {
  formatHeaderDate,
  getCalendarDays,
  parseFixedExpenseMemo,
  parseSavingsMemo,
} from "./utils";
import { useDetailSelection } from "./useDetailSelection";
import { useEntryForm } from "./useEntryForm";
import { useFixedExpenseForm } from "./useFixedExpenseForm";
import { useSavingsForm } from "./useSavingsForm";

// 누적액만 실패하면 화면과 저장 흐름은 유지하고, 틀린 금액 대신 null을 돌려준다.
const loadSavingsPaidTotals = async (to: string) => {
  try {
    return sumSavingsPaidByAccount(await getSavingsPaidPayments(to));
  } catch {
    return null;
  }
};

export default function HomeClient() {
  const today = useMemo(() => new Date(), []);
  const {
    displayName,
    displayEmail,
    isDemoMode,
    isAuthResolved,
  } = useAppData();
  const categoryState = useCustomCategories({
    isDemoMode,
    enabled: isAuthResolved,
    defaultOptionsByType: defaultCategoryOptionsByType,
  });
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState(false);
  const [storedSavingsAccounts, setStoredSavingsAccounts] = useState<StoredSavingsAccount[]>([]);
  const [storedSavingsPayments, setStoredSavingsPayments] = useState<SavingsPayment[]>([]);
  const [storedSavingsPaidTotals, setStoredSavingsPaidTotals] = useState<
    ReadonlyMap<string, number> | null
  >(() => new Map());
  const [storedFixedExpenseRules, setStoredFixedExpenseRules] = useState<FixedExpenseRule[]>([]);
  const [storedFixedExpensePayments, setStoredFixedExpensePayments] = useState<FixedExpensePayment[]>([]);
  const [isDashboardLoading, setIsDashboardLoading] = useState(true);
  const [hasLoadError, setHasLoadError] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const [selectedDate, setSelectedDate] = useState(today);
  const [showCalendarModal, setShowCalendarModal] = useState(false);

  const selectedDateKey = formatDate(selectedDate);
  const todayKey = formatDate(today);
  const currentYear = selectedDate.getFullYear();
  const currentMonth = selectedDate.getMonth();
  const selectedMonthStartKey = formatDate(new Date(currentYear, currentMonth, 1));
  const selectedMonthEndKey = formatDate(new Date(currentYear, currentMonth + 1, 0));
  const dashboardRange = useMemo(
    () => ({
      from: formatDate(new Date(currentYear, currentMonth - 12, 1)),
      to: formatDate(new Date(currentYear, currentMonth + 13, 0)),
    }),
    [currentMonth, currentYear],
  );

  // 인증, 모드, 조회 범위가 바뀐 렌더부터 불러오는 중으로 표시한다. 데모는 저장소를 바로 읽어 제외한다.
  const loadKey = `${isAuthResolved}:${isDemoMode}:${dashboardRange.from}:${dashboardRange.to}:${todayKey}`;
  const [previousLoadKey, setPreviousLoadKey] = useState(loadKey);
  if (previousLoadKey !== loadKey) {
    setPreviousLoadKey(loadKey);
    if (!isAuthResolved) {
      setIsDashboardLoading(true);
      setHasLoadError(false);
    } else if (!isDemoMode) {
      setIsDashboardLoading(true);
    }
  }

  const refreshStoredSavings = useCallback(async () => {
    if (!isAuthResolved || isDemoMode) {
      setStoredSavingsAccounts([]);
      setStoredSavingsPayments([]);
      setStoredSavingsPaidTotals(new Map());
      return;
    }

    const [accounts, payments, paidTotals] = await Promise.all([
      getSavingsAccounts(),
      getSavingsPaymentsByRange(dashboardRange.from, dashboardRange.to, {
        includeCancelled: true,
      }),
      loadSavingsPaidTotals(todayKey),
    ]);

    setStoredSavingsAccounts(accounts);
    setStoredSavingsPayments(payments);
    setStoredSavingsPaidTotals(paidTotals);
  }, [dashboardRange.from, dashboardRange.to, isAuthResolved, isDemoMode, todayKey]);

  const refreshStoredFixedExpenses = useCallback(async () => {
    if (!isAuthResolved || isDemoMode) {
      setStoredFixedExpenseRules([]);
      setStoredFixedExpensePayments([]);
      return;
    }

    const [rules, payments] = await Promise.all([
      getFixedExpenseRules(),
      getFixedExpensePaymentsByRange(dashboardRange.from, dashboardRange.to, {
        includeCancelled: true,
      }),
    ]);

    setStoredFixedExpenseRules(rules);
    setStoredFixedExpensePayments(payments);
  }, [dashboardRange.from, dashboardRange.to, isAuthResolved, isDemoMode]);

  useEffect(() => {
    if (!isAuthResolved) return;

    if (isDemoMode) {
      window.queueMicrotask(() => {
        setExpenses(readDemoExpenses());
        setStoredSavingsAccounts([]);
        setStoredSavingsPayments([]);
        setStoredSavingsPaidTotals(new Map());
        setStoredFixedExpenseRules([]);
        setStoredFixedExpensePayments([]);
        setHasLoadError(false);
        setIsDashboardLoading(false);
      });
      return;
    }

    let isCancelled = false;

    const fetchDashboardExpenses = async () => {
      try {
        const [
          data,
          accounts,
          payments,
          fixedRules,
          fixedPayments,
          paidTotals,
        ] = await Promise.all([
          getExpensesByRange(dashboardRange.from, dashboardRange.to),
          getSavingsAccounts(),
          getSavingsPaymentsByRange(dashboardRange.from, dashboardRange.to, {
            includeCancelled: true,
          }),
          getFixedExpenseRules(),
          getFixedExpensePaymentsByRange(dashboardRange.from, dashboardRange.to, {
            includeCancelled: true,
          }),
          loadSavingsPaidTotals(todayKey),
        ]);
        if (!isCancelled) {
          setStoredSavingsPaidTotals(paidTotals);
          setExpenses(data || []);
          setStoredSavingsAccounts(accounts);
          setStoredSavingsPayments(payments);
          setStoredFixedExpenseRules(fixedRules);
          setStoredFixedExpensePayments(fixedPayments);
          setHasLoadError(false);
        }
      } catch {
        if (!isCancelled) {
          setExpenses([]);
          setStoredSavingsAccounts([]);
          setStoredSavingsPayments([]);
          setStoredSavingsPaidTotals(new Map());
          setStoredFixedExpenseRules([]);
          setStoredFixedExpensePayments([]);
          setHasLoadError(true);
        }
      } finally {
        if (!isCancelled) {
          setIsDashboardLoading(false);
        }
      }
    };

    fetchDashboardExpenses();

    return () => {
      isCancelled = true;
    };
  }, [
    dashboardRange.from,
    dashboardRange.to,
    isAuthResolved,
    isDemoMode,
    reloadCount,
    todayKey,
  ]);

  const retryDashboardLoad = () => {
    if (isDashboardLoading) return;
    setIsDashboardLoading(true);
    setReloadCount((count) => count + 1);
  };

  const storedSavingsAccountMap = useMemo(
    () => new Map(storedSavingsAccounts.map((account) => [account.id, account])),
    [storedSavingsAccounts],
  );
  const activeStoredSavingsPayments = useMemo(
    () =>
      getEffectiveActivePayments(
        storedSavingsPayments,
        (payment) => payment.savings_account_id,
      ),
    [storedSavingsPayments],
  );
  const pausedStoredSavingsPayments = useMemo(
    () =>
      getEffectivePausedPayments(
        storedSavingsPayments,
        (payment) => payment.savings_account_id,
      ),
    [storedSavingsPayments],
  );
  const storedSavingsPaymentsForListByAccount = useMemo(
    () =>
      groupPaymentsByOwner(storedSavingsPayments, (payment) => payment.savings_account_id),
    [storedSavingsPayments],
  );
  const storedSavingsPaymentsByAccount = useMemo(
    () =>
      groupPaymentsByOwner(activeStoredSavingsPayments, (payment) => payment.savings_account_id),
    [activeStoredSavingsPayments],
  );
  const storedFixedExpenseRuleMap = useMemo(
    () => new Map(storedFixedExpenseRules.map((rule) => [rule.id, rule])),
    [storedFixedExpenseRules],
  );
  const activeStoredFixedExpensePayments = useMemo(
    () =>
      getEffectiveActivePayments(
        storedFixedExpensePayments,
        (payment) => payment.fixed_expense_rule_id,
      ),
    [storedFixedExpensePayments],
  );
  const pausedStoredFixedExpensePayments = useMemo(
    () =>
      getEffectivePausedPayments(
        storedFixedExpensePayments,
        (payment) => payment.fixed_expense_rule_id,
      ),
    [storedFixedExpensePayments],
  );
  const storedFixedExpensePaymentsForListByRule = useMemo(
    () =>
      groupPaymentsByOwner(
        storedFixedExpensePayments,
        (payment) => payment.fixed_expense_rule_id,
      ),
    [storedFixedExpensePayments],
  );
  const storedFixedExpensePaymentsByRule = useMemo(
    () =>
      groupPaymentsByOwner(
        activeStoredFixedExpensePayments,
        (payment) => payment.fixed_expense_rule_id,
      ),
    [activeStoredFixedExpensePayments],
  );
  const storedSavingsExpenseItems = useMemo(
    () =>
      toSavingsExpenseItems(activeStoredSavingsPayments, storedSavingsAccountMap, (payment) =>
        getEffectiveSavingsPaymentStatus(payment, todayKey),
      ),
    [activeStoredSavingsPayments, storedSavingsAccountMap, todayKey],
  );
  const pausedStoredSavingsExpenseItems = useMemo(
    () =>
      toSavingsExpenseItems(
        pausedStoredSavingsPayments,
        storedSavingsAccountMap,
        (payment) => payment.status,
      ),
    [pausedStoredSavingsPayments, storedSavingsAccountMap],
  );
  const storedFixedExpenseItems = useMemo(
    () =>
      toFixedExpenseItems(activeStoredFixedExpensePayments, storedFixedExpenseRuleMap, (payment) =>
        payment.payment_date <= todayKey ? "paid" : "scheduled",
      ),
    [activeStoredFixedExpensePayments, storedFixedExpenseRuleMap, todayKey],
  );
  const pausedStoredFixedExpenseItems = useMemo(
    () =>
      toFixedExpenseItems(
        pausedStoredFixedExpensePayments,
        storedFixedExpenseRuleMap,
        (payment) => payment.status,
      ),
    [pausedStoredFixedExpensePayments, storedFixedExpenseRuleMap],
  );
  const storedPaymentIds = useMemo(
    () =>
      new Set([
        ...storedSavingsPayments.map((payment) => payment.id),
        ...storedFixedExpensePayments.map((payment) => payment.id),
      ]),
    [storedFixedExpensePayments, storedSavingsPayments],
  );
  const activeExpenses = useMemo(
    () => expenses.filter((item) => !isLegacyRecurringPaused(item)),
    [expenses],
  );
  const pausedLegacyExpenseItems = useMemo<DashboardExpense[]>(
    () => expenses.filter(isLegacyRecurringPaused).map(mapLegacyPausedExpense),
    [expenses],
  );
  const dashboardExpenses = useMemo(
    () => [...activeExpenses, ...storedSavingsExpenseItems, ...storedFixedExpenseItems],
    [activeExpenses, storedFixedExpenseItems, storedSavingsExpenseItems],
  );
  const displayDashboardExpenses = useMemo<DashboardExpense[]>(
    () => [
      ...dashboardExpenses,
      ...pausedLegacyExpenseItems,
      ...pausedStoredSavingsExpenseItems,
      ...pausedStoredFixedExpenseItems,
    ],
    [
      dashboardExpenses,
      pausedLegacyExpenseItems,
      pausedStoredFixedExpenseItems,
      pausedStoredSavingsExpenseItems,
    ],
  );

  const monthlyExpenses = useMemo(
    () =>
      dashboardExpenses.filter((item) => {
        const date = new Date(item.date);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
      }),
    [currentMonth, currentYear, dashboardExpenses],
  );
  const displayMonthlyExpenses = useMemo<DashboardExpense[]>(
    () =>
      displayDashboardExpenses.filter((item) => {
        const date = new Date(item.date);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
      }),
    [currentMonth, currentYear, displayDashboardExpenses],
  );
  const monthlyEditableExpenses = useMemo(
    () =>
      monthlyExpenses.filter(
        (item) =>
          !storedPaymentIds.has(item.id) &&
          !parseSavingsMemo(item.memo) &&
          !parseFixedExpenseMemo(item.memo),
      ),
    [monthlyExpenses, storedPaymentIds],
  );
  const dashboardMonthlySummary = useMemo(
    () =>
      getDashboardMonthlySummary(
        displayDashboardExpenses,
        currentYear,
        currentMonth,
    ),
    [currentMonth, currentYear, displayDashboardExpenses],
  );
  const dashboardScheduleSummary = useMemo(
    () =>
      getDashboardScheduleSummary(
        displayDashboardExpenses,
        currentYear,
        currentMonth,
        today,
        dashboardMonthlySummary.actualRemaining,
      ),
    [
      currentMonth,
      currentYear,
      dashboardMonthlySummary.actualRemaining,
      displayDashboardExpenses,
      today,
    ],
  );
  const selectedCalendarItems = useMemo(
    () => displayMonthlyExpenses.filter((item) => item.date === selectedDateKey),
    [displayMonthlyExpenses, selectedDateKey],
  );
  const categoryExpenseItems = useMemo(
    () => getCategoryExpenseItems(monthlyExpenses),
    [monthlyExpenses],
  );
  const detailSelection = useDetailSelection({
    displayMonthlyExpenses,
    monthlyEditableExpenses,
    selectedMonthStartKey,
    isDemoMode,
    expenses,
    setExpenses,
    onDeleted: (deletedIds) => entryForm.handleEntriesDeleted(deletedIds),
  });
  const entryForm = useEntryForm({
    today,
    selectedDateKey,
    setSelectedDate,
    monthlyEditableExpenses,
    isDemoMode,
    expenses,
    setExpenses,
    categoryState,
  });

  const dayMap = getDateMap(displayMonthlyExpenses);
  const calendarDays = getCalendarDays(selectedDate);
  const savingsAccounts = useMemo(
    () =>
      buildSavingsAccounts({
        expenses,
        storedSavingsAccounts,
        storedSavingsPaymentsByAccount,
        storedSavingsPaidTotals,
        today,
        currentYear,
        currentMonth,
      }),
    [
      currentMonth,
      currentYear,
      expenses,
      storedSavingsAccounts,
      storedSavingsPaidTotals,
      storedSavingsPaymentsByAccount,
      today,
    ],
  );
  const visibleSavingsAccounts = useMemo(
    () =>
      filterAccountsForMonth(
        savingsAccounts,
        storedSavingsPaymentsForListByAccount,
        selectedMonthStartKey,
        selectedMonthEndKey,
      ),
    [
      savingsAccounts,
      selectedMonthEndKey,
      selectedMonthStartKey,
      storedSavingsPaymentsForListByAccount,
    ],
  );
  const fixedExpenseAccounts = useMemo(
    () =>
      buildFixedExpenseAccounts({
        expenses,
        storedFixedExpenseRules,
        storedFixedExpensePaymentsByRule,
        today,
        currentYear,
        currentMonth,
      }),
    [
      currentMonth,
      currentYear,
      expenses,
      storedFixedExpensePaymentsByRule,
      storedFixedExpenseRules,
      today,
    ],
  );
  const visibleFixedExpenseAccounts = useMemo(
    () =>
      filterAccountsForMonth(
        fixedExpenseAccounts,
        storedFixedExpensePaymentsForListByRule,
        selectedMonthStartKey,
        selectedMonthEndKey,
      ),
    [
      fixedExpenseAccounts,
      selectedMonthEndKey,
      selectedMonthStartKey,
      storedFixedExpensePaymentsForListByRule,
    ],
  );

  const savingsForm = useSavingsForm({
    today,
    selectedDate,
    setSelectedDate,
    currentYear,
    currentMonth,
    selectedMonthStartKey,
    selectedMonthEndKey,
    savingsAccounts,
    storedSavingsAccountMap,
    storedSavingsPaymentsForListByAccount,
    isDemoMode,
    hasLoadError,
    setExpenses,
    refreshStoredSavings,
  });

  const fixedExpenseForm = useFixedExpenseForm({
    today,
    selectedDate,
    setSelectedDate,
    currentYear,
    currentMonth,
    selectedMonthStartKey,
    selectedMonthEndKey,
    fixedExpenseAccounts,
    storedFixedExpenseRuleMap,
    storedFixedExpensePaymentsForListByRule,
    isDemoMode,
    hasLoadError,
    setExpenses,
    refreshStoredFixedExpenses,
  });

  const handleOverviewMonthChange = (offset: number) => {
    setSelectedDate(new Date(currentYear, currentMonth + offset, 1));
  };
  const handleUseCustomCategory = (category: { type: InlineEntryType; name: string }) => {
    entryForm.handleUseCustomCategory(category);
    setIsCategoryManagerOpen(false);
  };
  const openCalendarModal = () => {
    setShowCalendarModal(true);
  };
  const closeCalendarModal = () => {
    setShowCalendarModal(false);
  };
  const handleCalendarSelect = (value: Value) => {
    if (!(value instanceof Date)) return;
    setSelectedDate(value);
    setShowCalendarModal(false);
  };
  return (
    <div className="home-page">
      <SideMenu
        displayName={displayName}
        displayEmail={displayEmail}
        isDemoMode={isDemoMode}
      />
      <main className="main column-group">
        <section className="main-header row-group row-group--center row-group--between">
          <h2 className="main-header--title headline--sm">대시보드</h2>
          <Button
            type="button"
            variant="outline" size="sm" icon="left" className="main-header--calendar-button"
            aria-haspopup="dialog"
            onClick={openCalendarModal}
          >
            <AppIcon name="calendar_month" />
            {formatHeaderDate(selectedDate)}
          </Button>
        </section>
        {hasLoadError ? (
          <LoadErrorCard
            title="대시보드를 불러오지 못했어요"
            isRetrying={isDashboardLoading}
            onRetry={retryDashboardLoad}
          />
        ) : (
        <section className="column-group column-group--gap-16">
          <DashboardSummaryCards
            monthlySummary={dashboardMonthlySummary}
            scheduleSummary={dashboardScheduleSummary}
          />
          <DashboardScheduleCard items={dashboardScheduleSummary.items} />
          <div className="main-overview column-group column-group--gap-16">
            <h3 className="main-common-title title--md">등록 / 수정</h3>
            <div className="row-group row-group--stretch row-group--gap-16">
              {/* 달력 */}
              <DashboardCalendarCard
                selectedDateKey={selectedDateKey}
                todayKey={todayKey}
                currentYear={currentYear}
                currentMonth={currentMonth}
                calendarDays={calendarDays}
                dayMap={dayMap}
                items={selectedCalendarItems}
                onMonthChange={handleOverviewMonthChange}
                onDateSelect={setSelectedDate}
              />
              {/* 입력, 수정 */}
              <EntryFormCard
                {...entryForm}
                onOpenCategoryManager={() => setIsCategoryManagerOpen(true)}
                onDeleteCategory={categoryState.deleteCategory}
              />
              {/* 카테고리 지출 비율 */}
              <CategoryRateCard items={categoryExpenseItems} />
            </div>
            <h3 className="main-common-title title--md">특수지출</h3>
            <div className="row-group row-group--stretch row-group--gap-16">
              {/* 적금 */}
              <SavingsCard
                {...savingsForm}
                savingsAccounts={savingsAccounts}
                visibleSavingsAccounts={visibleSavingsAccounts}
                selectedMonthStartKey={selectedMonthStartKey}
                selectedMonthEndKey={selectedMonthEndKey}
              />
              {/* 고정지출 */}
              <FixedExpenseCard
                {...fixedExpenseForm}
                fixedExpenseAccounts={fixedExpenseAccounts}
                visibleFixedExpenseAccounts={visibleFixedExpenseAccounts}
                selectedMonthStartKey={selectedMonthStartKey}
                selectedMonthEndKey={selectedMonthEndKey}
              />
            </div>
          </div>
          {/* 전체 정보 */}
          <h3 className="main-common-title title--md">상세내용</h3>
          <DashboardDetailSection {...detailSelection} />
        </section>
        )}
      </main>

      {showCalendarModal ? (
        <Modal onClose={closeCalendarModal}>
          <div className="calendar-picker">
            <div className="calendar-picker__header">
              <div>
                <p className="calendar-picker__eyebrow label--md">SELECT DATE</p>
                <h2 className="calendar-picker__title title--sm">
                  {formatHeaderDate(selectedDate)}
                </h2>
              </div>
              <Button
                type="button"
                variant="subtle" size="sm" iconOnly
                aria-label="Close calendar"
                onClick={closeCalendarModal}
              >
                <AppIcon name="close" />
              </Button>
            </div>
            <Calendar
              value={selectedDate}
              onChange={handleCalendarSelect}
              calendarType="gregory"
              formatDay={(_, date) => String(date.getDate())}
              locale="ko-KR"
              next2Label={null}
              prev2Label={null}
              showNeighboringMonth
              tileClassName={({ date }) =>
                dayMap[formatDate(date)] ? "react-calendar__tile--has-entry" : null
              }
            />
            <div className="calendar-picker__footer">
              <Button
                type="button"
                variant="outline" size="sm"
                onClick={() => handleCalendarSelect(today)}
              >
                오늘
              </Button>
              <span className="body--sm">{selectedDateKey}</span>
            </div>
          </div>
        </Modal>
      ) : null}
      {isCategoryManagerOpen ? (
        <Modal onClose={() => setIsCategoryManagerOpen(false)} ariaLabelledBy="home-category-manager-title">
          <div className="card">
            <CategoryManager
              headingId="home-category-manager-title"
              heading="내 카테고리 관리"
              categories={categoryState.categories}
              selectedType={entryForm.inlineType}
              isLoading={categoryState.isLoading}
              loadError={categoryState.loadError}
              mutationError={categoryState.mutationError}
              busyKey={categoryState.busyKey}
              onTypeChange={entryForm.handleInlineClassificationChange}
              onRetry={() => void categoryState.reload()}
              onAdd={categoryState.addCategory}
              onRename={categoryState.renameCategory}
              onDelete={categoryState.deleteCategory}
              onToggleFavorite={categoryState.toggleFavorite}
              onUse={handleUseCustomCategory}
            />
            <Button type="button" variant="outline" size="sm" onClick={() => setIsCategoryManagerOpen(false)}>
              닫기
            </Button>
          </div>
        </Modal>
      ) : null}
      {savingsForm.maturingSavingsAccount ? (
        <SavingsMaturityModal
          maturingSavingsAccount={savingsForm.maturingSavingsAccount}
          currentMonth={currentMonth}
          isSavingsDeleting={savingsForm.isSavingsDeleting}
          setMaturingSavingsAccount={savingsForm.setMaturingSavingsAccount}
          handleSavingsMaturity={savingsForm.handleSavingsMaturity}
        />
      ) : null}
      {!isAuthResolved || isDashboardLoading ? (
        <Loading message="대시보드를 불러오는 중입니다" variant="overlay" />
      ) : null}
    </div>
  );
}
