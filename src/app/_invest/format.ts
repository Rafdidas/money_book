import type { BadgeTone } from "@/components/ui/Badge";
import type { InvestmentAccountType, LimitAccountType } from "@/types/stock";
import { formatWon } from "@/utils/money";

export const formatKoreanNumber = (value: number) => {
  const units = [
    { value: 1000, label: "천" },
    { value: 100, label: "백" },
    { value: 10, label: "십" },
  ];
  let remainder = value;
  let result = "";

  units.forEach((unit) => {
    const count = Math.floor(remainder / unit.value);
    if (!count) return;
    result += `${count === 1 ? "" : count}${unit.label}`;
    remainder %= unit.value;
  });

  return `${result}${remainder || ""}`;
};
// 수정 폼에 채우는 값. toLocaleString 기본값은 소수 셋째 자리에서 반올림하므로 쓰지 않는다.
// parseFormattedNumber로 되돌리면 원래 숫자가 나와야 한다.
export const formatEditableNumber = (value: number) =>
  value.toLocaleString("en-US", { maximumSignificantDigits: 17 });
export const formatKoreanWon = (value: number) => {
  const roundedValue = Math.floor(value);
  if (!roundedValue) return "";
  if (roundedValue < 10000) return formatWon(roundedValue);

  const eok = Math.floor(roundedValue / 100000000);
  const man = Math.floor((roundedValue % 100000000) / 10000);
  const parts = [];

  if (eok) parts.push(`${formatKoreanNumber(eok)}억`);
  if (man) parts.push(`${formatKoreanNumber(man)}만`);

  return `${parts.join(" ")}원`;
};
export const getChangeClassName = (value: number) =>
  value > 0 ? "color-red" : value < 0 ? "color-blue" : "color-gray";
export const investmentAccountLabel: Record<InvestmentAccountType, string> = {
  GENERAL: "일반계좌",
  ISA: "ISA",
  PENSION: "연금저축",
};
export const ACCOUNT_BADGE_TONES: Record<LimitAccountType, BadgeTone> = {
  ISA: "violet",
  PENSION: "success",
};
export const SECTION_BADGE_TONES: Record<string, BadgeTone> = {
  "종목별 비중": "info",
  "계좌별 배분": "violet",
  "시장별 배분": "success",
  "통화별 배분": "teal",
};
export const formatSignedPercent = (value: number) =>
  `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
export const formatSignedWon = (value: number) =>
  `${value > 0 ? "+" : value < 0 ? "-" : ""}${Math.round(Math.abs(value)).toLocaleString()}원`;
export const formatBaseDate = (baseDate: string | undefined) => {
  if (!baseDate || !/^\d{8}$/.test(baseDate)) return "";
  return `${baseDate.slice(0, 4)}.${baseDate.slice(4, 6)}.${baseDate.slice(6, 8)}`;
};
