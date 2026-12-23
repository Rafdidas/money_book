"use client";

import AppIcon from "@/components/common/AppIcon";
import Checkbox from "@/components/common/Checkbox";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DateField } from "@/components/ui/DateField";
import { Select, TextInput } from "@/components/ui/FormControl";
import { Tabs } from "@/components/ui/Tabs";
import { formatIntegerInput } from "@/utils/numberInput";
import type { FixedExpenseAccount, InlineFormMode } from "./types";
import type { useFixedExpenseForm } from "./useFixedExpenseForm";
import { formatDetailDate, formatWon } from "./utils";

type FixedExpenseCardProps = ReturnType<typeof useFixedExpenseForm> & {
  fixedExpenseAccounts: FixedExpenseAccount[];
  visibleFixedExpenseAccounts: FixedExpenseAccount[];
  selectedMonthStartKey: string;
  selectedMonthEndKey: string;
};

export default function FixedExpenseCard({
  fixedExpenseAccounts,
  visibleFixedExpenseAccounts,
  selectedMonthStartKey,
  selectedMonthEndKey,
  fixedExpenseFormMode,
  fixedExpenseEditingId,
  fixedExpenseAmount,
  fixedExpensePaymentDay,
  fixedExpenseEndDate,
  fixedExpenseHasNoEndDate,
  fixedExpenseStartsThisMonth,
  fixedExpenseName,
  isFixedExpenseSubmitting,
  isFixedExpenseDeleting,
  isFixedExpenseSkipping,
  openFixedExpensePauseMenuId,
  selectedFixedExpenseAccount,
  setFixedExpenseEditingId,
  setFixedExpenseAmount,
  setFixedExpensePaymentDay,
  setFixedExpenseEndDate,
  setFixedExpenseHasNoEndDate,
  setFixedExpenseName,
  setOpenFixedExpensePauseMenuId,
  isFixedExpensePausedForSelectedMonth,
  handleFixedExpenseModeChange,
  handleFixedExpenseStartMonthChange,
  handleFixedExpensePauseToggle,
  handleFixedExpenseSubmit,
  handleFixedExpenseDelete,
  handleFixedExpenseEnd,
}: FixedExpenseCardProps) {
  return (
    <Card as="div" className="main-overview--fix overview-card column-group column-group--top column-group--gap-8">
      <div className="column-group column-group--gap-16">
        <div className="main-overview--section-header row-group row-group--center row-group--between">
          <h4 className="main-overview--title title--sm">고정지출</h4>
          <Tabs<InlineFormMode>
            ariaLabel="고정지출 입력 모드"
            className="main-overview--tabs bodyBold--sm"
            items={fixedExpenseAccounts.length ? [
              { value: "create", label: "추가" },
              { value: "edit", label: "수정" },
            ] : [{ value: "create", label: "추가" }]}
            value={fixedExpenseFormMode}
            onValueChange={handleFixedExpenseModeChange}
          />
        </div>
        <div className="main-overview--form">
          {fixedExpenseFormMode === "edit" ? (
            <label className="main-overview--field">
              <span className="form-label label--md">수정할 고정지출</span>
              <Select
                className="main-overview--control body--sm"
                value={fixedExpenseEditingId}
                onChange={(event) =>
                  setFixedExpenseEditingId(event.target.value)
                }
                disabled={fixedExpenseAccounts.length === 0}
              >
                {fixedExpenseAccounts.length === 0 ? (
                  <option value="">등록된 고정지출 없음</option>
                ) : (
                  fixedExpenseAccounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} · 매월 {account.paymentDay}일 ·{" "}
                      {account.monthlyAmount.toLocaleString()}원
                    </option>
                  ))
                )}
              </Select>
            </label>
          ) : null}
          <div className="grid-col-2">
            <div className="main-overview--field  flex-fill">
              <div className="row-group row-group--center row-group--between">
                <label className="form-label label--md" htmlFor="fixed-expense-amount">
                  지출 금액
                </label>
                {fixedExpenseFormMode === "edit" ? (
                  <Checkbox
                    className="checkbox--compact caption--md"
                    checked={fixedExpenseStartsThisMonth}
                    onChange={handleFixedExpenseStartMonthChange}
                  >
                    이번 달 부터 변경
                  </Checkbox>
                ) : null}
              </div>
              <TextInput
                id="fixed-expense-amount"
                className="main-overview--control body--sm"
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={fixedExpenseAmount}
                onChange={(event) =>
                  setFixedExpenseAmount(formatIntegerInput(event.target.value))
                }
              />
            </div>
            <div className="main-overview--field  flex-fill">
              <div className="row-group row-group--center row-group--between">
                <label className="form-label label--md" htmlFor="fixed-expense-end-date">
                  종료일
                </label>
                <Checkbox
                  className="checkbox--compact caption--md"
                  checked={fixedExpenseHasNoEndDate}
                  onChange={setFixedExpenseHasNoEndDate}
                >
                  종료일 설정 안함
                </Checkbox>
              </div>
              <DateField
                id="fixed-expense-end-date"
                className="main-overview--control body--sm"
                value={fixedExpenseEndDate}
                onChange={setFixedExpenseEndDate}
                disabled={fixedExpenseHasNoEndDate}
              />
            </div>
          </div>
          <div className="grid-col-2">
            <label className="main-overview--field flex-fill">
              <span className="form-label label--md">지출일</span>
              <Select
                className="main-overview--control body--sm"
                value={fixedExpensePaymentDay}
                onChange={(event) =>
                  setFixedExpensePaymentDay(event.target.value)
                }
              >
                {Array.from({ length: 31 }, (_, index) => {
                  const day = index + 1;
                  return (
                    <option key={day} value={day}>
                      {day}
                    </option>
                  );
                })}
              </Select>
            </label>
            <label className="main-overview--field  flex-fill">
              <span className="form-label label--md">지출명</span>
              <TextInput
                className="main-overview--control body--sm"
                type="text"
                placeholder="지출명"
                value={fixedExpenseName}
                onChange={(event) => setFixedExpenseName(event.target.value)}
              />
            </label>
          </div>
          <div className="main-overview--actions row-group row-group--center row-group--gap-8">
            {fixedExpenseFormMode === "edit" ? (
              <Button
                variant="outline"
                size="md"
                className="main-overview--delete"
                onClick={handleFixedExpenseDelete}
                disabled={
                  isFixedExpenseSubmitting ||
                  isFixedExpenseDeleting ||
                  !selectedFixedExpenseAccount
                }
              >
                {isFixedExpenseDeleting ? "삭제 중..." : "삭제"}
              </Button>
            ) : null}
            <Button
              variant="primary"
              size="md"
              full
              className="main-overview--submit"
              onClick={handleFixedExpenseSubmit}
              disabled={
                isFixedExpenseSubmitting ||
                isFixedExpenseDeleting ||
                (fixedExpenseFormMode === "edit" &&
                  !selectedFixedExpenseAccount)
              }
            >
              {isFixedExpenseSubmitting
                ? "저장 중..."
                : fixedExpenseFormMode === "edit"
                  ? "수정 저장"
                  : "고정지출 추가"}
            </Button>
          </div>
        </div>

        <div className="table--wrap table--wrap__invest">
          <table className="table table--invest">
            <thead>
              <tr>
                <th>지출명</th>
                <th>지출일</th>
                <th>지출금액</th>
                <th>다음 지출</th>
                <th>종료일</th>
                <th>종료처리</th>
                <th>메뉴</th>
              </tr>
            </thead>
            <tbody>
              {visibleFixedExpenseAccounts.length ? (
                visibleFixedExpenseAccounts.map((account) => {
                  const isEnded =
                    !account.hasNoEndDate &&
                    account.endDate >= selectedMonthStartKey &&
                    account.endDate <= selectedMonthEndKey;
                  const isPaused = isFixedExpensePausedForSelectedMonth(account);

                  return (
                    <tr key={account.id}>
                      <td>{account.name}</td>
                      <td>매월 {account.paymentDay}일</td>
                      <td>{formatWon(account.monthlyAmount)}</td>
                      <td>{formatDetailDate(account.nextPaymentDate)}</td>
                      <td>
                        {account.hasNoEndDate
                          ? "기한 없음"
                          : formatDetailDate(account.endDate)}
                        {isPaused ? (
                          <Badge className="recurring-status">일시정지</Badge>
                        ) : null}
                      </td>
                      <td>
                        <Button
                          type="button"
                          variant="secondary" size="xs"
                          onClick={() => handleFixedExpenseEnd(account)}
                          disabled={isFixedExpenseDeleting || isEnded}
                        >
                          {isEnded ? "종료됨" : "종료"}
                        </Button>
                      </td>
                      <td className="recurring-actions-cell">
                        <span className="recurring-actions">
                          <Button
                            type="button"
                            aria-label="고정지출 메뉴 열기"
                            aria-controls={`fixed-expense-actions-${account.id}`}
                            aria-expanded={
                              openFixedExpensePauseMenuId === account.id
                                ? "true"
                                : "false"
                            }
                            aria-haspopup="menu"
                            variant="subtle" size="sm" iconOnly className="side-menu--more"
                            onClick={() =>
                              setOpenFixedExpensePauseMenuId((current) =>
                                current === account.id ? "" : account.id,
                              )
                            }
                            disabled={isFixedExpenseSkipping}
                          >
                            <AppIcon name="more_vert" />
                          </Button>
                          {openFixedExpensePauseMenuId === account.id ? (
                            <div
                              className="side-menu--dropdown column-group"
                              id={`fixed-expense-actions-${account.id}`}
                              role="menu"
                            >
                              <ul>
                                <li>
                                  <button
                                    type="button"
                                    className="side-menu--dropdown-item"
                                    role="menuitem"
                                    onClick={() =>
                                      handleFixedExpensePauseToggle(account)
                                    }
                                    disabled={isFixedExpenseSkipping}
                                  >
                                    {isFixedExpenseSkipping
                                      ? "처리 중..."
                                      : isPaused
                                        ? "이번 달 일시정지 취소"
                                        : "이번 달 일시정지"}
                                  </button>
                                </li>
                              </ul>
                            </div>
                          ) : null}
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7}>등록된 고정지출이 없습니다.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}
