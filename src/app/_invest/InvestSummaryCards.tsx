"use client";

import { Card } from "@/components/ui/Card";
import { formatWon } from "@/utils/money";
import type { getInvestmentTotals, getLatestQuoteBaseDate, getLatestQuoteUpdatedAt } from "./calculations";
import { formatSignedPercent, formatSignedWon, getChangeClassName } from "./format";

type InvestSummaryCardsProps = {
  investmentTotals: ReturnType<typeof getInvestmentTotals>;
  latestQuoteBaseDate: ReturnType<typeof getLatestQuoteBaseDate>;
  latestQuoteUpdatedAt: ReturnType<typeof getLatestQuoteUpdatedAt>;
};

export default function InvestSummaryCards({
  investmentTotals,
  latestQuoteBaseDate,
  latestQuoteUpdatedAt,
}: InvestSummaryCardsProps) {
  return (
    <div className="invest-summary">
      <Card as="article" className="invest-summary--primary">
        <span className="label--md color-gray">총 평가금액</span>
        <strong className="invest-summary--major title--lg">
          {investmentTotals.isValuationReady
            ? formatWon(investmentTotals.currentValue)
            : "-"}
        </strong>
        <span className="caption--md color-gray">
          {investmentTotals.isValuationReady
            ? latestQuoteBaseDate
              ? `기준일 ${latestQuoteBaseDate}`
              : latestQuoteUpdatedAt
                ? `${latestQuoteUpdatedAt} 조회 기준`
                : "최근 거래일 종가 기준 평가"
            : "최근 종가 업데이트 후 표시"}
        </span>
      </Card>
      <Card as="article" className="invest-summary--item">
        <span className="label--md color-gray">총 투자금액</span>
        <strong className="title--md">
          {formatWon(investmentTotals.totalCost)}
        </strong>
      </Card>
      <Card as="article" className="invest-summary--item">
        <span className="label--md color-gray">총 평가손익</span>
        <strong
          className={`title--md ${investmentTotals.isValuationReady ? getChangeClassName(investmentTotals.totalProfit) : ""}`}
        >
          {investmentTotals.isValuationReady
            ? formatSignedWon(investmentTotals.totalProfit)
            : "-"}
        </strong>
      </Card>
      <Card as="article" className="invest-summary--item">
        <span className="label--md color-gray">총 수익률</span>
        <strong
          className={`title--md ${investmentTotals.isValuationReady ? getChangeClassName(investmentTotals.totalProfitRate) : ""}`}
        >
          {investmentTotals.isValuationReady
            ? formatSignedPercent(investmentTotals.totalProfitRate)
            : "-"}
        </strong>
      </Card>
      <Card as="article" className="invest-summary--item">
        <span className="label--md color-gray">전일 대비</span>
        <strong
          className={`title--md ${investmentTotals.isValuationReady ? getChangeClassName(investmentTotals.dailyProfit) : ""}`}
        >
          {investmentTotals.isValuationReady
            ? formatSignedWon(investmentTotals.dailyProfit)
            : "-"}
        </strong>
        <span
          className={`caption--md ${investmentTotals.isValuationReady ? getChangeClassName(investmentTotals.dailyProfitRate) : "color-gray"}`}
        >
          {investmentTotals.isValuationReady
            ? `전일 대비 ${formatSignedPercent(investmentTotals.dailyProfitRate)}`
            : "최근 종가 업데이트 후 표시"}
        </span>
      </Card>
    </div>
  );
}
