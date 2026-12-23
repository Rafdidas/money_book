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
import type { InlineFormMode, SavingsAccount } from "./types";
import type { useSavingsForm } from "./useSavingsForm";
import { formatCompactWon, formatDetailDate, isSavingsMaturityEditable } from "./utils";

type SavingsCardProps = ReturnType<typeof useSavingsForm> & {
  savingsAccounts: SavingsAccount[];
  visibleSavingsAccounts: SavingsAccount[];
  selectedMonthStartKey: string;
  selectedMonthEndKey: string;
};

export default function SavingsCard({
  savingsAccounts,
  visibleSavingsAccounts,
  selectedMonthStartKey,
  selectedMonthEndKey,
  savingsFormMode,
  savingsEditingId,
  savingsPaymentAmount,
  savingsPaymentDay,
  savingsMaturityDate,
  savingsHasNoMaturity,
  savingsStartsThisMonth,
  savingsCurrentAmount,
  savingsName,
  isSavingsSubmitting,
  isSavingsDeleting,
  isSavingsSkipping,
  openSavingsPauseMenuId,
  selectedSavingsAccount,
  setSavingsEditingId,
  setSavingsPaymentAmount,
  setSavingsPaymentDay,
  setSavingsMaturityDate,
  setSavingsHasNoMaturity,
  setSavingsCurrentAmount,
  setSavingsName,
  setOpenSavingsPauseMenuId,
  setMaturingSavingsAccount,
  isSavingsPausedForSelectedMonth,
  handleSavingsModeChange,
  handleSavingsStartMonthChange,
  handleSavingsPauseToggle,
  handleSavingsSubmit,
  handleSavingsDelete,
}: SavingsCardProps) {
  return (
    <Card as="div" className="main-overview--savings overview-card column-group column-group--gap-8">
      <div className="column-group column-group--gap-16">
        <div className="main-overview--section-header row-group row-group--center row-group--between">
          <h4 className="main-overview--title title--sm">적금 추가/수정</h4>
          <Tabs<InlineFormMode>
            ariaLabel="내역 입력 모드"
            className="main-overview--tabs bodyBold--sm"
            items={savingsAccounts.length ? [
              { value: "create", label: "추가" },
              { value: "edit", label: "수정" },
            ] : [{ value: "create", label: "추가" }]}
            value={savingsFormMode}
            onValueChange={handleSavingsModeChange}
          />
        </div>
        <div className="main-overview--form">
          {savingsFormMode === "edit" ? (
            <label className="main-overview--field">
              <span className="form-label label--md">수정할 적금</span>
              <Select
                className="main-overview--control body--sm"
                value={savingsEditingId}
                onChange={(event) => setSavingsEditingId(event.target.value)}
                disabled={savingsAccounts.length === 0}
              >
                {savingsAccounts.length === 0 ? (
                  <option value="">등록된 적금 없음</option>
                ) : (
                  savingsAccounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} · 매월 {account.paymentDay}일 ·{" "}
                      {account.monthlyPayment.toLocaleString()}원
                    </option>
                  ))
                )}
              </Select>
            </label>
          ) : null}
          <div className="grid-col-3">
            <div className="main-overview--field flex-fill">
              <div className="row-group row-group--center row-group--between">
                <label className="form-label label--md" htmlFor="savings-payment-amount">
                  납입 금액
                </label>
                {savingsFormMode === "edit" ? (
                  <Checkbox
                    className="checkbox--compact caption--md"
                    checked={savingsStartsThisMonth}
                    onChange={handleSavingsStartMonthChange}
                  >
                    이번 달 부터 변경
                  </Checkbox>
                ) : null}
              </div>
              <TextInput
                id="savings-payment-amount"
                className="main-overview--control body--sm"
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={savingsPaymentAmount}
                onChange={(event) =>
                  setSavingsPaymentAmount(formatIntegerInput(event.target.value))
                }
              />
            </div>
            <label className="main-overview--field flex-fill">
              <span className="form-label label--md">납입일</span>
              <Select
                className="main-overview--control body--sm"
                value={savingsPaymentDay}
                onChange={(event) => setSavingsPaymentDay(event.target.value)}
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
            <div className="main-overview--field  flex-fill">
              <div className="row-group row-group--center row-group--between">
                <label className="form-label label--md" htmlFor="savings-maturity-date">
                  만기일
                </label>
                <Checkbox
                  className="checkbox--compact caption--md"
                  checked={savingsHasNoMaturity}
                  onChange={setSavingsHasNoMaturity}
                >
                  만기일 없음
                </Checkbox>
              </div>
              <DateField
                id="savings-maturity-date"
                className="main-overview--control body--sm"
                value={savingsMaturityDate}
                onChange={setSavingsMaturityDate}
                disabled={savingsHasNoMaturity}
              />
            </div>
          </div>
          <div className="row-group row-group--center row-group--gap-8">
            <label className="main-overview--field  flex-fill">
              <span className="form-label label--md">현재 금액</span>
              <TextInput
                className="main-overview--control body--sm"
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={savingsCurrentAmount}
                onChange={(event) =>
                  setSavingsCurrentAmount(formatIntegerInput(event.target.value))
                }
              />
            </label>
            <label className="main-overview--field  flex-fill">
              <span className="form-label label--md">적금 이름</span>
              <TextInput
                className="main-overview--control body--sm"
                type="text"
                placeholder="카테고리로 사용 될 이름"
                value={savingsName}
                onChange={(event) => setSavingsName(event.target.value)}
              />
            </label>
          </div>
          <div className="main-overview--actions row-group row-group--center row-group--gap-8">
            {savingsFormMode === "edit" ? (
              <Button
                variant="outline"
                size="md"
                className="main-overview--delete"
                onClick={handleSavingsDelete}
                disabled={
                  isSavingsSubmitting ||
                  isSavingsDeleting ||
                  !selectedSavingsAccount
                }
              >
                {isSavingsDeleting ? "삭제 중..." : "삭제"}
              </Button>
            ) : null}
            <Button
              variant="primary"
              size="md"
              full
              className="main-overview--submit"
              onClick={handleSavingsSubmit}
              disabled={
                isSavingsSubmitting ||
                isSavingsDeleting ||
                (savingsFormMode === "edit" && !selectedSavingsAccount)
              }
            >
              {isSavingsSubmitting
                ? "저장 중..."
                : savingsFormMode === "edit"
                  ? "수정 저장"
                  : "적금 추가"}
            </Button>
          </div>
          <div className="savings--list table--wrap table--wrap__invest">
            <table className="table table--invest savings--table">
              <thead>
                <tr>
                  <th>분류</th>
                  <th>이름</th>
                  <th>납입액</th>
                  <th>누적 납입액</th>
                  <th>납입일</th>
                  <th>만기일</th>
                  <th>만기처리</th>
                  <th>메뉴</th>
                </tr>
              </thead>
              <tbody>
                {visibleSavingsAccounts.length ? (
                  visibleSavingsAccounts.map((account) => {
                    const isMaturityEditable = isSavingsMaturityEditable(
                      account,
                      selectedMonthStartKey,
                      selectedMonthEndKey,
                    );
                    const isPaused = isSavingsPausedForSelectedMonth(account);

                    return (
                      <tr key={account.id}>
                        <td>
                          <Badge tone="info">적금</Badge>
                        </td>
                        <td>{account.name}</td>
                        <td>{formatCompactWon(account.monthlyPayment)}</td>
                        <td>
                          {account.currentAmount === null
                            ? "확인 불가"
                            : formatCompactWon(account.currentAmount)}
                        </td>
                        <td>매월 {account.paymentDay}일</td>
                        <td>
                          {account.hasNoMaturity
                            ? "만기일 없음"
                            : formatDetailDate(account.maturityDate)}
                        </td>
                        <td>
                          <div className="row-group row-group--center row-group--gap-4">
                            <Button
                              type="button"
                              variant="secondary" size="xs"
                              onClick={() => setMaturingSavingsAccount(account)}
                              disabled={isSavingsDeleting}
                            >
                              {isMaturityEditable
                                ? "만기 월 납입 수정"
                                : "만기 처리"}
                            </Button>
                            {isPaused ? (
                              <Badge className="recurring-status">일시정지</Badge>
                            ) : null}
                          </div>
                        </td>
                        <td className="recurring-actions-cell">
                          <span className="recurring-actions">
                            <Button
                              type="button"
                              aria-label="적금 메뉴 열기"
                              aria-controls={`savings-actions-${account.id}`}
                              aria-expanded={
                                openSavingsPauseMenuId === account.id
                                  ? "true"
                                  : "false"
                              }
                              aria-haspopup="menu"
                              variant="subtle" size="sm" iconOnly className="side-menu--more"
                              onClick={() =>
                                setOpenSavingsPauseMenuId((current) =>
                                  current === account.id ? "" : account.id,
                                )
                              }
                              disabled={isSavingsSkipping}
                            >
                              <AppIcon name="more_vert" />
                            </Button>
                            {openSavingsPauseMenuId === account.id ? (
                              <div
                                className="side-menu--dropdown column-group"
                                id={`savings-actions-${account.id}`}
                                role="menu"
                              >
                                <ul>
                                  <li>
                                    <button
                                      type="button"
                                      className="side-menu--dropdown-item"
                                      role="menuitem"
                                      onClick={() =>
                                        handleSavingsPauseToggle(account)
                                      }
                                      disabled={isSavingsSkipping}
                                    >
                                      {isSavingsSkipping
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
                    <td colSpan={8}>등록된 적금이 없습니다.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Card>
  );
}
