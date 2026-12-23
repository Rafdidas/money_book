"use client";

import type { Dispatch, SetStateAction } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextInput } from "@/components/ui/FormControl";
import type { LimitAccountType } from "@/types/stock";
import { formatWon } from "@/utils/money";
import { formatIntegerInput, parseFormattedNumber } from "@/utils/numberInput";
import type { getAccountLimitSummaries } from "./calculations";
import { ACCOUNT_BADGE_TONES, formatKoreanWon, investmentAccountLabel } from "./format";

type InvestLimitSectionProps = {
  limitYear: number;
  accountLimitSummaries: ReturnType<typeof getAccountLimitSummaries>;
  accountLimitInputs: Record<LimitAccountType, string>;
  setAccountLimitInputs: Dispatch<SetStateAction<Record<LimitAccountType, string>>>;
  handleAccountLimitSave: (accountType: LimitAccountType) => Promise<void>;
};

export default function InvestLimitSection({
  limitYear,
  accountLimitSummaries,
  accountLimitInputs,
  setAccountLimitInputs,
  handleAccountLimitSave,
}: InvestLimitSectionProps) {
  return (
    <section className="invest-limits column-group column-group--gap-8">
      <div className="invest-limits--heading row-group row-group--center row-group--between">
        <div>
          <h3 className="title--sm">절세계좌 한도</h3>
          <p className="caption--lg color-gray">
            {limitYear}년 입력 한도 기준이며 실제 세제 혜택 한도와 다를 수 있습니다.
          </p>
        </div>
      </div>
      <div className="invest-limits--grid">
        {accountLimitSummaries.map((limit) => (
          <Card as="article" key={limit.accountType} className="invest-limit-card">
            <div className="row-group row-group--center row-group--between">
              <h4 className="title--sm">
                {investmentAccountLabel[limit.accountType]}
              </h4>
              <Badge tone={ACCOUNT_BADGE_TONES[limit.accountType]}>
                {limitYear}년
              </Badge>
            </div>
            <div className="invest-limit-card--numbers">
              <div>
                <span className="caption--md color-gray">현재 투자원금</span>
                <strong className="title--md">
                  {formatWon(limit.investedAmount)}
                </strong>
              </div>
              <div className="tr">
                <span className="caption--md color-gray">남은 한도</span>
                <strong
                  className={`label--lg ${limit.remainingAmount < 0 ? "color-red" : ""}`}
                >
                  {limit.yearlyLimit ? formatWon(limit.remainingAmount) : "-"}
                </strong>
              </div>
            </div>
            <div
              className="invest-limit-card--progress"
              role="progressbar"
              aria-label={`${investmentAccountLabel[limit.accountType]} 사용률`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Number(
                Math.min(Math.max(limit.usageRate, 0), 100).toFixed(1),
              )}
            >
              <div
                className="invest-limit-card--progress-fill"
                style={{ width: `${Math.min(Math.max(limit.usageRate, 0), 100)}%` }}
              />
            </div>
            <p className="caption--md color-gray tr">
              {limit.yearlyLimit
                ? `사용률 ${limit.usageRate.toFixed(1)}%`
                : "한도를 입력해주세요."}
            </p>
            <div className="invest-limit-card--input row-group row-group--center row-group--gap-8">
              <label className="main-overview--field">
                <div className="row-group row-group--center row-group--gap-4">
                  <span className="caption--md color-gray">연간 한도</span>
                  <span className="caption--md">
                    {accountLimitInputs[limit.accountType]
                      ? `(${formatKoreanWon(parseFormattedNumber(accountLimitInputs[limit.accountType]))})`
                      : ""}
                  </span>
                </div>

                <TextInput
                  className="main-overview--control body--sm"
                  type="text"
                  inputMode="numeric"
                  placeholder="한도 입력"
                  value={accountLimitInputs[limit.accountType]}
                  onChange={(event) =>
                    setAccountLimitInputs((prev) => ({
                      ...prev,
                      [limit.accountType]: formatIntegerInput(event.target.value),
                    }))
                  }
                />
              </label>
              <Button
                type="button"
                variant="outline" size="md"
                onClick={() => handleAccountLimitSave(limit.accountType)}
              >
                저장
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
