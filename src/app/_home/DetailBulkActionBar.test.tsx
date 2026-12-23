import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DetailBulkActionBar from "./DetailBulkActionBar";

describe("DetailBulkActionBar", () => {
  it("shows the selected count and grouped amounts and calls both actions", () => {
    const onClear = vi.fn();
    const onDelete = vi.fn();

    render(
      <DetailBulkActionBar
        summary={{ count: 3, income: 50000, expense: 4000, savings: 0 }}
        isDeleting={false}
        onClear={onClear}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByRole("strong").textContent).toBe(
      "3건 선택 · 수입 50,000원 · 지출 4,000원",
    );
    fireEvent.click(screen.getByRole("button", { name: "선택 해제" }));
    fireEvent.click(screen.getByRole("button", { name: "선택 삭제" }));
    expect(onClear).toHaveBeenCalledOnce();
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it("shows only the count when every amount is zero", () => {
    render(
      <DetailBulkActionBar
        summary={{ count: 1, income: 0, expense: 0, savings: 0 }}
        isDeleting={false}
        onClear={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByRole("strong").textContent).toBe("1건 선택");
  });

  it("disables actions while deletion is in progress", () => {
    render(
      <DetailBulkActionBar
        summary={{ count: 2, income: 0, expense: 30000, savings: 0 }}
        isDeleting
        onClear={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "선택 해제" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "삭제 중..." })).toBeDisabled();
  });
});
