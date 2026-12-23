import { describe, expect, it } from "vitest";
import type { InvestmentStock } from "@/types/stock";
import {
  getAccountLimitSummaries,
  getInvestmentTotals,
  getPurchaseRecords,
  summarizeInvestments,
  toInvestmentStockPayload,
} from "./calculations";

const stock: InvestmentStock = {
  id: "a",
  symbol: "A",
  name: "가",
  market: "KOSPI",
  quantity: 0,
  unitPrice: 100,
  purchaseDate: "2025-12-31",
  createdAt: "2026-01-01",
  accountType: "ISA",
  currency: "KRW",
  memo: "",
};

describe("투자 계산의 경계값", () => {
  it("수량과 원금이 0이면 0으로 나누지 않는다", () => {
    const summaries = summarizeInvestments([stock], {}, null);

    expect(summaries[0]).toMatchObject({ averagePrice: 0, totalProfitRate: 0, hasQuote: false });
    expect(getInvestmentTotals(summaries)).toMatchObject({
      totalProfitRate: 0,
      dailyProfitRate: 0,
      isValuationReady: false,
    });
    expect(getInvestmentTotals([]).isValuationReady).toBe(false);
  });

  it("선택이 없으면 구매 기록도 없고 입력 배열은 바꾸지 않는다", () => {
    const stocks = [stock, { ...stock, id: "b", purchaseDate: "2026-01-01" }];

    expect(getPurchaseRecords(stocks, null)).toEqual([]);
    const [summary] = summarizeInvestments(stocks, {}, null);
    expect(getPurchaseRecords(stocks, summary).map((item) => item.id)).toEqual(["b", "a"]);
    expect(stocks.map((item) => item.id)).toEqual(["a", "b"]);
  });

  it("지정한 해의 구매분만 한도에 더한다", () => {
    const stocks = [{ ...stock, quantity: 2 }];

    expect(getAccountLimitSummaries(stocks, { ISA: 200, PENSION: 0 }, 2025)[0]).toMatchObject({
      investedAmount: 200,
      remainingAmount: 0,
      usageRate: 100,
    });
    expect(getAccountLimitSummaries(stocks, { ISA: 200, PENSION: 0 }, 2026)[0].investedAmount).toBe(
      0,
    );
  });

  it("DB에 보낼 때 id와 생성 시각을 뺀다", () => {
    const payload = toInvestmentStockPayload(stock);

    expect(Object.keys(payload)).not.toContain("id");
    expect(Object.keys(payload)).not.toContain("createdAt");
  });
});
