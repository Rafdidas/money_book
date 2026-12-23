"use client";

import { Fragment } from "react";
import { Button } from "@/components/ui/Button";
import { getDetailBulkAmountLabels, type DetailBulkSelectionSummary } from "./detailBulkDelete";

type DetailBulkActionBarProps = {
  summary: DetailBulkSelectionSummary;
  isDeleting: boolean;
  onClear: () => void;
  onDelete: () => void;
};

export default function DetailBulkActionBar({
  summary,
  isDeleting,
  onClear,
  onDelete,
}: DetailBulkActionBarProps) {
  return (
    <div className="detail-bulk-actions" aria-live="polite">
      <strong className="detail-bulk-actions__summary">
        {summary.count}건 선택
        {getDetailBulkAmountLabels(summary).map((label) => (
          <Fragment key={label}>
            {" · "}
            <span className="detail-bulk-actions__amount">{label}</span>
          </Fragment>
        ))}
      </strong>
      <div className="detail-bulk-actions__buttons">
        <Button
          type="button"
          variant="subtle" size="sm"
          disabled={isDeleting}
          onClick={onClear}
        >
          선택 해제
        </Button>
        <Button
          type="button"
          variant="primary" size="sm"
          disabled={isDeleting}
          onClick={onDelete}
        >
          {isDeleting ? "삭제 중..." : "선택 삭제"}
        </Button>
      </div>
    </div>
  );
}
