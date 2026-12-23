"use client";

import AppIcon from "@/components/common/AppIcon";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DateField } from "@/components/ui/DateField";
import { Select, TextInput } from "@/components/ui/FormControl";
import { Tabs } from "@/components/ui/Tabs";
import type { CustomCategory } from "@/lib/api/customCategories";
import { formatIntegerInput } from "@/utils/numberInput";
import { customCategoryValue } from "./constants";
import type { InlineEntryType, InlineFormMode } from "./types";
import type { useEntryForm } from "./useEntryForm";
import { getVisibleMemo } from "./utils";

type EntryFormCardProps = ReturnType<typeof useEntryForm> & {
  onOpenCategoryManager: () => void;
  onDeleteCategory: (category: CustomCategory) => Promise<boolean>;
};

export default function EntryFormCard({
  inlineFormMode,
  inlineEditingId,
  inlineAmount,
  inlineCategory,
  inlineCustomCategory,
  inlineMemo,
  inlineDate,
  inlineType,
  isInlineSubmitting,
  isInlineDeleting,
  inlineEditItems,
  selectedInlineExpense,
  activeCategoryOptions,
  activeInlineTabType,
  recentCustomCategories,
  setInlineEditingId,
  setInlineAmount,
  setInlineCategory,
  setInlineCustomCategory,
  setInlineMemo,
  setInlineDate,
  handleInlineModeChange,
  handleInlineTypeChange,
  handleInlineClassificationChange,
  handleInlineSubmit,
  handleInlineDelete,
  onOpenCategoryManager,
  onDeleteCategory,
}: EntryFormCardProps) {
  return (
    <Card as="div" className="overview-card main-overview--form-card column-group--center">
      <div className="column-group column-group--gap-16">
        <div className="main-overview--section-header row-group row-group--center row-group--between">
          <h4 className="main-overview--title title--sm">내역 추가/수정</h4>
          <Tabs<InlineFormMode>
            ariaLabel="내역 입력 모드"
            className="main-overview--tabs bodyBold--sm"
            items={[
              { value: "create", label: "추가" },
              { value: "edit", label: "수정" },
            ]}
            value={inlineFormMode}
            onValueChange={handleInlineModeChange}
          />
        </div>
        <div className="main-overview--form">
          {inlineFormMode === "edit" ? (
            <label className="main-overview--field">
              <span className="label--md">이번 달 수정할 직접 입력 내역</span>
              <Select
                className="main-overview--control body--sm"
                value={inlineEditingId}
                onChange={(event) => setInlineEditingId(event.target.value)}
                disabled={inlineEditItems.length === 0}
              >
                {inlineEditItems.length === 0 ? (
                  <option value="">이번 달 직접 입력 내역 없음</option>
                ) : (
                  inlineEditItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.date} · {getVisibleMemo(item.memo) || item.category}{" "}
                      · {item.amount.toLocaleString()}원
                    </option>
                  ))
                )}
              </Select>
            </label>
          ) : null}
          <Tabs<InlineEntryType>
            ariaLabel="내역 유형"
            className="main-overview--type-toggle main-overview--type-toggle__grid bodyBold--sm"
            items={[
              { value: "expense", label: "지출" },
              { value: "income", label: "수입" },
              { value: "savings", label: "저축" },
              { value: "investment", label: "투자" },
            ]}
            value={activeInlineTabType}
            onValueChange={handleInlineTypeChange}
          />
          {inlineType === "investment" ? (
            <p className="label--md invest-noti">
              투자금은 현재 주가와 무관하게, 투자한 금액을 기록하기 위한
              내역입니다.
            </p>
          ) : null}
          {inlineFormMode === "edit" ? (
            <label className="main-overview--field">
              <span className="label--md">대카테고리 변경</span>
              <Select
                className="main-overview--control body--sm"
                value={inlineType}
                onChange={(event) =>
                  handleInlineClassificationChange(
                    event.target.value as InlineEntryType,
                  )
                }
              >
                <option value="expense">지출</option>
                <option value="income">수입</option>
                <option value="savings">저축</option>
                <option value="investment">투자</option>
              </Select>
            </label>
          ) : null}
          <div className="main-overview--form-grid">
            <label className="main-overview--field">
              <span className="label--md">카테고리</span>
              <Select
                className="main-overview--control body--sm"
                value={inlineCategory}
                onChange={(event) => setInlineCategory(event.target.value)}
              >
                {activeCategoryOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
                <option value={customCategoryValue}>직접 입력</option>
              </Select>
            </label>
            <label className="main-overview--field">
              <span className="label--md">날짜</span>
              <DateField
                className="main-overview--control body--sm"
                value={inlineDate}
                onChange={setInlineDate}
              />
            </label>
          </div>
          <Button
            type="button"
            variant="outline" size="sm"
            onClick={() => onOpenCategoryManager()}
          >
            카테고리 관리
          </Button>
          {inlineCategory === customCategoryValue ? (
            <div className="main-overview--field">
              <label
                className="label--md"
                htmlFor="inline-custom-category"
              >
                직접입력 카테고리
              </label>
              {recentCustomCategories.length ? (
                <div
                  className="main-overview--custom-category-list"
                  role="group"
                  aria-label="최근 직접입력 카테고리"
                >
                  {recentCustomCategories.map((customCategory) => (
                    <span
                      className="main-overview--custom-category-chip"
                      key={customCategory.id}
                    >
                      <button
                        type="button"
                        onClick={() => setInlineCustomCategory(customCategory.name)}
                      >
                        {customCategory.name}
                      </button>
                      <button
                        type="button"
                        aria-label={`${customCategory.name} 최근 카테고리 삭제`}
                        onClick={() => void onDeleteCategory(customCategory)}
                      >
                        <AppIcon name="close" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
              <TextInput
                id="inline-custom-category"
                className="main-overview--control body--sm"
                type="text"
                placeholder="예: 병원, 선물"
                value={inlineCustomCategory}
                onChange={(event) =>
                  setInlineCustomCategory(event.target.value)
                }
              />
            </div>
          ) : null}
          <div className="main-overview--form-grid">
            <label className="main-overview--field">
              <span className="label--md">금액</span>
              <TextInput
                className="main-overview--control body--sm"
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={inlineAmount}
                onChange={(event) =>
                  setInlineAmount(formatIntegerInput(event.target.value))
                }
              />
            </label>
            <label className="main-overview--field">
              <span className="label--md">메모</span>
              <TextInput
                className="main-overview--control body--sm"
                type="text"
                placeholder="간단한 메모"
                value={inlineMemo}
                onChange={(event) => setInlineMemo(event.target.value)}
              />
            </label>
          </div>
          <div className="main-overview--actions row-group row-group--center row-group--gap-8">
            {inlineFormMode === "edit" ? (
              <Button
                variant="outline"
                size="md"
                className="main-overview--delete"
                onClick={handleInlineDelete}
                disabled={
                  isInlineSubmitting ||
                  isInlineDeleting ||
                  !selectedInlineExpense
                }
              >
                {isInlineDeleting ? "삭제 중..." : "삭제"}
              </Button>
            ) : null}
            <Button
              variant="primary"
              size="md"
              full
              className="main-overview--submit"
              onClick={handleInlineSubmit}
              disabled={
                isInlineSubmitting ||
                isInlineDeleting ||
                (inlineFormMode === "edit" && !selectedInlineExpense)
              }
            >
              {isInlineSubmitting
                ? "저장 중..."
                : inlineFormMode === "edit"
                  ? "수정 저장"
                  : "내역 추가"}
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
