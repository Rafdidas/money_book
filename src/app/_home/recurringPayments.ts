import {
  fixedExpenseMetaPattern,
  recurringPauseMarker,
  recurringPausePattern,
  savingsMetaPattern,
} from "./constants";
import type { Expense } from "@/types/expense";
import type { PaymentStatus } from "@/types/recurring";

export type RecurringPaymentRecord = {
  id: string;
  payment_date: string;
  status: PaymentStatus;
  created_at: string;
};

export type DashboardExpense = Expense & {
  status?: PaymentStatus;
};

const getLatestPayment = <T extends RecurringPaymentRecord>(payments: T[]) =>
  [...payments].sort((left, right) => {
    const createdDiff = right.created_at.localeCompare(left.created_at);
    if (createdDiff !== 0) return createdDiff;
    return right.id.localeCompare(left.id);
  })[0];

export const getEffectiveActivePayments = <T extends RecurringPaymentRecord>(
  payments: T[],
  getOwnerId: (payment: T) => string,
) => {
  const grouped = new Map<string, T[]>();

  payments
    .filter((payment) => payment.status !== "cancelled")
    .forEach((payment) => {
      const key = `${getOwnerId(payment)}:${payment.payment_date}`;
      const group = grouped.get(key) ?? [];
      group.push(payment);
      grouped.set(key, group);
    });

  return Array.from(grouped.values())
    .map((group) => getLatestPayment(group))
    .filter((payment): payment is T => Boolean(payment));
};

export const getEffectivePausedPayments = <T extends RecurringPaymentRecord>(
  payments: T[],
  getOwnerId: (payment: T) => string,
) => {
  const grouped = new Map<string, T[]>();

  payments.forEach((payment) => {
    const key = `${getOwnerId(payment)}:${payment.payment_date}`;
    const group = grouped.get(key) ?? [];
    group.push(payment);
    grouped.set(key, group);
  });

  return Array.from(grouped.values())
    .filter((group) => !hasActivePayment(group))
    .map((group) => getLatestPayment(group.filter((payment) => payment.status === "cancelled")))
    .filter((payment): payment is T => Boolean(payment));
};

const getPaymentsByDate = <T extends RecurringPaymentRecord>(payments: T[]) => {
  const grouped = new Map<string, T[]>();

  payments.forEach((payment) => {
    const group = grouped.get(payment.payment_date) ?? [];
    group.push(payment);
    grouped.set(payment.payment_date, group);
  });

  return Array.from(grouped.values());
};

export const hasActivePayment = (payments: RecurringPaymentRecord[]) =>
  payments.some((payment) => payment.status !== "cancelled");

export const getRestorablePaymentIds = (payments: RecurringPaymentRecord[]) =>
  getPaymentsByDate(payments)
    .filter((group) => !hasActivePayment(group))
    .map((group) => getLatestPayment(group.filter((payment) => payment.status === "cancelled")))
    .filter((payment): payment is RecurringPaymentRecord => Boolean(payment))
    .map((payment) => payment.id);

export const isLegacyRecurringPaused = (item: Expense) =>
  Boolean(item.memo.match(recurringPausePattern));

export const getMemoWithPauseState = (memo: string, isPaused: boolean) => {
  const cleanMemo = memo.replace(recurringPausePattern, "").trim();
  if (!isPaused) return cleanMemo;

  const savingsMatch = cleanMemo.match(savingsMetaPattern)?.[0];
  const fixedExpenseMatch = cleanMemo.match(fixedExpenseMetaPattern)?.[0];
  const metaMatch = savingsMatch ?? fixedExpenseMatch;

  if (!metaMatch) return `${cleanMemo} ${recurringPauseMarker}`.trim();

  const visibleMemo = cleanMemo.replace(metaMatch, "").trim();
  return `${visibleMemo} ${recurringPauseMarker} ${metaMatch.trim()}`.trim();
};

export const mapLegacyPausedExpense = (item: Expense): DashboardExpense => ({
  ...item,
  status: "cancelled",
});

// 소유자(적금 계좌·고정지출 규칙)별로 묶고 납입일 오름차순으로 정렬한다.
export const groupPaymentsByOwner = <T extends RecurringPaymentRecord>(
  payments: T[],
  getOwnerId: (payment: T) => string,
) => {
  const grouped = new Map<string, T[]>();

  payments.forEach((payment) => {
    const group = grouped.get(getOwnerId(payment)) ?? [];
    group.push(payment);
    grouped.set(getOwnerId(payment), group);
  });

  grouped.forEach((group) => {
    group.sort((left, right) =>
      left.payment_date.localeCompare(right.payment_date),
    );
  });

  return grouped;
};

// 시작일과 종료일(둘 다 포함) 사이의 내역만 남긴다. 날짜는 YYYY-MM-DD.
export const getItemsInRange = (items: Expense[], startKey: string, endKey: string) =>
  items
    .filter((item) => item.date >= startKey && item.date <= endKey);
