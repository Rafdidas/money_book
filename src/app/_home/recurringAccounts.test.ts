import { describe, expect, it } from "vitest";
import {
  buildFixedExpenseAccounts,
  buildSavingsAccounts,
  filterAccountsForMonth,
  sumSavingsPaidByAccount,
} from "./recurringAccounts";
import { encodeFixedExpenseMemo, encodeSavingsMemo } from "./utils";
import type { Expense } from "@/types/expense";

const base = { today: new Date(2026, 2, 15), currentYear: 2026, currentMonth: 2 };
const expense = (
  id: string,
  date: string,
  amount: number,
  extra: Partial<Expense> = {},
): Expense => ({
  id,
  user_id: "u",
  amount,
  type: "expense",
  category: "📩저축",
  memo: "",
  date,
  created_at: "",
  entry_type: null,
  ...extra,
});
const savingsMeta = {
  id: "s",
  name: "여행",
  paymentDay: 31,
  maturityDate: "2026-04-30",
  initialAmount: 1000,
  hasNoMaturity: false,
};
const fixedMeta = {
  id: "f",
  name: "요금",
  paymentDay: 29,
  endDate: "2026-03-29",
  hasNoEndDate: false,
};
const emptySavings = {
  ...base,
  expenses: [],
  storedSavingsAccounts: [],
  storedSavingsPaymentsByAccount: new Map(),
  storedSavingsPaidTotals: new Map<string, number>(),
};
const emptyFixed = {
  ...base,
  expenses: [],
  storedFixedExpenseRules: [],
  storedFixedExpensePaymentsByRule: new Map(),
};
const payment = (id: string, date: string, amount: number) => ({
  id,
  user_id: "u",
  amount,
  payment_date: date,
  status: "scheduled" as const,
  paid_at: null,
  created_at: "",
  updated_at: "",
});

describe("적금 계좌 계산", () => {
  it("빈 입력은 빈 배열이다", () => {
    expect(buildSavingsAccounts(emptySavings)).toEqual([]);
  });

  it("메모 방식은 지난 납입만 누적하고 선택 월 금액과 다음 납입일을 고른다", () => {
    const memo = encodeSavingsMemo(savingsMeta);
    const [account] = buildSavingsAccounts({
      ...emptySavings,
      expenses: [
        expense("apr", "2026-04-30", 300, { memo }),
        expense("jan", "2026-01-31", 100, { memo }),
        expense("feb", "2026-02-28", 200, { memo: `${memo} [[recurring-paused]]` }),
        expense("mar", "2026-03-31", 250, { memo }),
      ],
    });

    // 표시가 메타 뒤에 있으면 메타를 읽지 못해 적금에서 빠진다.
    expect(account.items.map((entry) => entry.id)).toEqual(["jan", "mar", "apr"]);
    expect(account).toMatchObject({
      source: "legacy",
      currentAmount: 1100,
      monthlyPayment: 250,
      nextPaymentDate: "2026-03-31",
    });
  });

  it("화면에서 만든 일시정지 메모는 내역에 남고 누적에서만 빠진다", () => {
    const paused = `여행 [[recurring-paused]] ${encodeSavingsMemo(savingsMeta).replace("여행 ", "")}`;
    const [account] = buildSavingsAccounts({
      ...emptySavings,
      expenses: [expense("jan", "2026-01-31", 100, { memo: paused })],
    });

    expect(account.items).toHaveLength(1);
    expect(account.currentAmount).toBe(1000);
    expect(account.nextPaymentDate).toBe("2026-01-31");
  });

  it("메타가 없는 적금 카테고리는 이름·일자·금액으로 묶고 마지막 날짜가 만기다", () => {
    const [account] = buildSavingsAccounts({
      ...emptySavings,
      expenses: [
        expense("a", "2026-01-31", 100, { category: "적금", memo: "청약" }),
        expense("b", "2026-03-31", 100, { category: "적금", memo: "청약" }),
        expense("skip", "2026-03-31", 100),
      ],
    });

    expect(account).toMatchObject({ name: "청약", paymentDay: 31, maturityDate: "2026-03-31" });
    expect(account.items).toHaveLength(2);
  });

  it("계좌 방식은 만기가 없으면 마지막 납입일, 납입이 없으면 시작일을 쓰고 만기순으로 정렬한다", () => {
    const account = (id: string, start: string) => ({
      id,
      user_id: "u",
      name: id,
      monthly_amount: 500,
      payment_day: 15,
      start_date: start,
      maturity_date: null,
      has_no_maturity: true,
      initial_amount: 10,
      status: "active" as const,
      created_at: "",
      updated_at: "",
    });
    const accounts = buildSavingsAccounts({
      ...emptySavings,
      storedSavingsAccounts: [account("with", "2026-01-15"), account("none", "2026-01-01")],
      storedSavingsPaidTotals: new Map([["with", 100]]),
      storedSavingsPaymentsByAccount: new Map([
        [
          "with",
          [payment("1", "2026-03-15", 100), payment("2", "2026-04-15", 200)].map((entry) => ({
            ...entry,
            savings_account_id: "with",
          })),
        ],
      ]),
    });

    expect(accounts.map((entry) => entry.id)).toEqual(["none", "with"]);
    expect(accounts[0]).toMatchObject({
      maturityDate: "2026-01-01",
      currentAmount: 10,
      monthlyPayment: 500,
      nextPaymentDate: "2026-01-01",
      items: [],
    });
    expect(accounts[1]).toMatchObject({
      maturityDate: "2026-04-15",
      currentAmount: 110,
      monthlyPayment: 100,
      nextPaymentDate: "2026-03-15",
    });
  });
});

describe("계좌 방식 적금 누적액", () => {
  const account = {
    id: "a",
    user_id: "u",
    name: "a",
    monthly_amount: 500,
    payment_day: 15,
    start_date: "2020-01-15",
    maturity_date: null,
    has_no_maturity: true,
    initial_amount: 10,
    status: "active" as const,
    created_at: "",
    updated_at: "",
  };
  const paid = (
    id: string,
    owner: string,
    date: string,
    amount: number,
    status: "scheduled" | "paid" | "cancelled" = "scheduled",
    createdAt = "2026-01-01",
  ) => ({
    id,
    savings_account_id: owner,
    amount,
    payment_date: date,
    status,
    created_at: createdAt,
  });

  it("계좌별로 더하고 같은 날짜는 최신 한 건만, 취소는 빼고 센다", () => {
    const totals = sumSavingsPaidByAccount([
      paid("1", "a", "2020-01-15", 100),
      paid("2", "a", "2026-02-15", 200),
      paid("3", "a", "2026-02-15", 300, "paid", "2026-02-01"),
      paid("4", "a", "2026-03-15", 400, "cancelled"),
      paid("5", "b", "2026-02-15", 50),
    ]);

    expect([...totals]).toEqual([
      ["a", 400],
      ["b", 50],
    ]);
  });

  it("조회한 납입 목록이 아니라 누적액에 초기 금액을 더한다", () => {
    const [result] = buildSavingsAccounts({
      ...emptySavings,
      storedSavingsAccounts: [account],
      storedSavingsPaidTotals: new Map([["a", 5000]]),
    });

    expect(result.currentAmount).toBe(5010);
  });

  it("누적액을 읽지 못했으면 금액을 만들지 않는다", () => {
    const [result] = buildSavingsAccounts({
      ...emptySavings,
      storedSavingsAccounts: [account],
      storedSavingsPaidTotals: null,
    });

    expect(result.currentAmount).toBeNull();
  });
});

describe("고정지출 계산", () => {
  it("빈 입력은 빈 배열이다", () => {
    expect(buildFixedExpenseAccounts(emptyFixed)).toEqual([]);
  });

  it("메모 방식은 내역이 종료일보다 늦으면 종료일을 늘리고 지난 것뿐이면 마지막을 쓴다", () => {
    const memo = encodeFixedExpenseMemo(fixedMeta);
    const [account] = buildFixedExpenseAccounts({
      ...emptyFixed,
      currentMonth: 4,
      today: new Date(2026, 4, 1),
      expenses: [
        expense("apr", "2026-04-29", 200, { memo }),
        expense("feb", "2026-02-28", 100, { memo }),
      ],
    });

    expect(account).toMatchObject({
      source: "legacy",
      endDate: "2026-04-29",
      monthlyAmount: 200,
      nextPaymentDate: "2026-04-29",
    });
  });

  it("지출일, 이름 순으로 정렬하고 종료일 없는 규칙은 마지막 납입일을 쓴다", () => {
    const rule = (id: string, name: string, day: number) => ({
      id,
      user_id: "u",
      name,
      amount: 500,
      category: "",
      payment_day: day,
      start_date: "2026-01-01",
      end_date: null,
      has_no_end_date: true,
      status: "active" as const,
      created_at: "",
      updated_at: "",
    });
    const accounts = buildFixedExpenseAccounts({
      ...emptyFixed,
      storedFixedExpenseRules: [rule("c", "다", 5), rule("b", "나", 1), rule("a", "가", 5)],
      storedFixedExpensePaymentsByRule: new Map([
        ["a", [{ ...payment("1", "2026-03-05", 700), fixed_expense_rule_id: "a" }]],
      ]),
    });

    expect(accounts.map((entry) => entry.id)).toEqual(["b", "a", "c"]);
    expect(accounts[1]).toMatchObject({
      endDate: "2026-03-05",
      monthlyAmount: 700,
      nextPaymentDate: "2026-03-05",
    });
    expect(accounts[1].items[0]).toMatchObject({ category: "가", memo: "가" });
    expect(accounts[2]).toMatchObject({ endDate: "2026-01-01", monthlyAmount: 500 });
  });
});

describe("선택 월 계좌 거르기", () => {
  const accounts = [
    { id: "stored", source: "new" as const, items: [] },
    { id: "first", source: "legacy" as const, items: [expense("1", "2026-02-01", 1)] },
    { id: "last", source: "legacy" as const, items: [expense("2", "2026-02-28", 1)] },
    { id: "out", source: "legacy" as const, items: [expense("3", "2026-03-01", 1)] },
    { id: "empty", source: "new" as const, items: [expense("4", "2026-02-10", 1)] },
  ];

  it("월의 첫날과 말일을 포함하고, 계좌 방식은 전달한 납입 목록으로 판단한다", () => {
    const result = filterAccountsForMonth(
      accounts,
      new Map([["stored", [{ payment_date: "2026-02-28" }]]]),
      "2026-02-01",
      "2026-02-28",
    );

    expect(result.map((entry) => entry.id)).toEqual(["stored", "first", "last"]);
    expect(filterAccountsForMonth([], new Map(), "2026-02-01", "2026-02-28")).toEqual([]);
  });
});
