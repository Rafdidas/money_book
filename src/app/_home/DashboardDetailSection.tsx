"use client";

import AppIcon from "@/components/common/AppIcon";
import Checkbox from "@/components/common/Checkbox";
import { Badge } from "@/components/ui/Badge";
import { MultiSelect } from "@/components/ui/MultiSelect";
import DetailBulkActionBar from "./DetailBulkActionBar";
import type { useDetailSelection } from "./useDetailSelection";
import {
  formatCurrency,
  formatDetailDate,
  formatWon,
  getVisibleMemo,
  isInvestmentItem,
  isSavingsItem,
} from "./utils";

type DashboardDetailSectionProps = ReturnType<typeof useDetailSelection>;

export default function DashboardDetailSection({
  detailCategoryOptions,
  selectedDetailCategories,
  detailItems,
  detailFilterSummary,
  selectableDetailIds,
  selectedDetailIds,
  detailBulkSummary,
  allSelectableDetailsSelected,
  someSelectableDetailsSelected,
  isDetailBulkDeleting,
  handleDetailCategoryFilterChange,
  handleDetailSort,
  handleDetailSelectionChange,
  handleAllDetailSelectionChange,
  clearDetailSelection,
  handleBulkDetailDelete,
}: DashboardDetailSectionProps) {
  return (
    <div className="main-detail">
      <div className="detail-filter">
        <MultiSelect
          ariaLabel="상세내용 분류 필터"
          options={detailCategoryOptions}
          value={selectedDetailCategories}
          onValueChange={handleDetailCategoryFilterChange}
          placeholder="전체 분류"
          emptyText="일치하는 분류가 없습니다."
        />
        <p className="detail-filter__summary" aria-live="polite">
          <span>
            총 <strong>{detailFilterSummary.count.toLocaleString()}</strong>건
          </span>
          <span className="detail-filter__income">
            수입 <strong>{formatWon(detailFilterSummary.income)}</strong>
          </span>
          <span className="detail-filter__expense">
            지출 <strong>{formatWon(detailFilterSummary.expense)}</strong>
          </span>
          {detailFilterSummary.savings ? (
            <span className="detail-filter__savings">
              저축 <strong>{formatWon(detailFilterSummary.savings)}</strong>
            </span>
          ) : null}
        </p>
      </div>
      <div className="row-group row-group--flex row-group--top row-group--gap-16">
        <div className="table--wrap">
          <table className="table detail-table">
            <colgroup>
              <col style={{ width: "48px" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "19%" }} />
              <col style={{ width: "29%" }} />
              <col style={{ width: "19%" }} />
            </colgroup>
            <thead>
              <tr>
                <th className="detail-table__selection">
                  <Checkbox
                    checked={allSelectableDetailsSelected}
                    indeterminate={someSelectableDetailsSelected}
                    disabled={selectableDetailIds.size === 0 || isDetailBulkDeleting}
                    onChange={handleAllDetailSelectionChange}
                    className="checkbox--compact"
                  >
                    <span className="detail-table__a11y-label">삭제 가능한 내역 전체 선택</span>
                  </Checkbox>
                </th>

                <th>
                  <div className="row-group row-group--center row-group--gap-4">
                    카테고리
                    <button
                      type="button"
                      className="sort-btn"
                      aria-label="카테고리 정렬"
                      onClick={() => handleDetailSort("category")}
                    >
                      <AppIcon name="unfold_more" />
                    </button>
                  </div>
                </th>
                <th>
                  <div className="row-group row-group--center row-group--gap-4">
                    종류
                    <button
                      type="button"
                      className="sort-btn"
                      aria-label="종류 정렬"
                      onClick={() => handleDetailSort("type")}
                    >
                      <AppIcon name="unfold_more" />
                    </button>
                  </div>
                </th>
                <th>
                  <div className="row-group row-group--center row-group--gap-4">
                    금액
                    <button
                      type="button"
                      className="sort-btn"
                      aria-label="금액 정렬"
                      onClick={() => handleDetailSort("amount")}
                    >
                      <AppIcon name="unfold_more" />
                    </button>
                  </div>
                </th>
                <th>
                  <div className="row-group row-group--center row-group--gap-4">
                    내용
                    <button
                      type="button"
                      className="sort-btn"
                      aria-label="내용 정렬"
                      onClick={() => handleDetailSort("memo")}
                    >
                      <AppIcon name="unfold_more" />
                    </button>
                  </div>
                </th>
                <th>
                  <div className="row-group row-group--center row-group--gap-4">
                    날짜
                    <button
                      type="button"
                      className="sort-btn"
                      aria-label="날짜 정렬"
                      onClick={() => handleDetailSort("date")}
                    >
                      <AppIcon name="unfold_more" />
                    </button>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              {detailItems.length ? (
                detailItems.map((item) => {
                  const isIncome = item.type === "income";
                  const isSavings = isSavingsItem(item);
                  const isInvestment = isInvestmentItem(item);
                  const isPaused = item.status === "cancelled";
                  const isSelectable = selectableDetailIds.has(item.id);
                  return (
                    <tr key={item.id}>
                      <td className="detail-table__selection">
                        <Checkbox
                          checked={selectedDetailIds.has(item.id)}
                          disabled={!isSelectable || isDetailBulkDeleting}
                          onChange={(checked) => handleDetailSelectionChange(item.id, checked)}
                          className="checkbox--compact"
                        >
                          <span className="detail-table__a11y-label">
                            {isSelectable
                              ? `${item.category} ${formatDetailDate(item.date)} 내역 선택`
                              : "정기 항목은 해당 관리 메뉴에서 변경해주세요"}
                          </span>
                        </Checkbox>
                      </td>

                      <td>{item.category}</td>
                      <td>
                        <Badge
                          tone={
                            isInvestment
                              ? "violet"
                              : isSavings
                                ? "info"
                                : isIncome
                                  ? "success"
                                  : "danger"
                          }
                        >
                          {isInvestment
                            ? "투자"
                            : isSavings
                              ? "저축"
                              : isIncome
                                ? "수입"
                                : "지출"}
                        </Badge>
                        {isPaused ? (
                          <Badge className="recurring-status">일시정지</Badge>
                        ) : null}
                      </td>
                      <td>{formatCurrency(item.amount)}</td>
                      <td>{getVisibleMemo(item.memo) || "-"}</td>
                      <td>{formatDetailDate(item.date)}</td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6}>이번 달 내역이 없습니다.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {/* <div className="card">
          <div className="empty title--lg">데이터 추가 예정</div>
        </div> */}
      </div>
      {detailBulkSummary.count > 0 ? (
        <DetailBulkActionBar
          count={detailBulkSummary.count}
          total={detailBulkSummary.total}
          isDeleting={isDetailBulkDeleting}
          onClear={clearDetailSelection}
          onDelete={handleBulkDetailDelete}
        />
      ) : null}

    </div>
  );
}
