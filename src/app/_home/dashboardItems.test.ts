import { describe, expect, it } from "vitest";
import { getDateMap } from "@/utils/calendar";
import {
  getCategoryExpenseItems,
  getDetailTypeLabel,
  getInlineCategoryOptions,
  getInlineEntryType,
  getSortedDetailItems,
  toFixedExpenseItems,
  toSavingsExpenseItems,
} from "./dashboardItems";
import type { DashboardExpense } from "./recurringPayments";

const item = (id: string, extra: Partial<DashboardExpense> = {}): DashboardExpense => ({
  id,
  user_id: "u",
  amount: 1000,
  type: "expense",
  category: "🍚식비",
  memo: "",
  entry_type: null,
  date: "2026-03-01",
  created_at: "2026-03-01T00:00:00.000Z",
  ...extra,
});
const ids = (items: { id: string }[]) => items.map((entry) => entry.id);
const payment = {
  id: "p",
  user_id: "u",
  amount: 100,
  payment_date: "2026-02-28",
  status: "scheduled" as const,
  paid_at: null,
  created_at: "c",
  updated_at: "u",
};

describe("내역 유형", () => {
  it("entry_type, 수입, 저축, 투자, 지출 순으로 판정한다", () => {
    expect(getInlineEntryType(item("1", { type: "income", entry_type: "savings" }))).toBe(
      "savings",
    );
    expect(getInlineEntryType(item("1", { type: "income" }))).toBe("income");
    expect(getInlineEntryType(item("1", { category: "📩저축" }))).toBe("savings");
    expect(getInlineEntryType(item("1", { category: "📈주식" }))).toBe("investment");
    expect(getInlineEntryType(item("1"))).toBe("expense");
  });

  it("한국어 라벨과 유형별 기본 카테고리를 돌려준다", () => {
    expect(
      (["income", "savings", "investment", "expense"] as const).map((entryType) =>
        getDetailTypeLabel(item("1", { entry_type: entryType })),
      ),
    ).toEqual(["수입", "저축", "투자", "지출"]);
    expect(getInlineCategoryOptions("savings")).toEqual(["📩저축"]);
  });
});

describe("저장된 납입의 화면 내역 변환", () => {
  const savingsPayment = { ...payment, savings_account_id: "a" };
  const fixedPayment = { ...payment, fixed_expense_rule_id: "r" };

  it("계좌 이름을 메모로 쓰고 없으면 기본 문구를 쓴다", () => {
    expect(toSavingsExpenseItems([savingsPayment], new Map(), () => "paid")).toEqual([
      {
        id: "p",
        user_id: "u",
        amount: 100,
        type: "expense",
        entry_type: "savings",
        category: "📩저축",
        memo: "적금",
        date: "2026-02-28",
        status: "paid",
        created_at: "c",
      },
    ]);
  });

  it("규칙의 카테고리, 이름, 기본 문구 순으로 쓴다", () => {
    const rule = { name: "월세", category: "" };
    const map = new Map([["r", rule as never]]);

    expect(toFixedExpenseItems([fixedPayment], map, (p) => p.status)[0]).toMatchObject({
      category: "월세",
      memo: "월세",
      entry_type: "expense",
      status: "scheduled",
    });
    expect(toFixedExpenseItems([fixedPayment], new Map(), () => "paid")[0]).toMatchObject({
      category: "고정지출",
      memo: "고정지출",
    });
  });

  it("빈 입력은 빈 배열이다", () => {
    expect(toSavingsExpenseItems([], new Map(), () => "paid")).toEqual([]);
    expect(toFixedExpenseItems([], new Map(), () => "paid")).toEqual([]);
  });
});

describe("카테고리 지출 비율", () => {
  it("수입·저축·투자를 빼고 금액순으로, 같은 금액은 먼저 나온 순으로 둔다", () => {
    expect(
      getCategoryExpenseItems([
        item("1", { category: "B", amount: 100 }),
        item("2", { category: "A", amount: 100 }),
        item("3", { category: "C", amount: 200 }),
        item("4", { type: "income", amount: 999 }),
        item("5", { entry_type: "savings", amount: 999 }),
        item("6", { entry_type: "investment", amount: 999 }),
      ]),
    ).toEqual([
      { category: "C", amount: 200, percentage: 50 },
      { category: "B", amount: 100, percentage: 25 },
      { category: "A", amount: 100, percentage: 25 },
    ]);
    expect(getCategoryExpenseItems([])).toEqual([]);
    expect(getCategoryExpenseItems([item("z", { amount: 0 })])[0].percentage).toBe(0);
  });
});

describe("상세 내역 정렬", () => {
  const items = [
    item("jan31", { date: "2026-01-31", amount: 300, category: "다", memo: "나 [[savings:x]]" }),
    item("mar1-early", { amount: 100, category: "가", memo: "다", type: "income" }),
    item("mar1-late", {
      amount: 100,
      category: "나",
      memo: "가",
      created_at: "2026-03-02T00:00:00.000Z",
    }),
    item("feb28", { date: "2026-02-28", amount: 200, category: "라", memo: "라" }),
  ];

  it("기본은 최신 날짜, 같은 날은 최신 생성순이고 원본을 바꾸지 않는다", () => {
    expect(ids(getSortedDetailItems(items, [], null))).toEqual([
      "mar1-late",
      "mar1-early",
      "feb28",
      "jan31",
    ]);
    expect(ids(items)).toEqual(["jan31", "mar1-early", "mar1-late", "feb28"]);
  });

  it.each([
    ["amount", "asc", ["mar1-late", "mar1-early", "feb28", "jan31"]],
    ["amount", "desc", ["jan31", "feb28", "mar1-late", "mar1-early"]],
    ["category", "asc", ["mar1-early", "mar1-late", "jan31", "feb28"]],
    ["memo", "asc", ["mar1-late", "jan31", "mar1-early", "feb28"]],
    ["type", "asc", ["mar1-early", "mar1-late", "feb28", "jan31"]],
    ["date", "asc", ["jan31", "feb28", "mar1-late", "mar1-early"]],
  ] as const)("%s %s", (key, direction, expected) => {
    expect(ids(getSortedDetailItems(items, [], { key, direction }))).toEqual(expected);
  });

  it("선택한 분류만 남기고, 날짜와 생성 시각이 같으면 입력 순서를 지킨다", () => {
    expect(ids(getSortedDetailItems(items, ["라", "다"], null))).toEqual(["feb28", "jan31"]);
    expect(ids(getSortedDetailItems([item("x"), item("y")], [], null))).toEqual(["x", "y"]);
    expect(getSortedDetailItems([], [], null)).toEqual([]);
  });
});

describe("달력 날짜 지도", () => {
  it("날짜별 건수를 센다", () => {
    expect(
      getDateMap([item("1"), item("2"), item("3", { date: "2026-03-31" })]),
    ).toEqual({ "2026-03-01": 2, "2026-03-31": 1 });
    expect(getDateMap([])).toEqual({});
  });
});
