"use client";

import type { Dispatch, SetStateAction } from "react";
import AppIcon from "@/components/common/AppIcon";
import { Badge } from "@/components/ui/Badge";
import { formatWon } from "@/utils/money";
import {
  formatSignedPercent,
  formatSignedWon,
  getChangeClassName,
  investmentAccountLabel,
} from "./format";
import type { InvestmentSummary, StockSortKey } from "./types";

type InvestHoldingsTableProps = {
  investmentSummaries: InvestmentSummary[];
  selectedSummary: InvestmentSummary | null;
  stockQuoteMessage: string;
  handleStockSort: (key: StockSortKey) => void;
  setSelectedGroupKey: Dispatch<SetStateAction<string>>;
};

export default function InvestHoldingsTable({
  investmentSummaries,
  selectedSummary,
  stockQuoteMessage,
  handleStockSort,
  setSelectedGroupKey,
}: InvestHoldingsTableProps) {
  return (
    <>
      <div className="main-overview--section-header row-group row-group--center row-group--between">
        <div>
          <h3 className="main-overview--title title--sm">보유 종목</h3>
          <p className="invest-section--description caption--lg">
            금융위원회 데이터는 실시간이 아니며 최근 거래일 종가 기준입니다.
            데이터는 일 1회 갱신되고, 기준일자로부터 영업일 하루 뒤 오후 1시 이후
            업데이트됩니다.
          </p>
          <p className="invest-section--description caption--lg">
            데이터 보유기관 연계 후 개방되는 정보라 실제 계좌 평가와 차이가 있을
            수 있습니다. 금요일 데이터는 보통 다음 영업일에 제공됩니다.
          </p>
          {stockQuoteMessage ? (
            <p className="invest-section--notice caption--lg">
              {stockQuoteMessage}
            </p>
          ) : null}
        </div>
        <Badge tone="violet">
          {investmentSummaries.length.toLocaleString()}개 보유
        </Badge>
      </div>
      <div className="table--wrap table--wrap__invest">
        <table className="table table--invest invest-holdings--table">
          <thead>
            <tr>
              <th>
                <div className="row-group row-group--center row-group--gap-4 first-th">
                  종목명
                  <button
                    type="button"
                    className="sort-btn"
                    aria-label="종목명 정렬"
                    onClick={() => handleStockSort("name")}
                  >
                    <AppIcon name="unfold_more" />
                  </button>
                </div>
              </th>
              <th>최근 종가</th>
              <th>
                <div className="row-group row-group--center row-group--gap-4">
                  평가손익
                  <button
                    type="button"
                    className="sort-btn"
                    aria-label="총 수익 정렬"
                    onClick={() => handleStockSort("totalProfit")}
                  >
                    <AppIcon name="unfold_more" />
                  </button>
                </div>
              </th>
              <th>
                <div className="row-group row-group--center row-group--gap-4">
                  매입 / 평가
                  <button
                    type="button"
                    className="sort-btn"
                    aria-label="총 금액 정렬"
                    onClick={() => handleStockSort("totalCost")}
                  >
                    <AppIcon name="unfold_more" />
                  </button>
                </div>
              </th>
              <th>
                <div className="row-group row-group--center row-group--gap-4">
                  전일 대비
                  <button
                    type="button"
                    className="sort-btn"
                    aria-label="전일 대비 정렬"
                    onClick={() => handleStockSort("dailyProfit")}
                  >
                    <AppIcon name="unfold_more" />
                  </button>
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            {investmentSummaries.length ? (
              investmentSummaries.map((stock) => {
                const totalProfitClassName = stock.hasQuote
                  ? getChangeClassName(stock.totalProfit)
                  : "color-gray";
                const dailyProfitClassName = stock.hasQuote
                  ? getChangeClassName(stock.dailyProfit)
                  : "color-gray";

                return (
                  <tr
                    key={stock.groupKey}
                    className={
                      selectedSummary?.groupKey === stock.groupKey
                        ? "is-selected"
                        : ""
                    }
                    onClick={() => setSelectedGroupKey(stock.groupKey)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" && event.key !== " ") return;
                      event.preventDefault();
                      setSelectedGroupKey(stock.groupKey);
                    }}
                    role="button"
                    tabIndex={0}
                    aria-pressed={selectedSummary?.groupKey === stock.groupKey}
                  >
                    <td className="tl">
                      <div className="invest-holdings--select column-group column-group--gap-4">
                        <p className="label--lg">{stock.name}</p>
                        <span className="caption--md color-gray">
                          {stock.symbol} · {stock.market} ·{" "}
                          {stock.quantity.toLocaleString()}주
                        </span>
                        <Badge tone="info" className="caption--md">
                          {investmentAccountLabel[stock.accountType]}
                        </Badge>
                      </div>
                    </td>
                    <td className="tr">
                      <p className="label--lg">
                        {stock.hasQuote ? formatWon(stock.currentPrice) : "-"}
                      </p>
                      <span className="caption--md color-gray">
                        평균 {formatWon(stock.averagePrice)}
                      </span>
                    </td>
                    <td className="tr">
                      <p className={`label--lg ${totalProfitClassName}`}>
                        {stock.hasQuote
                          ? formatSignedPercent(stock.totalProfitRate)
                          : "-"}
                      </p>
                      <span className={`caption--md ${totalProfitClassName}`}>
                        {stock.hasQuote
                          ? formatSignedWon(stock.totalProfit)
                          : "조회 전"}
                      </span>
                    </td>
                    <td className="tr">
                      <p className="label--lg">{formatWon(stock.totalCost)}</p>
                      <span className="caption--md color-gray">
                        평가{" "}
                        {stock.hasQuote ? formatWon(stock.currentValue) : "-"}
                      </span>
                    </td>
                    <td className="tr">
                      <p className={`label--lg ${dailyProfitClassName}`}>
                        {stock.hasQuote
                          ? formatSignedPercent(stock.dailyProfitRate)
                          : "-"}
                      </p>
                      <span className={`caption--md ${dailyProfitClassName}`}>
                        {stock.hasQuote
                          ? formatSignedWon(stock.dailyProfit)
                          : "조회 전"}
                      </span>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td className="invest-empty" colSpan={5}>
                  등록된 주식이 없습니다. 종목을 추가해 투자 현황을 확인해보세요.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
