// 적금·고정지출 수정 폼에서 계좌가 채우는 값. 고정지출은 현재 금액을 빈 값으로 둔다.
export type RecurringFormValues = {
  amount: string;
  day: string;
  date: string;
  hasNoDate: boolean;
  name: string;
  currentAmount: string;
};

// 폼을 마지막으로 채운 계좌와 값
export type FilledRecurringForm = { id: string; values: RecurringFormValues };

export const hasSameRecurringFormValues = (
  left: RecurringFormValues,
  right: RecurringFormValues,
) => (Object.keys(left) as (keyof RecurringFormValues)[]).every((key) => left[key] === right[key]);

const isSameAmount = (left: string, right: string) =>
  left.replaceAll(",", "") === right.replaceAll(",", "");

// 채운 값 그대로인 칸만 새 계좌 값으로 바꾸고, 사용자가 고친(지운) 칸은 남긴다.
export const mergeRecurringFormValues = (
  current: RecurringFormValues,
  filled: RecurringFormValues,
  next: RecurringFormValues,
): RecurringFormValues => {
  // 날짜와 '없음' 선택은 함께 정해지는 값이라 하나라도 고쳤으면 둘 다 남긴다.
  const isDateEdited = current.date !== filled.date || current.hasNoDate !== filled.hasNoDate;

  return {
    amount: isSameAmount(current.amount, filled.amount) ? next.amount : current.amount,
    day: current.day === filled.day ? next.day : current.day,
    date: isDateEdited ? current.date : next.date,
    hasNoDate: isDateEdited ? current.hasNoDate : next.hasNoDate,
    name: current.name === filled.name ? next.name : current.name,
    currentAmount: isSameAmount(current.currentAmount, filled.currentAmount)
      ? next.currentAmount
      : current.currentAmount,
  };
};
