import { describe, expect, it } from "vitest";
import type { Expense } from "@/types/expense";
import {
  getDetailBulkAmountLabels,
  getDetailBulkSelectionSummary,
  getSelectableDetailIds,
  pruneSelectedDetailIds,
} from "./detailBulkDelete";

const expense = (
  id: string,
  amount: number,
  entryType: Expense["entry_type"] = "expense",
): Expense => ({
  id,
  user_id: "user-1",
  amount,
  type: entryType === "income" ? "income" : "expense",
  entry_type: entryType,
  category: entryType === "savings" ? "비상금" : "식비",
  memo: "",
  date: "2026-08-10",
  created_at: "2026-08-10T00:00:00.000Z",
});

describe("detail bulk delete selection", () => {
  it("selects only detail items also present in the editable list", () => {
    const directExpense = expense("expense-1", 10000);
    const directSavings = expense("savings-1", 50000, "savings");
    const scheduledPayment = expense("payment-1", 30000, "savings");

    expect(
      getSelectableDetailIds(
        [directExpense, directSavings, scheduledPayment],
        [directExpense, directSavings],
      ),
    ).toEqual(["expense-1", "savings-1"]);
  });

  it("drops selected ids that are no longer selectable", () => {
    expect(
      [...pruneSelectedDetailIds(new Set(["expense-1", "old-id"]), new Set(["expense-1"]))],
    ).toEqual(["expense-1"]);
  });

  it("counts and sums only selected items still present in the list", () => {
    expect(
      getDetailBulkSelectionSummary(
        [expense("expense-1", 10000), expense("savings-1", 50000, "savings")],
        new Set(["expense-1", "savings-1", "missing-id"]),
      ),
    ).toEqual({ count: 2, income: 0, expense: 10000, savings: 50000 });
  });

  it.each([
    ["수입만", [expense("a", 50000, "income")], ["수입 50,000원"]],
    ["지출만", [expense("a", 4000)], ["지출 4,000원"]],
    ["저축", [expense("a", 2000, "savings")], ["저축 2,000원"]],
    ["투자는 저축에 포함", [expense("a", 7000, "investment")], ["저축 7,000원"]],
    [
      "섞임은 수입, 지출, 저축 순서",
      [
        expense("a", 2000, "savings"),
        expense("b", 4000),
        expense("c", 7000, "investment"),
        expense("d", 50000, "income"),
      ],
      ["수입 50,000원", "지출 4,000원", "저축 9,000원"],
    ],
    ["0원 그룹 제외", [expense("a", 0, "income"), expense("b", 4000)], ["지출 4,000원"]],
    ["모두 0원", [expense("a", 0), expense("b", 0, "income")], []],
  ])("labels amounts: %s", (_, items, labels) => {
    const summary = getDetailBulkSelectionSummary(items, new Set(items.map((item) => item.id)));

    expect(getDetailBulkAmountLabels(summary)).toEqual(labels);
  });

  it("classifies entries without entry_type by category", () => {
    const items = [
      { ...expense("a", 1000), entry_type: null, category: "적금" },
      { ...expense("b", 2000), entry_type: null, category: "주식" },
    ];

    expect(getDetailBulkSelectionSummary(items, new Set(["a", "b"]))).toEqual({
      count: 2,
      income: 0,
      expense: 0,
      savings: 3000,
    });
  });

  it("counts every selected item regardless of status", () => {
    const items = [{ ...expense("a", 1000), status: "cancelled" }];

    expect(getDetailBulkSelectionSummary(items, new Set(["a"])).expense).toBe(1000);
  });
});
