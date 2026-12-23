import type { Expense } from "@/types/expense";
import { formatWon } from "@/utils/money";
import { isDashboardInvestmentItem, isDashboardSavingsItem } from "./dashboardSummary";

type DetailBulkItem = Pick<Expense, "id" | "amount">;

export type DetailBulkSelectionSummary = {
  count: number;
  income: number;
  expense: number;
  savings: number;
};

export const getSelectableDetailIds = (
  detailItems: readonly DetailBulkItem[],
  editableItems: readonly DetailBulkItem[],
) => {
  const editableIds = new Set(editableItems.map((item) => item.id));
  return detailItems.filter((item) => editableIds.has(item.id)).map((item) => item.id);
};

export const pruneSelectedDetailIds = (
  selectedIds: ReadonlySet<string>,
  selectableIds: ReadonlySet<string>,
) => new Set([...selectedIds].filter((id) => selectableIds.has(id)));

export const getDetailBulkSelectionSummary = (
  items: readonly Pick<Expense, "id" | "amount" | "type" | "category" | "entry_type">[],
  selectedIds: ReadonlySet<string>,
): DetailBulkSelectionSummary => {
  const summary = { count: 0, income: 0, expense: 0, savings: 0 };

  // 선택한 항목은 모두 삭제되므로 상태와 상관없이 전부 센다. 분류 기준은 필터 요약과 같다.
  for (const item of items) {
    if (!selectedIds.has(item.id)) continue;
    summary.count += 1;
    if (item.type === "income") summary.income += item.amount;
    else if (isDashboardSavingsItem(item) || isDashboardInvestmentItem(item))
      summary.savings += item.amount;
    else summary.expense += item.amount;
  }

  return summary;
};

// 0원인 그룹은 빼고 수입 · 지출 · 저축 순서로 만든다.
export const getDetailBulkAmountLabels = ({
  income,
  expense,
  savings,
}: DetailBulkSelectionSummary) =>
  (
    [
      ["수입", income],
      ["지출", expense],
      ["저축", savings],
    ] as const
  )
    .filter(([, amount]) => amount !== 0)
    .map(([label, amount]) => `${label} ${formatWon(amount)}`);
