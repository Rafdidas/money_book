"use client";

import {
  useCallback,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useAppAlert } from "@/components/app-alert/AppAlertProvider";
import {
  createExpenses,
  deleteExpenses,
  updateExpense,
} from "@/lib/api/expense";
import {
  cancelFutureFixedExpensePayments,
  createFixedExpensePayments,
  createFixedExpenseRule,
  deleteFixedExpenseRule,
  updateFixedExpenseRule,
  updateFixedExpensePayments,
} from "@/lib/api/fixedExpense";
import { DEMO_USER_ID, writeDemoExpenses } from "@/lib/demo";
import type { Expense } from "@/types/expense";
import type {
  FixedExpensePayment,
  FixedExpenseRule,
} from "@/types/recurring";
import { formatDate } from "@/utils/date";
import { parseFormattedNumber } from "@/utils/numberInput";
import {
  getItemsInRange,
  getMemoWithPauseState,
  getRestorablePaymentIds,
  hasActivePayment,
  isLegacyRecurringPaused,
} from "./recurringPayments";
import {
  hasSameRecurringFormValues,
  mergeRecurringFormValues,
  type FilledRecurringForm,
  type RecurringFormValues,
} from "./recurringFormMerge";
import type {
  ExpenseFormData,
  FixedExpenseAccount,
  FixedExpenseMeta,
  InlineFormMode,
} from "./types";
import {
  encodeFixedExpenseMemo,
  getNextMonthPaymentChangeMessage,
  getOpenEndedSavingsDate,
  getSavingsPaymentDates,
} from "./utils";

type UseFixedExpenseFormOptions = {
  today: Date;
  selectedDate: Date;
  setSelectedDate: Dispatch<SetStateAction<Date>>;
  currentYear: number;
  currentMonth: number;
  selectedMonthStartKey: string;
  selectedMonthEndKey: string;
  fixedExpenseAccounts: FixedExpenseAccount[];
  storedFixedExpenseRuleMap: ReadonlyMap<string, FixedExpenseRule>;
  storedFixedExpensePaymentsForListByRule: ReadonlyMap<string, FixedExpensePayment[]>;
  isDemoMode: boolean;
  hasLoadError: boolean;
  setExpenses: Dispatch<SetStateAction<Expense[]>>;
  refreshStoredFixedExpenses: () => Promise<void>;
};

const getFixedExpenseFormValues = (account: FixedExpenseAccount): RecurringFormValues => ({
  amount: account.monthlyAmount.toLocaleString(),
  day: String(account.paymentDay),
  date: account.endDate,
  hasNoDate: account.hasNoEndDate,
  name: account.name,
  currentAmount: "",
});

// 고정지출 폼·메뉴의 상태와 저장. 본문이 언마운트돼도 입력이 남도록 HomeClient에서 호출한다.
export function useFixedExpenseForm({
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
}: UseFixedExpenseFormOptions) {
  const { alert, confirm } = useAppAlert();
  const [fixedExpenseFormMode, setFixedExpenseFormMode] = useState<InlineFormMode>("create");
  const [fixedExpenseEditingId, setFixedExpenseEditingId] = useState("");
  const [fixedExpenseAmount, setFixedExpenseAmount] = useState("");
  const [fixedExpensePaymentDay, setFixedExpensePaymentDay] = useState("1");
  const [fixedExpenseEndDate, setFixedExpenseEndDate] = useState(formatDate(today));
  const [fixedExpenseHasNoEndDate, setFixedExpenseHasNoEndDate] = useState(false);
  const [fixedExpenseStartsThisMonth, setFixedExpenseStartsThisMonth] = useState(true);
  const [fixedExpenseName, setFixedExpenseName] = useState("");
  const [isFixedExpenseSubmitting, setIsFixedExpenseSubmitting] = useState(false);
  const [isFixedExpenseDeleting, setIsFixedExpenseDeleting] = useState(false);
  const [isFixedExpenseSkipping, setIsFixedExpenseSkipping] = useState(false);
  const [openFixedExpensePauseMenuId, setOpenFixedExpensePauseMenuId] = useState("");
  const selectedFixedExpenseAccount =
    fixedExpenseAccounts.find((account) => account.id === fixedExpenseEditingId) ?? null;

  // 수정 폼을 마지막으로 채운 값. 비어 있으면 다음에 계좌 값으로 모두 채운다.
  const [filledForm, setFilledForm] = useState<FilledRecurringForm | null>(null);

  const resetFixedExpenseCreateForm = useCallback(() => {
    setFilledForm(null);
    setFixedExpenseAmount("");
    setFixedExpensePaymentDay("1");
    setFixedExpenseEndDate(formatDate(selectedDate));
    setFixedExpenseHasNoEndDate(false);
    setFixedExpenseStartsThisMonth(true);
    setFixedExpenseName("");
  }, [selectedDate]);

  const applyFixedExpenseFormValues = (values: RecurringFormValues) => {
    setFixedExpenseAmount(values.amount);
    setFixedExpensePaymentDay(values.day);
    setFixedExpenseEndDate(values.date);
    setFixedExpenseHasNoEndDate(values.hasNoDate);
    setFixedExpenseName(values.name);
  };

  // 조회에 실패하면 목록이 비므로, 다시 불러올 때까지 선택과 입력을 그대로 둔다.
  if (fixedExpenseFormMode === "edit" && !hasLoadError) {
    const nextAccount = selectedFixedExpenseAccount ?? fixedExpenseAccounts[0];

    if (!nextAccount) {
      setFixedExpenseEditingId("");
      setFixedExpenseFormMode("create");
      resetFixedExpenseCreateForm();
    } else {
      if (nextAccount.id !== fixedExpenseEditingId) {
        setFixedExpenseEditingId(nextAccount.id);
      }
      const values = getFixedExpenseFormValues(nextAccount);
      if (filledForm?.id !== nextAccount.id) {
        setFilledForm({ id: nextAccount.id, values });
        applyFixedExpenseFormValues(values);
        setFixedExpenseStartsThisMonth(true);
      } else if (!hasSameRecurringFormValues(filledForm.values, values)) {
        // 같은 계좌의 값이 바뀌면(월 이동 등) 사용자가 고치지 않은 칸만 따라간다.
        setFilledForm({ id: nextAccount.id, values });
        applyFixedExpenseFormValues(
          mergeRecurringFormValues(
            {
              amount: fixedExpenseAmount,
              day: fixedExpensePaymentDay,
              date: fixedExpenseEndDate,
              hasNoDate: fixedExpenseHasNoEndDate,
              name: fixedExpenseName,
              currentAmount: "",
            },
            filledForm.values,
            values,
          ),
        );
      }
    }
  }

  const handleFixedExpenseModeChange = (mode: InlineFormMode) => {
    setFixedExpenseFormMode(mode);
    setFixedExpenseStartsThisMonth(true);
    if (mode === "create") {
      setFixedExpenseEditingId("");
      resetFixedExpenseCreateForm();
    } else if (!fixedExpenseEditingId && fixedExpenseAccounts[0]) {
      setFixedExpenseEditingId(fixedExpenseAccounts[0].id);
    }
  };
  const handleFixedExpenseStartMonthChange = (checked: boolean) => {
    setFixedExpenseStartsThisMonth(checked);
    if (!checked) {
      alert(getNextMonthPaymentChangeMessage(selectedDate));
    }
  };
  const persistFixedExpenseDeletion = async (account: FixedExpenseAccount) => {
    const ids = account.items.map((item) => item.id);
    if (isDemoMode) {
      setExpenses((prev) => {
        const next = prev.filter((item) => !ids.includes(item.id));
        writeDemoExpenses(next);
        return next;
      });
      return;
    }

    if (account.source === "new") {
      await deleteFixedExpenseRule(account.id);
      await refreshStoredFixedExpenses();
      return;
    }

    await deleteExpenses(ids);
    setExpenses((prev) => prev.filter((item) => !ids.includes(item.id)));
  };
  const persistFixedExpenseReplacement = async (
    account: FixedExpenseAccount,
    changeStartDateKey: string,
    nextMemo: string,
    nextCategory: string,
  ) => {
    const keptItems = account.items.filter((item) => item.date < changeStartDateKey);
    const replacedItems = account.items.filter((item) => item.date >= changeStartDateKey);
    const keptIds = new Set(keptItems.map((item) => item.id));
    const replacedIds = new Set(replacedItems.map((item) => item.id));

    if (isDemoMode) {
      setExpenses((prev) => {
        const next = prev
          .filter((item) => !replacedIds.has(item.id))
          .map((item) =>
            keptIds.has(item.id) ? { ...item, category: nextCategory, memo: nextMemo } : item,
          );
        writeDemoExpenses(next);
        return next;
      });
      return;
    }

    await deleteExpenses(replacedItems.map((item) => item.id));
    await Promise.all(
      keptItems.map((item) =>
        updateExpense(item.id, {
          amount: item.amount,
          category: nextCategory,
          memo: nextMemo,
          date: item.date,
          type: item.type,
          entry_type: item.entry_type,
        }),
      ),
    );
    setExpenses((prev) =>
      prev
        .filter((item) => !replacedIds.has(item.id))
        .map((item) =>
          keptIds.has(item.id) ? { ...item, category: nextCategory, memo: nextMemo } : item,
        ),
    );
  };
  const getSelectedMonthItems = (items: Expense[]) =>
    getItemsInRange(items, selectedMonthStartKey, selectedMonthEndKey);

  const getSelectedMonthItemIds = (items: Expense[]) =>
    getSelectedMonthItems(items).map((item) => item.id);

  const getSelectedMonthFixedExpensePayments = (account: FixedExpenseAccount) => {
    if (account.source !== "new") return [];

    return (storedFixedExpensePaymentsForListByRule.get(account.id) ?? []).filter(
      (payment) =>
        payment.payment_date >= selectedMonthStartKey &&
        payment.payment_date <= selectedMonthEndKey,
    );
  };

  const isFixedExpensePausedForSelectedMonth = (account: FixedExpenseAccount) =>
    account.source === "new"
      ? getSelectedMonthFixedExpensePayments(account).length > 0 &&
        !hasActivePayment(getSelectedMonthFixedExpensePayments(account))
      : getSelectedMonthItems(account.items).length > 0 &&
        getSelectedMonthItems(account.items).every(isLegacyRecurringPaused);

  const handleFixedExpensePauseToggle = async (account: FixedExpenseAccount) => {
    const selectedPayments = getSelectedMonthFixedExpensePayments(account);
    const isPaused = selectedPayments.length > 0 && !hasActivePayment(selectedPayments);
    const itemIds =
      account.source === "new"
        ? isPaused
          ? getRestorablePaymentIds(selectedPayments)
          : selectedPayments
              .filter((payment) => payment.status !== "cancelled")
              .map((payment) => payment.id)
        : getSelectedMonthItemIds(account.items);

    if (!itemIds.length) {
      alert(
        isPaused
          ? "이번 달 일시정지를 취소할 고정지출 내역이 없습니다."
          : "이번 달 일시정지할 고정지출 내역이 없습니다.",
      );
      return;
    }

    const confirmed = await confirm(
      isPaused
        ? "이번 달 고정지출 일시정지를 취소할까요?"
        : "이번 달 고정지출을 일시정지할까요?",
    );
    if (!confirmed) return;

    setIsFixedExpenseSkipping(true);
    setOpenFixedExpensePauseMenuId("");

    try {
      if (account.source === "new" && !isDemoMode) {
        await updateFixedExpensePayments(itemIds, {
          status: isPaused ? "scheduled" : "cancelled",
          paid_at: null,
        });
        await refreshStoredFixedExpenses();
      } else {
        const targetIds = new Set(itemIds);
        if (isDemoMode) {
          setExpenses((prev) => {
            const next = prev.map((item) =>
              targetIds.has(item.id)
                ? { ...item, memo: getMemoWithPauseState(item.memo, !isPaused) }
                : item,
            );
            writeDemoExpenses(next);
            return next;
          });
        } else {
          await Promise.all(
            getSelectedMonthItems(account.items).map((item) =>
              updateExpense(item.id, {
                amount: item.amount,
                category: item.category,
                memo: getMemoWithPauseState(item.memo, !isPaused),
                date: item.date,
                type: item.type,
                entry_type: item.entry_type,
              }),
            ),
          );
          setExpenses((prev) =>
            prev.map((item) =>
              targetIds.has(item.id)
                ? { ...item, memo: getMemoWithPauseState(item.memo, !isPaused) }
                : item,
            ),
          );
        }
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "고정지출 일시정지 중 오류가 발생했습니다.";
      alert(message);
    } finally {
      setIsFixedExpenseSkipping(false);
    }
  };

  const handleFixedExpenseSubmit = async () => {
    const amount = parseFormattedNumber(fixedExpenseAmount);
    const paymentDay = Number(fixedExpensePaymentDay);
    const name = fixedExpenseName.trim();
    const endDate = new Date(`${fixedExpenseEndDate}T00:00:00`);

    if (!amount || amount <= 0) {
      alert("지출 금액을 입력해주세요.");
      return;
    }
    if (!paymentDay || paymentDay < 1 || paymentDay > 31) {
      alert("지출일을 1일부터 31일 중에서 선택해주세요.");
      return;
    }
    if (!fixedExpenseHasNoEndDate && (!fixedExpenseEndDate || Number.isNaN(endDate.getTime()))) {
      alert("지출기한을 선택해주세요.");
      return;
    }
    if (!name) {
      alert("지출 이름을 입력해주세요.");
      return;
    }

    const firstLoadedDate =
      fixedExpenseFormMode === "edit" && selectedFixedExpenseAccount?.items[0]
        ? new Date(`${selectedFixedExpenseAccount.items[0].date}T00:00:00`)
        : selectedDate;
    // 규칙 방식 수정은 조회된 첫 납입이 아니라 저장된 시작일을 쓴다.
    const storedStartDate =
      fixedExpenseFormMode === "edit" && selectedFixedExpenseAccount?.source === "new"
        ? storedFixedExpenseRuleMap.get(selectedFixedExpenseAccount.id)?.start_date
        : undefined;
    const originalStartDate = storedStartDate
      ? new Date(`${storedStartDate}T00:00:00`)
      : firstLoadedDate;
    const changeStartDate =
      fixedExpenseFormMode === "edit"
        ? new Date(currentYear, currentMonth + (fixedExpenseStartsThisMonth ? 0 : 1), 1)
        : originalStartDate;
    if (!fixedExpenseHasNoEndDate && endDate < new Date(formatDate(changeStartDate))) {
      alert("지출기한은 첫 지출월 이후로 선택해주세요.");
      return;
    }

    const fixedEndDate = fixedExpenseHasNoEndDate
      ? // 시작일이 오래돼도 생성 기간이 줄지 않도록 조회된 첫 납입일과 비교해 늦은 쪽부터 센다.
        getOpenEndedSavingsDate(
          originalStartDate > firstLoadedDate ? originalStartDate : firstLoadedDate,
        )
      : fixedExpenseEndDate;
    const meta: FixedExpenseMeta = {
      id:
        fixedExpenseFormMode === "edit" && selectedFixedExpenseAccount
          ? selectedFixedExpenseAccount.id
          : `fixed-expense-${Date.now()}`,
      name,
      paymentDay,
      endDate: fixedEndDate,
      hasNoEndDate: fixedExpenseHasNoEndDate,
    };
    const paymentDates = getSavingsPaymentDates(changeStartDate, paymentDay, fixedEndDate);
    if (!paymentDates.length) {
      alert("추가할 고정지출 내역이 없습니다.");
      return;
    }

    const memo = encodeFixedExpenseMemo(meta);
    const payloads: ExpenseFormData[] = paymentDates.map((date) => ({
      amount,
      category: name,
      memo,
      date,
      type: "expense",
      entry_type: "expense",
    }));

    try {
      setIsFixedExpenseSubmitting(true);
      if (fixedExpenseFormMode === "edit") {
        if (!selectedFixedExpenseAccount) {
          alert("수정할 고정지출을 선택해주세요.");
          return;
        }
        if (selectedFixedExpenseAccount.source === "new") {
          await updateFixedExpenseRule(selectedFixedExpenseAccount.id, {
            name,
            amount,
            category: name,
            payment_day: paymentDay,
            end_date: fixedExpenseHasNoEndDate ? null : fixedExpenseEndDate,
            has_no_end_date: fixedExpenseHasNoEndDate,
            status: "active",
          });
          await cancelFutureFixedExpensePayments(
            selectedFixedExpenseAccount.id,
            formatDate(changeStartDate),
          );
          await createFixedExpensePayments(
            paymentDates.map((date) => ({
              fixed_expense_rule_id: selectedFixedExpenseAccount.id,
              amount,
              payment_date: date,
            })),
          );
          await refreshStoredFixedExpenses();
        } else {
          await persistFixedExpenseReplacement(
            selectedFixedExpenseAccount,
            formatDate(changeStartDate),
            memo,
            name,
          );
        }
      }

      if (isDemoMode) {
        const createdAt = new Date().toISOString();
        const demoItems: Expense[] = payloads.map((payload, index) => ({
          id: `demo-${meta.id}-${index}-${Date.now()}`,
          user_id: DEMO_USER_ID,
          created_at: createdAt,
          ...payload,
        }));
        setExpenses((prev) => {
          const next = [...demoItems, ...prev];
          writeDemoExpenses(next);
          return next;
        });
      } else if (fixedExpenseFormMode === "create") {
        const rule = await createFixedExpenseRule({
          name,
          amount,
          category: name,
          payment_day: paymentDay,
          start_date: formatDate(originalStartDate),
          end_date: fixedExpenseHasNoEndDate ? null : fixedExpenseEndDate,
          has_no_end_date: fixedExpenseHasNoEndDate,
        });
        await createFixedExpensePayments(
          paymentDates.map((date) => ({
            fixed_expense_rule_id: rule.id,
            amount,
            payment_date: date,
          })),
        );
        await refreshStoredFixedExpenses();
      } else if (selectedFixedExpenseAccount?.source === "legacy") {
        const saved = await createExpenses(payloads);
        setExpenses((prev) => [...prev, ...(saved || [])]);
      }

      setSelectedDate(new Date(`${paymentDates[0]}T00:00:00`));
      setFixedExpenseFormMode("create");
      setFixedExpenseEditingId("");
      resetFixedExpenseCreateForm();
    } catch (error) {
      const message = error instanceof Error ? error.message : "고정지출 저장 중 오류가 발생했습니다.";
      alert(message);
    } finally {
      setIsFixedExpenseSubmitting(false);
    }
  };
  const handleFixedExpenseDelete = async () => {
    if (!selectedFixedExpenseAccount) {
      alert("삭제할 고정지출을 선택해주세요.");
      return;
    }

    const confirmed = await confirm("선택한 고정지출과 예정 지출 내역을 모두 삭제할까요?");
    if (!confirmed) return;

    try {
      setIsFixedExpenseDeleting(true);
      await persistFixedExpenseDeletion(selectedFixedExpenseAccount);
      setFixedExpenseEditingId("");
      setFixedExpenseFormMode("create");
      resetFixedExpenseCreateForm();
    } catch (error) {
      const message = error instanceof Error ? error.message : "고정지출 삭제 중 오류가 발생했습니다.";
      alert(message);
    } finally {
      setIsFixedExpenseDeleting(false);
    }
  };
  const handleFixedExpenseEnd = async (account: FixedExpenseAccount) => {
    const confirmed = await confirm("고정지출을 종료하시겠습니까?");
    if (!confirmed) return;

    const cutoffDate = selectedMonthEndKey;
    const keptItems = account.items.filter((item) => item.date <= cutoffDate);
    const deletedItems = account.items.filter((item) => item.date > cutoffDate);
    const endDate = keptItems.at(-1)?.date;

    if (!endDate) {
      alert("남길 고정지출 내역이 없습니다.");
      return;
    }

    const nextMeta: FixedExpenseMeta = {
      id: account.id,
      name: account.name,
      paymentDay: account.paymentDay,
      endDate,
      hasNoEndDate: false,
    };
    const nextMemo = encodeFixedExpenseMemo(nextMeta);
    const keptIds = new Set(keptItems.map((item) => item.id));
    const deletedIds = new Set(deletedItems.map((item) => item.id));

    try {
      setIsFixedExpenseDeleting(true);
      if (!isDemoMode && account.source === "new") {
        const futureStartDate = formatDate(new Date(currentYear, currentMonth + 1, 1));
        await updateFixedExpenseRule(account.id, {
          end_date: endDate,
          has_no_end_date: false,
          status: "ended",
        });
        await cancelFutureFixedExpensePayments(account.id, futureStartDate);
        await refreshStoredFixedExpenses();
      } else if (isDemoMode) {
        setExpenses((prev) => {
          const next = prev
            .filter((item) => !deletedIds.has(item.id))
            .map((item) => (keptIds.has(item.id) ? { ...item, memo: nextMemo } : item));
          writeDemoExpenses(next);
          return next;
        });
      } else {
        await deleteExpenses(deletedItems.map((item) => item.id));
        await Promise.all(
          keptItems.map((item) =>
            updateExpense(item.id, {
              amount: item.amount,
              category: item.category,
              memo: nextMemo,
              date: item.date,
              type: item.type,
              entry_type: item.entry_type,
            }),
          ),
        );
        setExpenses((prev) =>
          prev
            .filter((item) => !deletedIds.has(item.id))
            .map((item) => (keptIds.has(item.id) ? { ...item, memo: nextMemo } : item)),
        );
      }
      // 고치던 종료일을 남기면 다시 저장할 때 종료 처리가 되돌아가므로 처리한 값으로 새로 채운다.
      setFilledForm((current) => (current?.id === account.id ? null : current));
    } catch (error) {
      const message = error instanceof Error ? error.message : "고정지출 종료 중 오류가 발생했습니다.";
      alert(message);
    } finally {
      setIsFixedExpenseDeleting(false);
    }
  };

  return {
    fixedExpenseFormMode,
    fixedExpenseEditingId,
    fixedExpenseAmount,
    fixedExpensePaymentDay,
    fixedExpenseEndDate,
    fixedExpenseHasNoEndDate,
    fixedExpenseStartsThisMonth,
    fixedExpenseName,
    isFixedExpenseSubmitting,
    isFixedExpenseDeleting,
    isFixedExpenseSkipping,
    openFixedExpensePauseMenuId,
    selectedFixedExpenseAccount,
    setFixedExpenseEditingId,
    setFixedExpenseAmount,
    setFixedExpensePaymentDay,
    setFixedExpenseEndDate,
    setFixedExpenseHasNoEndDate,
    setFixedExpenseName,
    setOpenFixedExpensePauseMenuId,
    isFixedExpensePausedForSelectedMonth,
    handleFixedExpenseModeChange,
    handleFixedExpenseStartMonthChange,
    handleFixedExpensePauseToggle,
    handleFixedExpenseSubmit,
    handleFixedExpenseDelete,
    handleFixedExpenseEnd,
  };
}
