import { defaultCategoryOptionsByType, savingsCategory } from "./constants";
import { filterDetailItemsByCategories } from "./dashboardSummary";
import type { DashboardExpense } from "./recurringPayments";
import type { CategoryExpenseSlice, InlineEntryType } from "./types";
import { getVisibleMemo, isInvestmentItem, isSavingsItem } from "./utils";
import type { Expense } from "@/types/expense";
import type {
  FixedExpensePayment,
  FixedExpenseRule,
  PaymentStatus,
  SavingsAccount as StoredSavingsAccount,
  SavingsPayment,
} from "@/types/recurring";

export type DetailSortKey = "category" | "type" | "amount" | "memo" | "date";
export type DetailSort = {
  key: DetailSortKey;
  direction: "asc" | "desc";
} | null;

export const getInlineCategoryOptions = (type: InlineEntryType) =>
  defaultCategoryOptionsByType[type];

export const getInlineEntryType = (expense: Expense): InlineEntryType => {
  if (expense.entry_type) return expense.entry_type;
  if (expense.type === "income") return "income";
  if (isSavingsItem(expense)) return "savings";
  if (isInvestmentItem(expense)) return "investment";
  return "expense";
};

export const getDetailTypeLabel = (expense: Expense) => {
  const type = getInlineEntryType(expense);
  if (type === "income") return "수입";
  if (type === "savings") return "저축";
  if (type === "investment") return "투자";
  return "지출";
};

// 저장된 납입 내역을 화면 내역 형태로 바꾼다. 상태 판정은 호출부가 정한다.
export const toSavingsExpenseItems = (
  payments: SavingsPayment[],
  accountMap: ReadonlyMap<string, StoredSavingsAccount>,
  getStatus: (payment: SavingsPayment) => PaymentStatus,
): DashboardExpense[] =>
  payments.map((payment) => {
    const account = accountMap.get(payment.savings_account_id);

    return {
      id: payment.id,
      user_id: payment.user_id,
      amount: payment.amount,
      type: "expense",
      entry_type: "savings",
      category: savingsCategory,
      memo: account?.name ?? "적금",
      date: payment.payment_date,
      status: getStatus(payment),
      created_at: payment.created_at,
    };
  });

export const toFixedExpenseItems = (
  payments: FixedExpensePayment[],
  ruleMap: ReadonlyMap<string, FixedExpenseRule>,
  getStatus: (payment: FixedExpensePayment) => PaymentStatus,
): DashboardExpense[] =>
  payments.map((payment) => {
    const rule = ruleMap.get(payment.fixed_expense_rule_id);

    return {
      id: payment.id,
      user_id: payment.user_id,
      amount: payment.amount,
      type: "expense",
      entry_type: "expense",
      category: rule?.category || rule?.name || "고정지출",
      memo: rule?.name ?? "고정지출",
      date: payment.payment_date,
      status: getStatus(payment),
      created_at: payment.created_at,
    };
  });

export const getCategoryExpenseItems = (monthlyExpenses: Expense[]): CategoryExpenseSlice[] => {
  const categoryTotals = monthlyExpenses
    .filter(
      (item) => item.type === "expense" && !isSavingsItem(item) && !isInvestmentItem(item),
    )
    .reduce<Record<string, number>>((acc, item) => {
      acc[item.category] = (acc[item.category] || 0) + item.amount;
      return acc;
    }, {});
  const totalAmount = Object.values(categoryTotals).reduce(
    (sum, amount) => sum + amount,
    0,
  );

  return Object.entries(categoryTotals)
    .map(([category, amount]) => ({
      category,
      amount,
      percentage: totalAmount ? (amount / totalAmount) * 100 : 0,
    }))
    .sort((left, right) => right.amount - left.amount);
};

export const getSortedDetailItems = (
  monthlyItems: DashboardExpense[],
  categories: readonly string[],
  detailSort: DetailSort,
) => {
  const items = [
    ...filterDetailItemsByCategories(monthlyItems, categories),
  ];

  return items.sort((left, right) => {
    if (detailSort) {
      const multiplier = detailSort.direction === "asc" ? 1 : -1;

      if (detailSort.key === "amount") {
        const amountDiff = (left.amount - right.amount) * multiplier;
        if (amountDiff !== 0) return amountDiff;
      } else {
        const leftValue =
          detailSort.key === "type"
            ? getDetailTypeLabel(left)
            : detailSort.key === "memo"
              ? getVisibleMemo(left.memo)
              : left[detailSort.key];
        const rightValue =
          detailSort.key === "type"
            ? getDetailTypeLabel(right)
            : detailSort.key === "memo"
              ? getVisibleMemo(right.memo)
              : right[detailSort.key];
        const valueDiff = leftValue.localeCompare(rightValue, "ko") * multiplier;
        if (valueDiff !== 0) return valueDiff;
      }
    }

    const dateDiff = new Date(right.date).getTime() - new Date(left.date).getTime();
    if (dateDiff !== 0) return dateDiff;
    return right.created_at.localeCompare(left.created_at);
  });
};
