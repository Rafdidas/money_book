import { describe, expect, it } from "vitest";
import {
  getEffectiveActivePayments,
  getEffectivePausedPayments,
  getItemsInRange,
  getMemoWithPauseState,
  getRestorablePaymentIds,
  groupPaymentsByOwner,
  hasActivePayment,
  isLegacyRecurringPaused,
  mapLegacyPausedExpense,
  type RecurringPaymentRecord,
} from "./recurringPayments";

type Payment = RecurringPaymentRecord & { owner: string };
const payment = (
  id: string,
  date: string,
  status: Payment["status"] = "scheduled",
  createdAt = "2026-01-01T00:00:00.000Z",
  owner = "a",
): Payment => ({ id, payment_date: date, status, created_at: createdAt, owner });
const owner = (item: Payment) => item.owner;
const ids = (items: { id: string }[]) => items.map((item) => item.id);

// 3월: 취소 뒤 다시 만든 납입, 4월: 취소만 남은(일시정지) 납입
const history = [
  payment("old", "2026-03-31", "cancelled", "2026-01-01T00:00:00.000Z"),
  payment("new", "2026-03-31", "scheduled", "2026-02-01T00:00:00.000Z"),
  payment("paused-old", "2026-04-30", "cancelled", "2026-01-01T00:00:00.000Z"),
  payment("paused-new", "2026-04-30", "cancelled", "2026-02-01T00:00:00.000Z"),
  payment("other", "2026-04-30", "paid", "2026-01-01T00:00:00.000Z", "b"),
];

describe("납입 내역 유효 상태", () => {
  it("취소를 빼고 소유자·날짜별 최신 1건을 고른다", () => {
    expect(ids(getEffectiveActivePayments(history, owner))).toEqual(["new", "other"]);
  });

  it("생성 시각이 같으면 id가 큰 쪽을 고른다", () => {
    const items = [payment("a1", "2026-02-28"), payment("a2", "2026-02-28")];
    expect(ids(getEffectiveActivePayments(items, owner))).toEqual(["a2"]);
  });

  it("살아 있는 납입이 없는 날짜만 일시정지로 본다", () => {
    expect(ids(getEffectivePausedPayments(history, owner))).toEqual(["paused-new"]);
  });

  it("되돌릴 수 있는 id는 날짜별 최신 취소 1건이다", () => {
    const own = history.filter((item) => item.owner === "a");
    expect(getRestorablePaymentIds(own)).toEqual(["paused-new"]);
  });

  it("살아 있는 납입이 하나라도 있는지 본다", () => {
    expect(hasActivePayment(history)).toBe(true);
    expect(hasActivePayment([history[0]])).toBe(false);
    expect(hasActivePayment([])).toBe(false);
  });

  it("빈 입력은 빈 결과다", () => {
    expect(getEffectiveActivePayments([], owner)).toEqual([]);
    expect(getEffectivePausedPayments([], owner)).toEqual([]);
    expect(getRestorablePaymentIds([])).toEqual([]);
    expect(groupPaymentsByOwner([], owner).size).toBe(0);
  });

  it("소유자별로 묶어 납입일순으로 정렬하고 같은 날은 입력 순서를 지킨다", () => {
    const items = [
      payment("may", "2026-05-31"),
      payment("feb-1", "2026-02-28"),
      payment("feb-2", "2026-02-28"),
      payment("b", "2026-01-31", "scheduled", "2026-01-01T00:00:00.000Z", "b"),
    ];
    const grouped = groupPaymentsByOwner(items, owner);

    expect(ids(grouped.get("a")!)).toEqual(["feb-1", "feb-2", "may"]);
    expect(ids(grouped.get("b")!)).toEqual(["b"]);
    expect(ids(items)).toEqual(["may", "feb-1", "feb-2", "b"]);
  });
});

describe("메모 방식 일시정지 표시", () => {
  const savings = "적금 [[savings:%7B%7D]]";
  const fixed = "요금 [[fixed-expense:%7B%7D]]";

  it("메타가 있으면 표시를 메타 앞에 넣는다", () => {
    expect(getMemoWithPauseState(savings, true)).toBe(
      "적금 [[recurring-paused]] [[savings:%7B%7D]]",
    );
    expect(getMemoWithPauseState(fixed, true)).toBe(
      "요금 [[recurring-paused]] [[fixed-expense:%7B%7D]]",
    );
  });

  it("메타가 없으면 뒤에 붙이고 여러 번 적용해도 하나만 남는다", () => {
    const paused = getMemoWithPauseState("메모", true);
    expect(paused).toBe("메모 [[recurring-paused]]");
    expect(getMemoWithPauseState(paused, true)).toBe(paused);
    expect(getMemoWithPauseState("", true)).toBe("[[recurring-paused]]");
  });

  // 현재 동작: 표시를 지우면 표시 앞뒤 공백까지 함께 사라져 메타가 붙는다.
  it("해제하면 표시와 주변 공백을 지운다", () => {
    expect(getMemoWithPauseState(getMemoWithPauseState(savings, true), false)).toBe(
      "적금[[savings:%7B%7D]]",
    );
  });

  it("표시 여부를 반복 호출해도 같게 판정하고 취소 상태로 바꾼다", () => {
    const item = {
      id: "1",
      user_id: "u",
      amount: 1,
      type: "expense" as const,
      entry_type: null,
      category: "",
      memo: "메모 [[recurring-paused]]",
      date: "2026-02-28",
      created_at: "",
    };

    expect(isLegacyRecurringPaused(item)).toBe(true);
    expect(isLegacyRecurringPaused(item)).toBe(true);
    expect(isLegacyRecurringPaused({ ...item, memo: "메모" })).toBe(false);
    expect(mapLegacyPausedExpense(item)).toEqual({ ...item, status: "cancelled" });
  });
});

describe("기간 안의 내역", () => {
  const item = (date: string) => ({
    id: date,
    user_id: "user-1",
    amount: 1000,
    type: "expense" as const,
    entry_type: "savings" as const,
    category: "📩저축",
    memo: "",
    date,
    created_at: "2026-01-01T00:00:00.000Z",
  });

  it("시작일과 종료일을 포함하고 원래 순서를 유지한다", () => {
    const items = ["2026-03-31", "2026-02-28", "2026-03-01", "2026-04-01"].map(item);

    expect(ids(getItemsInRange(items, "2026-03-01", "2026-03-31"))).toEqual([
      "2026-03-31",
      "2026-03-01",
    ]);
  });
});
