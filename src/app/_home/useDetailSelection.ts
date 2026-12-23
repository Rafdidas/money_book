"use client";

import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { useAppAlert } from "@/components/app-alert/AppAlertProvider";
import { deleteExpenses } from "@/lib/api/expense";
import { writeDemoExpenses } from "@/lib/demo";
import type { Expense } from "@/types/expense";
import { getSortedDetailItems, type DetailSort, type DetailSortKey } from "./dashboardItems";
import { getDetailFilterCategories, getDetailFilterSummary } from "./dashboardSummary";
import {
  getDetailBulkAmountLabels,
  getDetailBulkSelectionSummary,
  getSelectableDetailIds,
  pruneSelectedDetailIds,
} from "./detailBulkDelete";
import type { DashboardExpense } from "./recurringPayments";

type UseDetailSelectionOptions = {
  displayMonthlyExpenses: DashboardExpense[];
  monthlyEditableExpenses: Expense[];
  selectedMonthStartKey: string;
  isDemoMode: boolean;
  expenses: Expense[];
  setExpenses: Dispatch<SetStateAction<Expense[]>>;
  // 삭제가 반영된 직후, 선택을 비우기 전에 부른다.
  onDeleted: (deletedIds: ReadonlySet<string>) => void;
};

// 상세 내역의 정렬·분류 필터·선택 상태. 본문이 언마운트돼도 남도록 HomeClient에서 호출한다.
export function useDetailSelection({
  displayMonthlyExpenses,
  monthlyEditableExpenses,
  selectedMonthStartKey,
  isDemoMode,
  expenses,
  setExpenses,
  onDeleted,
}: UseDetailSelectionOptions) {
  const { alert, confirm } = useAppAlert();
  const [detailSort, setDetailSort] = useState<DetailSort>(null);
  const [detailCategoryFilter, setDetailCategoryFilter] = useState<{
    monthKey: string;
    categories: string[];
  }>({ monthKey: "", categories: [] });
  const [selectedDetailIds, setSelectedDetailIds] = useState<Set<string>>(() => new Set());
  const [isDetailBulkDeleting, setIsDetailBulkDeleting] = useState(false);

  const detailCategoryOptions = useMemo(
    () =>
      getDetailFilterCategories(displayMonthlyExpenses).map((category) => ({
        value: category,
        label: category,
      })),
    [displayMonthlyExpenses],
  );
  const selectedDetailCategories = useMemo(() => {
    if (detailCategoryFilter.monthKey !== selectedMonthStartKey) return [];
    const available = new Set(detailCategoryOptions.map((option) => option.value));
    return detailCategoryFilter.categories.filter((category) => available.has(category));
  }, [detailCategoryFilter, detailCategoryOptions, selectedMonthStartKey]);
  const detailItems = useMemo(
    () => getSortedDetailItems(displayMonthlyExpenses, selectedDetailCategories, detailSort),
    [detailSort, displayMonthlyExpenses, selectedDetailCategories],
  );
  const detailFilterSummary = useMemo(() => getDetailFilterSummary(detailItems), [detailItems]);
  const selectableDetailIds = useMemo(
    () => new Set(getSelectableDetailIds(detailItems, monthlyEditableExpenses)),
    [detailItems, monthlyEditableExpenses],
  );
  const detailBulkSummary = useMemo(
    () => getDetailBulkSelectionSummary(detailItems, selectedDetailIds),
    [detailItems, selectedDetailIds],
  );
  const allSelectableDetailsSelected =
    selectableDetailIds.size > 0 &&
    [...selectableDetailIds].every((id) => selectedDetailIds.has(id));
  const someSelectableDetailsSelected =
    !allSelectableDetailsSelected &&
    [...selectableDetailIds].some((id) => selectedDetailIds.has(id));

  // 가리기만 하면 다시 보일 때 선택이 되살아나므로, 고를 수 없게 된 id는 상태에서 지운다.
  const prunedDetailIds = pruneSelectedDetailIds(selectedDetailIds, selectableDetailIds);
  if (prunedDetailIds.size !== selectedDetailIds.size) {
    setSelectedDetailIds(prunedDetailIds);
  }

  const handleDetailCategoryFilterChange = (categories: string[]) => {
    setDetailCategoryFilter({ monthKey: selectedMonthStartKey, categories });
    setSelectedDetailIds(new Set());
  };
  const handleDetailSort = (key: DetailSortKey) => {
    setDetailSort((prev) => {
      if (!prev || prev.key !== key) return { key, direction: "asc" };
      if (prev.direction === "asc") return { key, direction: "desc" };
      return null;
    });
  };
  const handleDetailSelectionChange = (id: string, checked: boolean) => {
    if (!selectableDetailIds.has(id)) return;

    setSelectedDetailIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  const handleAllDetailSelectionChange = (checked: boolean) => {
    setSelectedDetailIds(checked ? new Set(selectableDetailIds) : new Set());
  };

  const handleBulkDetailDelete = async () => {
    const selectedItems = detailItems.filter(
      (item) => selectedDetailIds.has(item.id) && selectableDetailIds.has(item.id),
    );
    if (!selectedItems.length) return;

    const ids = selectedItems.map((item) => item.id);
    const deletedIds = new Set(ids);
    const summary = getDetailBulkSelectionSummary(selectedItems, deletedIds);
    const amounts = getDetailBulkAmountLabels(summary).join(" · ");
    const target = amounts ? `${amounts}의 내역이` : "선택한 내역이";
    const confirmed = await confirm(`선택한 내역 ${summary.count}건을 삭제할까요?`, {
      description: `${target} 삭제됩니다. 이 작업은 되돌릴 수 없습니다.`,
      confirmText: "삭제",
      cancelText: "취소",
    });
    if (!confirmed) return;

    setIsDetailBulkDeleting(true);
    try {
      if (isDemoMode) {
        const nextExpenses = expenses.filter((item) => !deletedIds.has(item.id));
        writeDemoExpenses(nextExpenses);
        setExpenses(nextExpenses);
      } else {
        await deleteExpenses(ids);
        setExpenses((current) => current.filter((item) => !deletedIds.has(item.id)));
      }

      onDeleted(deletedIds);
      setSelectedDetailIds(new Set());
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "선택한 내역을 삭제하지 못했습니다.";
      alert(message);
    } finally {
      setIsDetailBulkDeleting(false);
    }
  };

  const clearDetailSelection = () => setSelectedDetailIds(new Set());

  return {
    detailCategoryOptions,
    selectedDetailCategories,
    detailItems,
    detailFilterSummary,
    selectableDetailIds,
    selectedDetailIds,
    detailBulkSummary,
    allSelectableDetailsSelected,
    someSelectableDetailsSelected,
    isDetailBulkDeleting,
    handleDetailCategoryFilterChange,
    handleDetailSort,
    handleDetailSelectionChange,
    handleAllDetailSelectionChange,
    clearDetailSelection,
    handleBulkDetailDelete,
  };
}
