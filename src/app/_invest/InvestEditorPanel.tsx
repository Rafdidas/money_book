"use client";

import AppIcon from "@/components/common/AppIcon";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Select, TextInput } from "@/components/ui/FormControl";
import type { InvestmentAccountType } from "@/types/stock";
import { formatDecimalInput } from "@/utils/numberInput";
import type { useInvestmentForm } from "./useInvestmentForm";
import type { useStockSearch } from "./useStockSearch";

type InvestEditorPanelProps = ReturnType<typeof useStockSearch> &
  ReturnType<typeof useInvestmentForm>;

export default function InvestEditorPanel({
  stockQuery,
  setStockQuery,
  setIsStockQueryComposing,
  stockSearchItems,
  setStockSearchItems,
  selectedStock,
  setSelectedStock,
  isStockSearching,
  stockPurchaseDate,
  setStockPurchaseDate,
  stockQuantity,
  setStockQuantity,
  stockUnitPrice,
  setStockUnitPrice,
  stockAccountType,
  setStockAccountType,
  stockMemo,
  setStockMemo,
  editingStockId,
  isStockSubmitting,
  startStockCreate,
  handleStockSubmit,
}: InvestEditorPanelProps) {
  return (
      <Card as="aside" className="invest-editor column-group column-group--gap-16">
        <div className="main-overview--section-header row-group row-group--center row-group--between">
          <div>
            <h3 className="main-overview--title title--sm">
              {editingStockId ? "보유 기록 수정" : "종목 추가"}
            </h3>
            <p className="caption--md invest-section--description">
              {editingStockId
                ? "선택한 보유 기록을 변경합니다."
                : "현재 보유 중인 종목을 기록합니다."}
            </p>
          </div>
          <Badge tone="success">KRW</Badge>
        </div>
        {editingStockId ? (
          <Button
            type="button"
            variant="outline" size="sm" full
            onClick={startStockCreate}
          >
            새 종목 추가로 전환
          </Button>
        ) : null}
        <div className="main-overview--form">
          <div className="main-overview--field">
            <label className="label--md" htmlFor="stock-search-input">
              종목 검색
            </label>
            <div className="autocomplete">
              <div className={`autocomplete__control ${selectedStock ? "is-selected" : ""}`}>
                <input
                  id="stock-search-input"
                  className="autocomplete__input"
                  type="text"
                  placeholder="종목명 또는 코드"
                  aria-label="종목 검색"
                  value={stockQuery}
                  readOnly={Boolean(selectedStock)}
                  onChange={(event) => {
                    setStockQuery(event.target.value);
                    setSelectedStock(null);
                  }}
                  onCompositionStart={() => setIsStockQueryComposing(true)}
                  onCompositionEnd={(event) => {
                    setIsStockQueryComposing(false);
                    setStockQuery(event.currentTarget.value);
                  }}
                />
                {selectedStock ? (
                  <button
                    type="button"
                    className="autocomplete__clear"
                    aria-label="선택한 종목 지우기"
                    onClick={() => {
                      setSelectedStock(null);
                      setStockQuery("");
                      setStockSearchItems([]);
                    }}
                  >
                    <AppIcon name="close" />
                  </button>
                ) : (
                  <AppIcon name="arrow_drop_down" className="autocomplete__icon" />
                )}
              </div>
              {stockSearchItems.length || isStockSearching ? (
                <ul className="autocomplete__list">
                  {isStockSearching ? (
                    <li className="autocomplete__item label--md">검색 중...</li>
                  ) : (
                    stockSearchItems.map((stock) => (
                      <li key={`${stock.market}-${stock.symbol}`}>
                        <button
                          type="button"
                          className="autocomplete__item"
                          onClick={() => {
                            setSelectedStock(stock);
                            setStockQuery(`${stock.name} (${stock.symbol})`);
                            setStockSearchItems([]);
                          }}
                        >
                          <span className="label--md">{stock.name}</span>
                          <span className="caption--md color-gray">
                            {stock.symbol} · {stock.market}
                          </span>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              ) : null}
            </div>
          </div>
          <label className="main-overview--field">
            <span className="label--md">계좌 구분</span>
            <Select
              className="main-overview--control body--sm"
              value={stockAccountType}
              onChange={(event) =>
                setStockAccountType(event.target.value as InvestmentAccountType)
              }
            >
              <option value="GENERAL">일반계좌</option>
              <option value="ISA">ISA</option>
              <option value="PENSION">연금저축</option>
            </Select>
          </label>
          <label className="main-overview--field">
            <span className="label--md">구매일 (선택)</span>
            <TextInput
              className="main-overview--control body--sm"
              type="date"
              value={stockPurchaseDate}
              onChange={(event) => setStockPurchaseDate(event.target.value)}
            />
          </label>
          <div className="grid-col-2">
            <label className="main-overview--field">
              <span className="label--md">수량</span>
              <TextInput
                className="main-overview--control body--sm"
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={stockQuantity}
                onChange={(event) =>
                  setStockQuantity(formatDecimalInput(event.target.value, 6))
                }
              />
            </label>
            <label className="main-overview--field">
              <span className="label--md">평균 매입단가</span>
              <TextInput
                className="main-overview--control body--sm"
                type="text"
                inputMode="decimal"
                placeholder="1주 단가"
                value={stockUnitPrice}
                onChange={(event) =>
                  setStockUnitPrice(formatDecimalInput(event.target.value, 2))
                }
              />
            </label>
          </div>
          <label className="main-overview--field">
            <span className="label--md">메모</span>
            <TextInput
              className="main-overview--control body--sm"
              type="text"
              placeholder="선택 입력"
              value={stockMemo}
              onChange={(event) => setStockMemo(event.target.value)}
            />
          </label>
          <Button
            type="button"
            variant="primary" size="md" full className="main-overview--submit"
            onClick={handleStockSubmit}
            disabled={isStockSubmitting}
          >
            {isStockSubmitting
              ? "저장 중..."
              : editingStockId
                ? "수정 저장"
                : "종목 추가"}
          </Button>
        </div>
      </Card>
  );
}
