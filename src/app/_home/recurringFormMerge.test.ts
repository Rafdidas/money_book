import { describe, expect, it } from "vitest";
import {
  hasSameRecurringFormValues,
  mergeRecurringFormValues,
} from "./recurringFormMerge";

const filled = {
  amount: "50,000",
  day: "15",
  date: "2026-04-15",
  hasNoDate: false,
  name: "여행",
  currentAmount: "0",
};
const next = {
  amount: "60,000",
  day: "20",
  date: "2026-05-20",
  hasNoDate: true,
  name: "새 여행",
  currentAmount: "1,000",
};

describe("mergeRecurringFormValues", () => {
  it("손대지 않은 값은 모두 새 값으로 바꾼다", () => {
    expect(mergeRecurringFormValues(filled, filled, next)).toEqual(next);
  });

  it("쉼표만 다른 금액은 손대지 않은 값이다", () => {
    const current = { ...filled, amount: "50000" };
    expect(mergeRecurringFormValues(current, filled, next).amount).toBe("60,000");
  });

  it("고치거나 지운 칸은 남긴다", () => {
    const current = { ...filled, amount: "", day: "1", name: "", currentAmount: "" };
    expect(mergeRecurringFormValues(current, filled, next)).toEqual({
      ...current,
      date: next.date,
      hasNoDate: next.hasNoDate,
    });
  });

  it.each([{ date: "2026-06-01" }, { hasNoDate: true }])(
    "날짜와 없음 선택은 하나만 고쳐도 둘 다 남긴다 (%o)",
    (change) => {
      const current = { ...filled, ...change };
      const merged = mergeRecurringFormValues(current, filled, next);
      expect([merged.date, merged.hasNoDate]).toEqual([current.date, current.hasNoDate]);
      expect(merged.amount).toBe(next.amount);
    },
  );

  it("값이 모두 같은지 비교한다", () => {
    expect(hasSameRecurringFormValues(filled, { ...filled })).toBe(true);
    expect(hasSameRecurringFormValues(filled, { ...filled, hasNoDate: true })).toBe(false);
  });
});
