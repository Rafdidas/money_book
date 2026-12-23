"use client";

import {
  useCallback,
  useEffect,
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
  cancelFutureSavingsPayments,
  createSavingsAccount,
  createSavingsPayments,
  deleteSavingsAccount,
  updateSavingsAccount,
  updateSavingsPayments,
} from "@/lib/api/savings";
import { DEMO_USER_ID, writeDemoExpenses } from "@/lib/demo";
import type { Expense } from "@/types/expense";
import type {
  SavingsAccount as StoredSavingsAccount,
  SavingsPayment,
} from "@/types/recurring";
import { formatDate } from "@/utils/date";
import { parseFormattedNumber } from "@/utils/numberInput";
import { savingsCategory } from "./constants";
import {
  getItemsInRange,
  getMemoWithPauseState,
  getRestorablePaymentIds,
  hasActivePayment,
  isLegacyRecurringPaused,
} from "./recurringPayments";
import type {
  ExpenseFormData,
  InlineFormMode,
  SavingsAccount,
  SavingsMeta,
} from "./types";
import {
  encodeSavingsMemo,
  getNextMonthPaymentChangeMessage,
  getOpenEndedSavingsDate,
  getSavingsPaymentDates,
  partitionSavingsItemsForMaturity,
} from "./utils";

type UseSavingsFormOptions = {
  today: Date;
  selectedDate: Date;
  setSelectedDate: Dispatch<SetStateAction<Date>>;
  currentYear: number;
  currentMonth: number;
  selectedMonthStartKey: string;
  selectedMonthEndKey: string;
  savingsAccounts: SavingsAccount[];
  storedSavingsAccountMap: ReadonlyMap<string, StoredSavingsAccount>;
  storedSavingsPaymentsForListByAccount: ReadonlyMap<string, SavingsPayment[]>;
  isDemoMode: boolean;
  setExpenses: Dispatch<SetStateAction<Expense[]>>;
  refreshStoredSavings: () => Promise<void>;
};

// 적금 폼·메뉴·만기 모달의 상태와 저장. 본문이 언마운트돼도 입력이 남도록 HomeClient에서 호출한다.
export function useSavingsForm({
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
  setExpenses,
  refreshStoredSavings,
}: UseSavingsFormOptions) {
  const { alert, confirm } = useAppAlert();
  const [savingsFormMode, setSavingsFormMode] = useState<InlineFormMode>("create");
  const [savingsEditingId, setSavingsEditingId] = useState("");
  const [savingsPaymentAmount, setSavingsPaymentAmount] = useState("");
  const [savingsPaymentDay, setSavingsPaymentDay] = useState("1");
  const [savingsMaturityDate, setSavingsMaturityDate] = useState(formatDate(today));
  const [savingsHasNoMaturity, setSavingsHasNoMaturity] = useState(false);
  const [savingsStartsThisMonth, setSavingsStartsThisMonth] = useState(true);
  const [savingsCurrentAmount, setSavingsCurrentAmount] = useState("");
  const [savingsName, setSavingsName] = useState("");
  const [isSavingsSubmitting, setIsSavingsSubmitting] = useState(false);
  const [isSavingsDeleting, setIsSavingsDeleting] = useState(false);
  const [isSavingsSkipping, setIsSavingsSkipping] = useState(false);
  const [openSavingsPauseMenuId, setOpenSavingsPauseMenuId] = useState("");
  const [maturingSavingsAccount, setMaturingSavingsAccount] = useState<SavingsAccount | null>(null);
  const selectedSavingsAccount =
    savingsAccounts.find((account) => account.id === savingsEditingId) ?? null;

  const resetSavingsCreateForm = useCallback(() => {
    setSavingsPaymentAmount("");
    setSavingsPaymentDay("1");
    setSavingsMaturityDate(formatDate(selectedDate));
    setSavingsHasNoMaturity(false);
    setSavingsStartsThisMonth(true);
    setSavingsCurrentAmount("");
    setSavingsName("");
  }, [selectedDate]);

  const fillSavingsEditForm = useCallback((account: SavingsAccount) => {
    setSavingsPaymentAmount(account.monthlyPayment.toLocaleString());
    setSavingsPaymentDay(String(account.paymentDay));
    setSavingsMaturityDate(account.maturityDate);
    setSavingsHasNoMaturity(account.hasNoMaturity);
    setSavingsStartsThisMonth(true);
    setSavingsCurrentAmount(account.initialAmount.toLocaleString());
    setSavingsName(account.name);
  }, []);

  useEffect(() => {
    if (savingsFormMode === "edit" && savingsAccounts.length === 0) {
      setSavingsEditingId("");
      setSavingsFormMode("create");
      resetSavingsCreateForm();
      return;
    }

    if (savingsFormMode === "create") return;

    const nextAccount = selectedSavingsAccount ?? savingsAccounts[0];
    if (!nextAccount) {
      setSavingsEditingId("");
      setSavingsFormMode("create");
      resetSavingsCreateForm();
      return;
    }

    if (nextAccount.id !== savingsEditingId) {
      setSavingsEditingId(nextAccount.id);
    }
    fillSavingsEditForm(nextAccount);
  }, [
    fillSavingsEditForm,
    resetSavingsCreateForm,
    savingsAccounts,
    savingsEditingId,
    savingsFormMode,
    selectedSavingsAccount,
  ]);

  const handleSavingsModeChange = (mode: InlineFormMode) => {
    setSavingsFormMode(mode);
    setSavingsStartsThisMonth(true);
    if (mode === "create") {
      setSavingsEditingId("");
      resetSavingsCreateForm();
    } else if (!savingsEditingId && savingsAccounts[0]) {
      setSavingsEditingId(savingsAccounts[0].id);
    }
  };
  const handleSavingsStartMonthChange = (checked: boolean) => {
    setSavingsStartsThisMonth(checked);
    if (!checked) {
      alert(getNextMonthPaymentChangeMessage(selectedDate));
    }
  };
  const persistSavingsDeletion = async (account: SavingsAccount) => {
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
      await deleteSavingsAccount(account.id);
      await refreshStoredSavings();
      return;
    }

    await deleteExpenses(ids);
    setExpenses((prev) => prev.filter((item) => !ids.includes(item.id)));
  };
  const persistSavingsReplacement = async (
    account: SavingsAccount,
    changeStartDateKey: string,
    nextMemo: string,
  ) => {
    const keptItems = account.items.filter((item) => item.date < changeStartDateKey);
    const replacedItems = account.items.filter((item) => item.date >= changeStartDateKey);
    const keptIds = new Set(keptItems.map((item) => item.id));
    const replacedIds = new Set(replacedItems.map((item) => item.id));

    if (isDemoMode) {
      setExpenses((prev) => {
        const next = prev
          .filter((item) => !replacedIds.has(item.id))
          .map((item) => (keptIds.has(item.id) ? { ...item, memo: nextMemo } : item));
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
        .filter((item) => !replacedIds.has(item.id))
        .map((item) => (keptIds.has(item.id) ? { ...item, memo: nextMemo } : item)),
    );
  };
  const getSelectedMonthItems = (items: Expense[]) =>
    getItemsInRange(items, selectedMonthStartKey, selectedMonthEndKey);

  const getSelectedMonthItemIds = (items: Expense[]) =>
    getSelectedMonthItems(items).map((item) => item.id);

  const getSelectedMonthSavingsPayments = (account: SavingsAccount) => {
    if (account.source !== "new") return [];

    return (storedSavingsPaymentsForListByAccount.get(account.id) ?? []).filter(
      (payment) =>
        payment.payment_date >= selectedMonthStartKey &&
        payment.payment_date <= selectedMonthEndKey,
    );
  };

  const isSavingsPausedForSelectedMonth = (account: SavingsAccount) =>
    account.source === "new"
      ? getSelectedMonthSavingsPayments(account).length > 0 &&
        !hasActivePayment(getSelectedMonthSavingsPayments(account))
      : getSelectedMonthItems(account.items).length > 0 &&
        getSelectedMonthItems(account.items).every(isLegacyRecurringPaused);

  const handleSavingsPauseToggle = async (account: SavingsAccount) => {
    const selectedPayments = getSelectedMonthSavingsPayments(account);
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
          ? "이번 달 일시정지를 취소할 적금 납입 내역이 없습니다."
          : "이번 달 일시정지할 적금 납입 내역이 없습니다.",
      );
      return;
    }

    const confirmed = await confirm(
      isPaused
        ? "이번 달 적금 납입 일시정지를 취소할까요?"
        : "이번 달 적금 납입을 일시정지할까요?",
    );
    if (!confirmed) return;

    setIsSavingsSkipping(true);
    setOpenSavingsPauseMenuId("");

    try {
      if (account.source === "new" && !isDemoMode) {
        await updateSavingsPayments(itemIds, {
          status: isPaused ? "scheduled" : "cancelled",
          paid_at: null,
        });
        await refreshStoredSavings();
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
        error instanceof Error ? error.message : "적금 일시정지 중 오류가 발생했습니다.";
      alert(message);
    } finally {
      setIsSavingsSkipping(false);
    }
  };

  const handleSavingsSubmit = async () => {
    const paymentAmount = parseFormattedNumber(savingsPaymentAmount);
    const paymentDay = Number(savingsPaymentDay);
    const initialAmount = parseFormattedNumber(savingsCurrentAmount) || 0;
    const name = savingsName.trim();
    const maturityDate = new Date(`${savingsMaturityDate}T00:00:00`);

    if (!paymentAmount || paymentAmount <= 0) {
      alert("납입 금액을 입력해주세요.");
      return;
    }
    if (!paymentDay || paymentDay < 1 || paymentDay > 31) {
      alert("납입일을 1일부터 31일 중에서 선택해주세요.");
      return;
    }
    if (!savingsHasNoMaturity && (!savingsMaturityDate || Number.isNaN(maturityDate.getTime()))) {
      alert("만기일을 선택해주세요.");
      return;
    }
    if (!name) {
      alert("적금 이름을 입력해주세요.");
      return;
    }

    const savingsFirstLoadedDate =
      savingsFormMode === "edit" && selectedSavingsAccount?.items[0]
        ? new Date(`${selectedSavingsAccount.items[0].date}T00:00:00`)
        : selectedDate;
    // 계좌 방식 수정은 조회된 첫 납입이 아니라 저장된 시작일을 쓴다.
    const savingsStoredStartDate =
      savingsFormMode === "edit" && selectedSavingsAccount?.source === "new"
        ? storedSavingsAccountMap.get(selectedSavingsAccount.id)?.start_date
        : undefined;
    const savingsOriginalStartDate = savingsStoredStartDate
      ? new Date(`${savingsStoredStartDate}T00:00:00`)
      : savingsFirstLoadedDate;
    const savingsChangeStartDate =
      savingsFormMode === "edit"
        ? new Date(currentYear, currentMonth + (savingsStartsThisMonth ? 0 : 1), 1)
        : savingsOriginalStartDate;
    if (!savingsHasNoMaturity && maturityDate < new Date(formatDate(savingsChangeStartDate))) {
      alert("만기일은 첫 납입월 이후로 선택해주세요.");
      return;
    }
    const savingsEndDate = savingsHasNoMaturity
      ? // 시작일이 오래돼도 생성 기간이 줄지 않도록 조회된 첫 납입일과 비교해 늦은 쪽부터 센다.
        getOpenEndedSavingsDate(
          savingsOriginalStartDate > savingsFirstLoadedDate
            ? savingsOriginalStartDate
            : savingsFirstLoadedDate,
        )
      : savingsMaturityDate;

    const meta: SavingsMeta = {
      id:
        savingsFormMode === "edit" && selectedSavingsAccount
          ? selectedSavingsAccount.id
          : `savings-${Date.now()}`,
      name,
      paymentDay,
      maturityDate: savingsEndDate,
      initialAmount,
      hasNoMaturity: savingsHasNoMaturity,
    };
    const paymentDates = getSavingsPaymentDates(savingsChangeStartDate, paymentDay, savingsEndDate);
    if (!paymentDates.length) {
      alert("추가할 납입 내역이 없습니다.");
      return;
    }

    const payloads: ExpenseFormData[] = paymentDates.map((date) => ({
      amount: paymentAmount,
      category: savingsCategory,
      memo: encodeSavingsMemo(meta),
      date,
      type: "expense",
      entry_type: "savings",
    }));

    try {
      setIsSavingsSubmitting(true);
      if (savingsFormMode === "edit") {
        if (!selectedSavingsAccount) {
          alert("수정할 적금을 선택해주세요.");
          return;
        }
        if (selectedSavingsAccount.source === "new") {
          await updateSavingsAccount(selectedSavingsAccount.id, {
            name,
            monthly_amount: paymentAmount,
            payment_day: paymentDay,
            maturity_date: savingsHasNoMaturity ? null : savingsMaturityDate,
            has_no_maturity: savingsHasNoMaturity,
            initial_amount: initialAmount,
            status: "active",
          });
          await cancelFutureSavingsPayments(
            selectedSavingsAccount.id,
            formatDate(savingsChangeStartDate),
          );
          await createSavingsPayments(
            paymentDates.map((date) => ({
              savings_account_id: selectedSavingsAccount.id,
              amount: paymentAmount,
              payment_date: date,
            })),
          );
          await refreshStoredSavings();
        } else {
          await persistSavingsReplacement(
            selectedSavingsAccount,
            formatDate(savingsChangeStartDate),
            encodeSavingsMemo(meta),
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
      } else if (savingsFormMode === "create") {
        const account = await createSavingsAccount({
          name,
          monthly_amount: paymentAmount,
          payment_day: paymentDay,
          start_date: formatDate(savingsOriginalStartDate),
          maturity_date: savingsHasNoMaturity ? null : savingsMaturityDate,
          has_no_maturity: savingsHasNoMaturity,
          initial_amount: initialAmount,
        });
        await createSavingsPayments(
          paymentDates.map((date) => ({
            savings_account_id: account.id,
            amount: paymentAmount,
            payment_date: date,
          })),
        );
        await refreshStoredSavings();
      } else if (selectedSavingsAccount?.source === "legacy") {
        const saved = await createExpenses(payloads);
        setExpenses((prev) => [...prev, ...(saved || [])]);
      }

      setSelectedDate(new Date(`${paymentDates[0]}T00:00:00`));
      setSavingsFormMode("create");
      setSavingsEditingId("");
      resetSavingsCreateForm();
    } catch (error) {
      const message = error instanceof Error ? error.message : "적금 저장 중 오류가 발생했습니다.";
      alert(message);
    } finally {
      setIsSavingsSubmitting(false);
    }
  };
  const handleSavingsDelete = async () => {
    if (!selectedSavingsAccount) {
      alert("삭제할 적금을 선택해주세요.");
      return;
    }

    const confirmed = await confirm("선택한 적금과 예정 납입 내역을 모두 삭제할까요?");
    if (!confirmed) return;

    try {
      setIsSavingsDeleting(true);
      await persistSavingsDeletion(selectedSavingsAccount);
      setSavingsEditingId("");
      setSavingsFormMode("create");
      resetSavingsCreateForm();
    } catch (error) {
      const message = error instanceof Error ? error.message : "적금 삭제 중 오류가 발생했습니다.";
      alert(message);
    } finally {
      setIsSavingsDeleting(false);
    }
  };
  const handleSavingsMaturity = async (
    account: SavingsAccount,
    includeSelectedMonthPayment: boolean,
  ) => {
    const { keptItems, removedItems } = partitionSavingsItemsForMaturity(
      account.items,
      selectedMonthStartKey,
      selectedMonthEndKey,
      includeSelectedMonthPayment,
    );
    const maturityDate = keptItems.at(-1)?.date;

    if (!maturityDate) {
      alert("남길 납입 내역이 없습니다.");
      return;
    }

    const nextMeta: SavingsMeta = {
      id: account.id,
      name: account.name,
      paymentDay: account.paymentDay,
      maturityDate,
      initialAmount: account.initialAmount,
      hasNoMaturity: false,
    };
    const nextMemo = encodeSavingsMemo(nextMeta);
    const keptIds = new Set(keptItems.map((item) => item.id));
    const removedIds = new Set(removedItems.map((item) => item.id));

    try {
      setIsSavingsDeleting(true);
      if (!isDemoMode && account.source === "new") {
        const futureStartDate = formatDate(new Date(currentYear, currentMonth + 1, 1));
        const selectedMonthPaymentIds = includeSelectedMonthPayment
          ? []
          : removedItems
              .filter(
                (item) =>
                  item.date >= selectedMonthStartKey && item.date <= selectedMonthEndKey,
              )
              .map((item) => item.id);
        await updateSavingsAccount(account.id, {
          maturity_date: maturityDate,
          has_no_maturity: false,
          status: "completed",
        });
        await updateSavingsPayments(selectedMonthPaymentIds, {
          status: "cancelled",
          paid_at: null,
        });
        await cancelFutureSavingsPayments(account.id, futureStartDate);
        await refreshStoredSavings();
      } else if (isDemoMode) {
        setExpenses((prev) => {
          const next = prev
            .filter((item) => !removedIds.has(item.id))
            .map((item) => (keptIds.has(item.id) ? { ...item, memo: nextMemo } : item));
          writeDemoExpenses(next);
          return next;
        });
      } else {
        await deleteExpenses(removedItems.map((item) => item.id));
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
            .filter((item) => !removedIds.has(item.id))
            .map((item) => (keptIds.has(item.id) ? { ...item, memo: nextMemo } : item)),
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "만기 처리 중 오류가 발생했습니다.";
      alert(message);
    } finally {
      setIsSavingsDeleting(false);
    }
  };

  return {
    savingsFormMode,
    savingsEditingId,
    savingsPaymentAmount,
    savingsPaymentDay,
    savingsMaturityDate,
    savingsHasNoMaturity,
    savingsStartsThisMonth,
    savingsCurrentAmount,
    savingsName,
    isSavingsSubmitting,
    isSavingsDeleting,
    isSavingsSkipping,
    openSavingsPauseMenuId,
    maturingSavingsAccount,
    selectedSavingsAccount,
    setSavingsEditingId,
    setSavingsPaymentAmount,
    setSavingsPaymentDay,
    setSavingsMaturityDate,
    setSavingsHasNoMaturity,
    setSavingsCurrentAmount,
    setSavingsName,
    setOpenSavingsPauseMenuId,
    setMaturingSavingsAccount,
    isSavingsPausedForSelectedMonth,
    handleSavingsModeChange,
    handleSavingsStartMonthChange,
    handleSavingsPauseToggle,
    handleSavingsSubmit,
    handleSavingsDelete,
    handleSavingsMaturity,
  };
}
