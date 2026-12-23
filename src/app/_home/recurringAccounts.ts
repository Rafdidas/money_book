import { savingsCategory } from "./constants";
import {
  getEffectiveActivePayments,
  isLegacyRecurringPaused,
  type RecurringPaymentRecord,
} from "./recurringPayments";
import type { FixedExpenseAccount, SavingsAccount } from "./types";
import { getFallbackSavingsMeta, parseFixedExpenseMemo, parseSavingsMemo } from "./utils";
import type { Expense } from "@/types/expense";
import type {
  FixedExpensePayment,
  FixedExpenseRule,
  SavingsAccount as StoredSavingsAccount,
  SavingsPayment,
} from "@/types/recurring";
import { formatDate } from "@/utils/date";

type BaseInput = {
  expenses: Expense[];
  today: Date;
  currentYear: number;
  currentMonth: number;
};

// 계좌별 납입 누적액. 같은 날짜의 중복 기록은 최신 한 건만 센다.
export const sumSavingsPaidByAccount = (
  payments: (RecurringPaymentRecord & { savings_account_id: string; amount: number })[],
) =>
  getEffectiveActivePayments(payments, (payment) => payment.savings_account_id).reduce(
    (totals, payment) =>
      totals.set(
        payment.savings_account_id,
        (totals.get(payment.savings_account_id) ?? 0) + payment.amount,
      ),
    new Map<string, number>(),
  );

// 메모 방식(legacy) 적금과 계좌 방식(new) 적금을 합쳐 만기일 순으로 돌려준다.
export const buildSavingsAccounts = ({
  expenses,
  storedSavingsAccounts,
  storedSavingsPaymentsByAccount,
  storedSavingsPaidTotals,
  today,
  currentYear,
  currentMonth,
}: BaseInput & {
  storedSavingsAccounts: StoredSavingsAccount[];
  storedSavingsPaymentsByAccount: ReadonlyMap<string, SavingsPayment[]>;
  // 조회 범위와 무관한 오늘까지의 납입 누적액. 읽지 못했으면 null.
  storedSavingsPaidTotals: ReadonlyMap<string, number> | null;
}): SavingsAccount[] => {
  const todayKey = formatDate(today);
  const selectedMonthStartKey = formatDate(new Date(currentYear, currentMonth, 1));
  const grouped = expenses.reduce<Record<string, SavingsAccount>>((acc, item) => {
    const parsedMeta = parseSavingsMemo(item.memo);
    if (
      item.type !== "expense" ||
      (!parsedMeta && !item.category.includes("적금"))
    ) {
      return acc;
    }
    const meta = parsedMeta ?? getFallbackSavingsMeta(item);

    if (!acc[meta.id]) {
      acc[meta.id] = {
        ...meta,
        source: "legacy",
        items: [],
        currentAmount: meta.initialAmount,
        monthlyPayment: item.amount,
        nextPaymentDate: item.date,
      };
    }
    acc[meta.id].items.push(item);
    acc[meta.id].monthlyPayment = item.amount;
    if (item.date > acc[meta.id].maturityDate) {
      acc[meta.id].maturityDate = item.date;
    }
    return acc;
  }, {});

  const legacyAccountItems = Object.values(grouped)
    .map((account) => {
      const sortedItems = [...account.items].sort((left, right) =>
        left.date.localeCompare(right.date),
      );
      const paidAmount = sortedItems
        .filter((item) => item.date <= todayKey && !isLegacyRecurringPaused(item))
        .reduce((sum, item) => sum + item.amount, 0);
      const nextPayment =
        sortedItems.find((item) => item.date >= todayKey) ?? sortedItems.at(-1);
      const selectedMonthPayment =
        sortedItems.find((item) => item.date >= selectedMonthStartKey) ?? sortedItems.at(-1);
      return {
        ...account,
        items: sortedItems,
        currentAmount: account.initialAmount + paidAmount,
        monthlyPayment: selectedMonthPayment?.amount ?? account.monthlyPayment,
        nextPaymentDate: nextPayment?.date ?? account.maturityDate,
      };
    });

  const storedAccountItems = storedSavingsAccounts.map<SavingsAccount>((account) => {
    const activePayments = storedSavingsPaymentsByAccount.get(account.id) ?? [];
    const items: Expense[] = activePayments.map((payment) => ({
      id: payment.id,
      user_id: payment.user_id,
      amount: payment.amount,
      type: "expense",
      entry_type: "savings",
      category: savingsCategory,
      memo: account.name,
      date: payment.payment_date,
      created_at: payment.created_at,
    }));
    const nextPayment =
      activePayments.find((payment) => payment.payment_date >= todayKey) ??
      activePayments.at(-1);
    const selectedMonthPayment =
      activePayments.find((payment) => payment.payment_date >= selectedMonthStartKey) ??
      activePayments.at(-1);
    const maturityDate =
      account.maturity_date ?? activePayments.at(-1)?.payment_date ?? account.start_date;

    return {
      id: account.id,
      name: account.name,
      paymentDay: account.payment_day,
      maturityDate,
      initialAmount: account.initial_amount,
      hasNoMaturity: account.has_no_maturity,
      source: "new",
      status: account.status,
      items,
      currentAmount: storedSavingsPaidTotals
        ? account.initial_amount + (storedSavingsPaidTotals.get(account.id) ?? 0)
        : null,
      monthlyPayment: selectedMonthPayment?.amount ?? account.monthly_amount,
      nextPaymentDate: nextPayment?.payment_date ?? maturityDate,
    };
  });

  return [...legacyAccountItems, ...storedAccountItems].sort((left, right) =>
    left.maturityDate.localeCompare(right.maturityDate),
  );
};

// 메모 방식과 규칙 방식 고정지출을 합쳐 지출일, 이름 순으로 돌려준다.
export const buildFixedExpenseAccounts = ({
  expenses,
  storedFixedExpenseRules,
  storedFixedExpensePaymentsByRule,
  today,
  currentYear,
  currentMonth,
}: BaseInput & {
  storedFixedExpenseRules: FixedExpenseRule[];
  storedFixedExpensePaymentsByRule: ReadonlyMap<string, FixedExpensePayment[]>;
}): FixedExpenseAccount[] => {
  const todayKey = formatDate(today);
  const selectedMonthStartKey = formatDate(new Date(currentYear, currentMonth, 1));
  const grouped = expenses.reduce<Record<string, FixedExpenseAccount>>((acc, item) => {
    const meta = parseFixedExpenseMemo(item.memo);
    if (!meta) return acc;

    if (!acc[meta.id]) {
      acc[meta.id] = {
        ...meta,
        source: "legacy",
        items: [],
        monthlyAmount: item.amount,
        nextPaymentDate: item.date,
      };
    }
    acc[meta.id].items.push(item);
    if (item.date > acc[meta.id].endDate) {
      acc[meta.id].endDate = item.date;
    }
    return acc;
  }, {});

  const legacyRuleItems = Object.values(grouped)
    .map((account) => {
      const sortedItems = [...account.items].sort((left, right) =>
        left.date.localeCompare(right.date),
      );
      const nextPayment =
        sortedItems.find((item) => item.date >= todayKey) ?? sortedItems.at(-1);
      const selectedMonthPayment =
        sortedItems.find((item) => item.date >= selectedMonthStartKey) ?? sortedItems.at(-1);
      return {
        ...account,
        items: sortedItems,
        monthlyAmount: selectedMonthPayment?.amount ?? account.monthlyAmount,
        nextPaymentDate: nextPayment?.date ?? account.endDate,
      };
    });

  const storedRuleItems = storedFixedExpenseRules.map<FixedExpenseAccount>((rule) => {
    const activePayments = storedFixedExpensePaymentsByRule.get(rule.id) ?? [];
    const items: Expense[] = activePayments.map((payment) => ({
      id: payment.id,
      user_id: payment.user_id,
      amount: payment.amount,
      type: "expense",
      entry_type: "expense",
      category: rule.category || rule.name,
      memo: rule.name,
      date: payment.payment_date,
      created_at: payment.created_at,
    }));
    const nextPayment =
      activePayments.find((payment) => payment.payment_date >= todayKey) ??
      activePayments.at(-1);
    const selectedMonthPayment =
      activePayments.find((payment) => payment.payment_date >= selectedMonthStartKey) ??
      activePayments.at(-1);
    const endDate =
      rule.end_date ?? activePayments.at(-1)?.payment_date ?? rule.start_date;

    return {
      id: rule.id,
      name: rule.name,
      paymentDay: rule.payment_day,
      endDate,
      hasNoEndDate: rule.has_no_end_date,
      source: "new",
      items,
      monthlyAmount: selectedMonthPayment?.amount ?? rule.amount,
      nextPaymentDate: nextPayment?.payment_date ?? endDate,
    };
  });

  return [...legacyRuleItems, ...storedRuleItems].sort(
    (left, right) =>
      left.paymentDay - right.paymentDay || left.name.localeCompare(right.name, "ko"),
  );
};

// 선택 월에 납입(지출) 내역이 있는 계좌만 남긴다. 계좌 방식은 취소된 납입도 센다.
export const filterAccountsForMonth = <
  T extends { id: string; source: "legacy" | "new"; items: Expense[] },
>(
  accounts: T[],
  paymentsForListByOwner: ReadonlyMap<string, { payment_date: string }[]>,
  monthStartKey: string,
  monthEndKey: string,
) =>
  accounts.filter((account) =>
    account.source === "new"
      ? (paymentsForListByOwner.get(account.id) ?? []).some(
          (payment) =>
            payment.payment_date >= monthStartKey &&
            payment.payment_date <= monthEndKey,
        )
      : account.items.some(
          (item) => item.date >= monthStartKey && item.date <= monthEndKey,
        ),
  );
