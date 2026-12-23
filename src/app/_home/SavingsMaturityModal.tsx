"use client";

import Modal from "@/components/common/Modal";
import { Button } from "@/components/ui/Button";
import type { SavingsAccount } from "./types";
import type { useSavingsForm } from "./useSavingsForm";

type SavingsMaturityModalProps = Pick<
  ReturnType<typeof useSavingsForm>,
  "isSavingsDeleting" | "setMaturingSavingsAccount" | "handleSavingsMaturity"
> & {
  maturingSavingsAccount: SavingsAccount;
  currentMonth: number;
};

export default function SavingsMaturityModal({
  maturingSavingsAccount,
  currentMonth,
  isSavingsDeleting,
  setMaturingSavingsAccount,
  handleSavingsMaturity,
}: SavingsMaturityModalProps) {
  return (
    <Modal
      onClose={() => setMaturingSavingsAccount(null)}
      ariaLabelledBy="savings-maturity-title"
    >
      <div className="card column-group column-group--gap-16">
        <div className="column-group column-group--gap-8">
          <h2 id="savings-maturity-title" className="title--sm">
            적금 만기 처리
          </h2>
          <p className="body--md">
            {maturingSavingsAccount.name}의 {currentMonth + 1}월 납입을 저축 금액에 포함할까요?
          </p>
          <p className="body--sm">
            납입 안 함을 선택하면 이번 달과 이후의 예정 납입이 취소됩니다.
          </p>
        </div>
        <div className="row-group row-group--gap-8 row-group--end">
          <Button
            type="button"
            variant="outline" size="sm"
            onClick={() => setMaturingSavingsAccount(null)}
            disabled={isSavingsDeleting}
          >
            취소
          </Button>
          <Button
            type="button"
            variant="secondary" size="sm"
            onClick={() => {
              const account = maturingSavingsAccount;
              setMaturingSavingsAccount(null);
              void handleSavingsMaturity(account, false);
            }}
            disabled={isSavingsDeleting}
          >
            납입 안 함
          </Button>
          <Button
            type="button"
            variant="primary" size="sm"
            onClick={() => {
              const account = maturingSavingsAccount;
              setMaturingSavingsAccount(null);
              void handleSavingsMaturity(account, true);
            }}
            disabled={isSavingsDeleting}
          >
            납입함
          </Button>
        </div>
      </div>
    </Modal>
  );
}
