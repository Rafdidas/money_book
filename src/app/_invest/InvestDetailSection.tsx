"use client";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { InvestmentStock } from "@/types/stock";
import { formatWon } from "@/utils/money";
import type { getPurchaseRecords } from "./calculations";
import {
  formatSignedPercent,
  formatSignedWon,
  getChangeClassName,
  investmentAccountLabel,
} from "./format";
import type { InvestmentSummary } from "./types";

type InvestDetailSectionProps = {
  selectedSummary: InvestmentSummary;
  selectedPurchaseRecords: ReturnType<typeof getPurchaseRecords>;
  deletingStockId: string;
  startStockEdit: (stock: InvestmentStock) => void;
  handleStockDelete: (stock: InvestmentStock) => Promise<void>;
};

export default function InvestDetailSection({
  selectedSummary,
  selectedPurchaseRecords,
  deletingStockId,
  startStockEdit,
  handleStockDelete,
}: InvestDetailSectionProps) {
  return (
    <section className="invest-detail column-group column-group--gap-16">
      <div className="invest-detail--header row-group row-group--center row-group--between">
        <div>
          <h4 className="title--sm">{selectedSummary.name}</h4>
          <p className="caption--md color-gray">
            {selectedSummary.symbol} · {selectedSummary.market} ·{" "}
            {investmentAccountLabel[selectedSummary.accountType]}
          </p>
        </div>
        <Badge tone="info">
          보유 기록 {selectedPurchaseRecords.length}건
        </Badge>
      </div>
      <div className="invest-detail--daily">
        <div>
          <span className="caption--md color-gray">최근 종가</span>
          <strong className="title--md">
            {selectedSummary.hasQuote
              ? formatWon(selectedSummary.currentPrice)
              : "-"}
          </strong>
        </div>
        <div className="tr">
          <span className="caption--md color-gray">전일 대비</span>
          <strong
            className={`label--lg ${
              selectedSummary.hasQuote
                ? getChangeClassName(selectedSummary.dailyProfit)
                : "color-gray"
            }`}
          >
            {selectedSummary.hasQuote
              ? `${formatSignedWon(selectedSummary.dailyProfit)} (${formatSignedPercent(selectedSummary.dailyProfitRate)})`
              : "최근 종가 업데이트 후 표시"}
          </strong>
        </div>
      </div>
      <div className="invest-detail--metrics">
        <div>
          <span className="caption--md color-gray">보유 수량</span>
          <strong className="label--lg">
            {selectedSummary.quantity.toLocaleString()}주
          </strong>
        </div>
        <div>
          <span className="caption--md color-gray">평균 매입가</span>
          <strong className="label--lg">
            {formatWon(selectedSummary.averagePrice)}
          </strong>
        </div>
        <div>
          <span className="caption--md color-gray">평가금액</span>
          <strong className="label--lg">
            {selectedSummary.hasQuote
              ? formatWon(selectedSummary.currentValue)
              : "-"}
          </strong>
        </div>
        <div>
          <span className="caption--md color-gray">평가손익</span>
          <strong
            className={`label--lg ${selectedSummary.hasQuote ? getChangeClassName(selectedSummary.totalProfit) : ""}`}
          >
            {selectedSummary.hasQuote
              ? formatSignedWon(selectedSummary.totalProfit)
              : "-"}
          </strong>
        </div>
      </div>
      <div className="invest-detail--purchases column-group column-group--gap-8">
        {selectedPurchaseRecords.map((stock) => (
          <article key={stock.id} className="invest-detail--purchase">
            <div className="invest-detail--purchase-copy">
              <strong className="label--md">
                {stock.purchaseDate || "구매일 미입력"}
              </strong>
              <span className="caption--md color-gray">
                {stock.quantity.toLocaleString()}주 ·{" "}
                {formatWon(stock.unitPrice)} ·{" "}
                {formatWon(stock.quantity * stock.unitPrice)}
              </span>
              {stock.memo ? (
                <span className="caption--md color-gray">{stock.memo}</span>
              ) : null}
            </div>
            <div className="row-group row-group--center row-group--gap-4">
              <Button
                type="button"
                variant="outline" size="xs"
                onClick={() => startStockEdit(stock)}
              >
                수정
              </Button>
              <Button
                type="button"
                variant="negative" size="xs"
                onClick={() => handleStockDelete(stock)}
                disabled={deletingStockId === stock.id}
              >
                {deletingStockId === stock.id ? "삭제 중" : "삭제"}
              </Button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
