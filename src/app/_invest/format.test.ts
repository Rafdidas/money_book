import { describe, expect, it } from "vitest";
import {
  formatBaseDate,
  formatKoreanNumber,
  formatKoreanWon,
  formatSignedPercent,
  formatSignedWon,
} from "./format";

describe("투자 표시 형식의 경계값", () => {
  it("한글 금액", () => {
    expect([0, 1, 10, 1000, 9999].map(formatKoreanNumber)).toEqual([
      "",
      "1",
      "십",
      "천",
      "9천9백9십9",
    ]);
    expect([0, 0.9, 9999.9, 10000, 100000001].map(formatKoreanWon)).toEqual([
      "",
      "",
      "9,999원",
      "1만원",
      "1억원",
    ]);
  });

  it("부호와 기준일", () => {
    expect([0.4, -0.4, 0].map(formatSignedWon)).toEqual(["+0원", "-0원", "0원"]);
    expect([0.04, -0.04, 0].map(formatSignedPercent)).toEqual(["+0.0%", "-0.0%", "0.0%"]);
    expect([undefined, "", "2026-03-19", "20260319"].map(formatBaseDate)).toEqual([
      "",
      "",
      "",
      "2026.03.19",
    ]);
  });
});
