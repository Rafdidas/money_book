"use client";

import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { formatWon } from "@/utils/money";
import type { getInvestmentTotals, getPortfolioAllocations } from "./calculations";
import { SECTION_BADGE_TONES } from "./format";
import type { InvestmentSummary } from "./types";

type InvestAllocationSectionProps = {
  portfolioAllocations: ReturnType<typeof getPortfolioAllocations>;
  investmentTotals: Pick<ReturnType<typeof getInvestmentTotals>, "isValuationReady">;
  investmentSummaries: InvestmentSummary[];
};

export default function InvestAllocationSection({
  portfolioAllocations,
  investmentTotals,
  investmentSummaries,
}: InvestAllocationSectionProps) {
  return (
    <section className="invest-allocation column-group column-group--gap-8">
      <div>
        <h3 className="title--sm">포트폴리오 비중</h3>
        <p className="caption--lg color-gray">
          최근 거래일 종가 기준 평가금액으로 자산 구성을 보여줍니다.
        </p>
      </div>
      <div className="invest-allocation--grid">
        {portfolioAllocations.map((allocation) => (
          <Card as="article" key={allocation.title} className="invest-allocation-card">
            <div className="row-group row-group--center row-group--between">
              <h4 className="title--sm">{allocation.title}</h4>
              {investmentTotals.isValuationReady ? (
                <Badge tone={SECTION_BADGE_TONES[allocation.title] ?? "teal"}>
                  {allocation.items.length.toLocaleString()}개
                </Badge>
              ) : null}
            </div>
            {investmentTotals.isValuationReady && allocation.items.length ? (
              <div className="invest-allocation-card--items">
                {allocation.items.map((item) => (
                  <div key={item.key} className="invest-allocation-item">
                    <div className="invest-allocation-item--heading">
                      <div>
                        <strong className="label--md">{item.label}</strong>
                        <span className="caption--md color-gray">
                          {item.detail}
                        </span>
                      </div>
                      <div className="tr">
                        <strong className="label--md">
                          {item.rate.toFixed(1)}%
                        </strong>
                        <span className="caption--md color-gray">
                          {formatWon(item.currentValue)}
                        </span>
                      </div>
                    </div>
                    <div
                      className="invest-allocation-item--progress"
                      role="progressbar"
                      aria-label={`${item.label} 비중 ${item.rate.toFixed(1)}%`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Number(Math.min(Math.max(item.rate, 0), 100).toFixed(1))}
                    >
                      <div
                        className="invest-allocation-item--progress-fill"
                        style={{ width: `${Math.min(item.rate, 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="invest-allocation-card--empty caption--md color-gray">
                {investmentSummaries.length
                  ? "최근 종가 업데이트 후 비중을 표시합니다."
                  : "종목을 추가하면 비중을 표시합니다."}
              </p>
            )}
          </Card>
        ))}
      </div>
    </section>
  );
}
