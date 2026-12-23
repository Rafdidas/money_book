"use client";

import {
  useCallback,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useAppAlert } from "@/components/app-alert/AppAlertProvider";
import { useToast } from "@/components/ui/ToastProvider";
import { createExpense, deleteExpense, updateExpense } from "@/lib/api/expense";
import { DEMO_USER_ID, writeDemoExpenses } from "@/lib/demo";
import type { useCustomCategories } from "@/lib/hooks/useCustomCategories";
import type { Expense } from "@/types/expense";
import { formatDate } from "@/utils/date";
import { parseFormattedNumber } from "@/utils/numberInput";
import { categoryOptions, customCategoryValue } from "./constants";
import { getRecentCategoriesForType } from "./customCategories";
import { getInlineCategoryOptions, getInlineEntryType } from "./dashboardItems";
import type { ExpenseFormData, InlineEntryType, InlineFormMode } from "./types";
import { getMemoWithPreservedMeta, getVisibleMemo } from "./utils";

type UseEntryFormOptions = {
  today: Date;
  selectedDateKey: string;
  setSelectedDate: Dispatch<SetStateAction<Date>>;
  monthlyEditableExpenses: Expense[];
  isDemoMode: boolean;
  expenses: Expense[];
  setExpenses: Dispatch<SetStateAction<Expense[]>>;
  categoryState: ReturnType<typeof useCustomCategories>;
};

// 수정 폼에 채우는 저장 값이 같은지 비교한다. 다시 불러와 객체만 새로워진 경우는 같다고 본다.
const hasSameFormValues = (left: Expense, right: Expense) =>
  left.id === right.id &&
  left.amount === right.amount &&
  left.category === right.category &&
  left.memo === right.memo &&
  left.date === right.date &&
  getInlineEntryType(left) === getInlineEntryType(right);

// 내역 추가/수정 폼의 상태와 저장·삭제. 본문이 언마운트돼도 입력이 남도록 HomeClient에서 호출한다.
export function useEntryForm({
  today,
  selectedDateKey,
  setSelectedDate,
  monthlyEditableExpenses,
  isDemoMode,
  expenses,
  setExpenses,
  categoryState,
}: UseEntryFormOptions) {
  const { alert, confirm } = useAppAlert();
  const { toast } = useToast();
  const [inlineFormMode, setInlineFormMode] = useState<InlineFormMode>("create");
  const [inlineEditingId, setInlineEditingId] = useState("");
  const [inlineAmount, setInlineAmount] = useState("");
  const [inlineCategory, setInlineCategory] = useState(categoryOptions[0]);
  const [inlineCustomCategory, setInlineCustomCategory] = useState("");
  const [inlineMemo, setInlineMemo] = useState("");
  const [inlineDate, setInlineDate] = useState(formatDate(today));
  const [inlineType, setInlineType] = useState<InlineEntryType>("expense");
  const [inlineEditListType, setInlineEditListType] = useState<InlineEntryType>("expense");
  const [isInlineSubmitting, setIsInlineSubmitting] = useState(false);
  const [isInlineDeleting, setIsInlineDeleting] = useState(false);
  // 수정 폼을 마지막으로 채운 항목. 비어 있으면 다음에 반드시 채운다.
  const [filledExpense, setFilledExpense] = useState<Expense | null>(null);

  const selectedDayItems = useMemo(
    () =>
      monthlyEditableExpenses.filter(
        (item) =>
          item.date === selectedDateKey && getInlineEntryType(item) === inlineEditListType,
      ),
    [inlineEditListType, monthlyEditableExpenses, selectedDateKey],
  );
  const inlineEditItems = useMemo(
    () =>
      monthlyEditableExpenses
        .filter((item) => getInlineEntryType(item) === inlineEditListType)
        .sort((left, right) => {
          const dateDiff = new Date(right.date).getTime() - new Date(left.date).getTime();
          if (dateDiff !== 0) return dateDiff;
          return right.created_at.localeCompare(left.created_at);
        }),
    [inlineEditListType, monthlyEditableExpenses],
  );
  const selectedInlineExpense =
    inlineEditItems.find((item) => item.id === inlineEditingId) ?? null;
  const activeCategoryOptions = getInlineCategoryOptions(inlineType);
  const recentCustomCategories = useMemo(
    () => getRecentCategoriesForType(categoryState.categories, inlineType),
    [categoryState.categories, inlineType],
  );
  const activeInlineTabType =
    inlineFormMode === "edit" ? inlineEditListType : inlineType;

  const resetInlineCreateForm = useCallback((date = selectedDateKey) => {
    setInlineAmount("");
    setInlineCategory(categoryOptions[0]);
    setInlineCustomCategory("");
    setInlineMemo("");
    setInlineDate(date);
    setInlineType("expense");
  }, [selectedDateKey]);

  const fillInlineEditForm = useCallback((expense: Expense) => {
    const type = getInlineEntryType(expense);
    const categoryList = getInlineCategoryOptions(type);

    setInlineAmount(expense.amount.toLocaleString());
    setInlineCategory(
      categoryList.includes(expense.category) ? expense.category : customCategoryValue,
    );
    setInlineCustomCategory(
      categoryList.includes(expense.category) ? "" : expense.category,
    );
    setInlineMemo(getVisibleMemo(expense.memo));
    setInlineDate(expense.date);
    setInlineType(type);
  }, []);

  // 아래 값이 바뀐 렌더에서만 폼을 맞춘다. 추가 모드의 날짜는 이때마다 선택일로 돌아간다.
  const [synced, setSynced] = useState<{
    mode: InlineFormMode;
    editingId: string;
    editItems: Expense[];
    dateKey: string;
    dayItems: Expense[];
  } | null>(null);
  if (
    !synced ||
    synced.mode !== inlineFormMode ||
    synced.editingId !== inlineEditingId ||
    synced.editItems !== inlineEditItems ||
    synced.dateKey !== selectedDateKey ||
    synced.dayItems !== selectedDayItems
  ) {
    setSynced({
      mode: inlineFormMode,
      editingId: inlineEditingId,
      editItems: inlineEditItems,
      dateKey: selectedDateKey,
      dayItems: selectedDayItems,
    });

    if (inlineFormMode === "create") {
      setFilledExpense(null);
      setInlineDate(selectedDateKey);
    } else {
      const nextExpense =
        inlineEditItems.find((item) => item.id === inlineEditingId) ??
        selectedDayItems[0] ??
        inlineEditItems[0];

      if (!nextExpense) {
        setFilledExpense(null);
        setInlineEditingId("");
        resetInlineCreateForm(selectedDateKey);
      } else {
        if (nextExpense.id !== inlineEditingId) {
          setInlineEditingId(nextExpense.id);
        }
        if (!filledExpense || !hasSameFormValues(filledExpense, nextExpense)) {
          setFilledExpense(nextExpense);
          fillInlineEditForm(nextExpense);
        }
      }
    }
  }

  // 수정 중인 항목이 지워진 뒤 추가 모드로 돌아간다.
  const leaveEditMode = () => {
    setInlineEditingId("");
    setInlineFormMode("create");
    resetInlineCreateForm();
  };
  const handleEntriesDeleted = (deletedIds: ReadonlySet<string>) => {
    if (inlineEditingId && deletedIds.has(inlineEditingId)) {
      leaveEditMode();
    }
  };
  const handleDelete = async (id: string) => {
    if (isDemoMode) {
      setExpenses((prev) => {
        const next = prev.filter((item) => item.id !== id);
        writeDemoExpenses(next);
        return next;
      });
      if (inlineEditingId === id) {
        leaveEditMode();
      }
      return;
    }

    await deleteExpense(id);
    setExpenses((prev) => prev.filter((item) => item.id !== id));
    if (inlineEditingId === id) {
      leaveEditMode();
    }
  };
  const handleInlineModeChange = (mode: InlineFormMode) => {
    setInlineFormMode(mode);
    if (mode === "create") {
      resetInlineCreateForm();
    } else {
      setInlineEditListType(inlineType);
    }
  };
  const handleInlineTypeChange = (type: InlineEntryType) => {
    if (inlineFormMode === "edit") {
      if (!monthlyEditableExpenses.some((item) => getInlineEntryType(item) === type)) {
        alert("이번 달 수정할 직접 입력 내역이 없습니다.");
        return;
      }

      setInlineEditListType(type);
      return;
    }

    const nextCategoryOptions = getInlineCategoryOptions(type);

    setInlineType(type);
    setInlineCategory(nextCategoryOptions[0]);
    setInlineCustomCategory("");
  };
  const handleInlineClassificationChange = (type: InlineEntryType) => {
    const nextCategoryOptions = getInlineCategoryOptions(type);

    setInlineType(type);
    setInlineCategory(nextCategoryOptions[0]);
    setInlineCustomCategory("");
  };
  const handleUseCustomCategory = (category: { type: InlineEntryType; name: string }) => {
    handleInlineClassificationChange(category.type);
    setInlineCategory(customCategoryValue);
    setInlineCustomCategory(category.name);
  };
  const handleInlineSubmit = async () => {
    const amount = parseFormattedNumber(inlineAmount);
    const category =
      inlineCategory === customCategoryValue
        ? inlineCustomCategory.trim()
        : inlineCategory;

    if (!amount || amount <= 0) {
      alert("금액을 입력해주세요.");
      return;
    }
    if (!category) {
      alert("카테고리를 선택하거나 입력해주세요.");
      return;
    }

    const trimmedMemo = inlineMemo.trim();
    const memo =
      inlineFormMode === "edit" && selectedInlineExpense
        ? getMemoWithPreservedMeta(trimmedMemo, selectedInlineExpense.memo)
        : trimmedMemo;

    const payload: ExpenseFormData = {
      amount,
      category,
      memo,
      date: inlineDate,
      type: inlineType === "income" ? "income" : "expense",
      entry_type: inlineType,
    };

    try {
      setIsInlineSubmitting(true);
      if (inlineFormMode === "edit") {
        if (!selectedInlineExpense) {
          alert("수정할 내역을 선택해주세요.");
          return;
        }
        if (isDemoMode) {
          const nextExpenses = expenses.map((item) =>
            item.id === selectedInlineExpense.id ? { ...item, ...payload } : item,
          );
          writeDemoExpenses(nextExpenses);
          // 저장한 내용이 전과 같아도 다듬어진 저장 값으로 다시 채운다.
          setFilledExpense(null);
          setExpenses(nextExpenses);
        } else {
          await updateExpense(selectedInlineExpense.id, payload);
          setFilledExpense(null);
          setExpenses((prev) =>
            prev.map((item) =>
              item.id === selectedInlineExpense.id ? { ...item, ...payload } : item,
            ),
          );
        }
        if (getInlineEntryType(selectedInlineExpense) !== inlineType) {
          setInlineEditListType(inlineType);
        }
      } else {
        if (isDemoMode) {
          const demoExpense: Expense = {
            id: `demo-${Date.now()}`,
            user_id: DEMO_USER_ID,
            created_at: new Date().toISOString(),
            ...payload,
          };
          const nextExpenses = [demoExpense, ...expenses];
          writeDemoExpenses(nextExpenses);
          setExpenses(nextExpenses);
        } else {
          const saved = await createExpense(payload);
          setExpenses((prev) => [...prev, ...(saved || [])]);
        }
        resetInlineCreateForm(payload.date);
      }
      if (inlineCategory === customCategoryValue) {
        try {
          await categoryState.recordUsedCategory(inlineType, category);
        } catch {
          alert("최근 카테고리를 저장하지 못했습니다.");
        }
      }
      setSelectedDate(new Date(`${payload.date}T00:00:00`));
      toast(inlineFormMode === "edit" ? "내역을 수정했습니다." : "내역을 추가했습니다.", {
        tone: "success",
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "저장 중 오류가 발생했습니다.";
      alert(message);
    } finally {
      setIsInlineSubmitting(false);
    }
  };
  const handleInlineDelete = async () => {
    if (!selectedInlineExpense) {
      alert("삭제할 내역을 선택해주세요.");
      return;
    }

    const confirmed = await confirm("선택한 내역을 삭제할까요?");
    if (!confirmed) return;

    try {
      setIsInlineDeleting(true);
      await handleDelete(selectedInlineExpense.id);
      toast("내역을 삭제했습니다.", { tone: "info" });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "삭제 중 오류가 발생했습니다.";
      alert(message);
    } finally {
      setIsInlineDeleting(false);
    }
  };

  return {
    inlineFormMode,
    inlineEditingId,
    inlineAmount,
    inlineCategory,
    inlineCustomCategory,
    inlineMemo,
    inlineDate,
    inlineType,
    isInlineSubmitting,
    isInlineDeleting,
    inlineEditItems,
    selectedInlineExpense,
    activeCategoryOptions,
    activeInlineTabType,
    recentCustomCategories,
    setInlineEditingId,
    setInlineAmount,
    setInlineCategory,
    setInlineCustomCategory,
    setInlineMemo,
    setInlineDate,
    handleInlineModeChange,
    handleInlineTypeChange,
    handleInlineClassificationChange,
    handleUseCustomCategory,
    handleInlineSubmit,
    handleInlineDelete,
    handleEntriesDeleted,
  };
}
