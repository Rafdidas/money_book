import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_EXPENSES_STORAGE_KEY } from "@/lib/demo";
import HomeClient from "./HomeClient";
import { encodeSavingsMemo } from "./utils";

// 달력 카드, 카테고리 지출 비율 카드, 상세 내역의 화면 동작을 고정하는 테스트.
const mocks = vi.hoisted(() => {
  const calls: unknown[][] = [];
  const results = new Map<string, () => unknown>();
  const api = (name: string) => async (...args: unknown[]) => {
    calls.push([name, ...args]);
    return results.get(name)?.() ?? [];
  };

  return {
    calls,
    results,
    api,
    alert: vi.fn(),
    confirm: vi.fn(),
    toast: vi.fn(),
    appData: {
      displayName: "테스트",
      displayEmail: "test@example.com",
      isDemoMode: false,
      isAuthResolved: true,
    },
    categoryState: { categories: [], recordUsedCategory: async () => undefined },
  };
});

vi.mock("@/app/providers", () => ({ useAppData: () => mocks.appData }));
vi.mock("@/components/app-alert/AppAlertProvider", () => {
  const value = { alert: mocks.alert, confirm: mocks.confirm };
  return { useAppAlert: () => value };
});
vi.mock("@/components/ui/ToastProvider", () => {
  const value = { toast: mocks.toast };
  return { useToast: () => value };
});
vi.mock("@/lib/hooks/useCustomCategories", () => ({
  useCustomCategories: () => mocks.categoryState,
}));
vi.mock("@/components/common/SideMenu", () => ({ default: () => null }));
vi.mock("@/components/loading/Loading", () => ({ default: () => <p>불러오는 중</p> }));
vi.mock("./charts/CategoryPieChart", () => ({ default: () => null }));
vi.mock("@/lib/chart", () => ({}));

vi.mock("@/lib/api/expense", () => ({
  createExpense: mocks.api("createExpense"),
  createExpenses: mocks.api("createExpenses"),
  deleteExpense: mocks.api("deleteExpense"),
  deleteExpenses: mocks.api("deleteExpenses"),
  getExpensesByRange: mocks.api("getExpensesByRange"),
  updateExpense: mocks.api("updateExpense"),
}));
vi.mock("@/lib/api/savings", () => ({
  cancelFutureSavingsPayments: mocks.api("cancelFutureSavingsPayments"),
  createSavingsAccount: mocks.api("createSavingsAccount"),
  createSavingsPayments: mocks.api("createSavingsPayments"),
  deleteSavingsAccount: mocks.api("deleteSavingsAccount"),
  getSavingsAccounts: mocks.api("getSavingsAccounts"),
  getSavingsPaidPayments: mocks.api("getSavingsPaidPayments"),
  getSavingsPaymentsByRange: mocks.api("getSavingsPaymentsByRange"),
  updateSavingsAccount: mocks.api("updateSavingsAccount"),
  updateSavingsPayments: mocks.api("updateSavingsPayments"),
}));
vi.mock("@/lib/api/fixedExpense", () => ({
  cancelFutureFixedExpensePayments: mocks.api("cancelFutureFixedExpensePayments"),
  createFixedExpensePayments: mocks.api("createFixedExpensePayments"),
  createFixedExpenseRule: mocks.api("createFixedExpenseRule"),
  deleteFixedExpenseRule: mocks.api("deleteFixedExpenseRule"),
  getFixedExpensePaymentsByRange: mocks.api("getFixedExpensePaymentsByRange"),
  getFixedExpenseRules: mocks.api("getFixedExpenseRules"),
  updateFixedExpensePayments: mocks.api("updateFixedExpensePayments"),
  updateFixedExpenseRule: mocks.api("updateFixedExpenseRule"),
}));

const entry = (
  id: string,
  date: string,
  category: string,
  amount: number,
  memo: string,
  entryType: "expense" | "income" | "savings" | "investment" = "expense",
) => ({
  id,
  user_id: "user-1",
  amount,
  type: entryType === "income" ? "income" : "expense",
  entry_type: entryType,
  category,
  memo,
  date,
  created_at: `${date}T00:00:00.000Z`,
});

const recurringMemo = encodeSavingsMemo({
  id: "savings-legacy",
  name: "옛 적금",
  paymentDay: 20,
  maturityDate: "2026-04-20",
  initialAmount: 0,
  hasNoMaturity: false,
});

const food = entry("food", "2026-03-10", "식비", 3000, "점심");
const bus = entry("bus", "2026-03-05", "교통", 1000, "버스");
const pay = entry("pay", "2026-03-01", "월급", 50000, "급여", "income");
const recurring = entry("recurring", "2026-03-20", "📩저축", 2000, recurringMemo, "savings");
const aprilBig = entry("april-big", "2026-04-20", "식비", 9000, "큰 지출");
const aprilSmall = entry("april-small", "2026-04-02", "교통", 100, "작은 지출");
const aprilNew = entry("april-new", "2026-04-25", "문화", 500, "영화");
const allEntries = [food, bus, pay, recurring, aprilBig, aprilSmall, aprilNew];

const waitForLoaded = () =>
  waitFor(() => expect(screen.queryByText("불러오는 중")).not.toBeInTheDocument());

const setup = async (expenses: unknown[] = allEntries) => {
  mocks.results.set("getExpensesByRange", () => expenses);
  const { container } = render(<HomeClient />);
  await waitForLoaded();
  mocks.calls.length = 0;

  const get = (selector: string) => container.querySelector<HTMLElement>(selector)!;
  const scope = (selector: string) => within(get(selector));
  return {
    container,
    get,
    calendar: () => scope(".main-overview--calendar-card"),
    rate: () => scope(".main-overview--category-rate-card"),
    form: () => scope(".main-overview--form-card"),
    detail: () => scope(".main-detail"),
    rows: () => [...container.querySelectorAll<HTMLElement>(".main-detail tbody tr")],
    categories: () =>
      [...container.querySelectorAll(".main-detail tbody tr td:nth-child(2)")].map(
        (cell) => cell.textContent,
      ),
    day: (date: number) =>
      [...container.querySelectorAll<HTMLElement>(".main-overview--day:not(.is-muted)")].find(
        (tile) => tile.querySelector(".day-unit")?.textContent === String(date),
      )!,
    inputDate: () => get(".main-overview--form-card input[type=date]") as HTMLInputElement,
  };
};

type View = Awaited<ReturnType<typeof setup>>;

const click = (element: Element) => fireEvent.click(element);
const moveMonth = async (view: View, name: "이전 달" | "다음 달") => {
  click(view.calendar().getByRole("button", { name }));
  await waitForLoaded();
};
const sortBy = (view: View, label: string) =>
  click(view.detail().getByRole("button", { name: `${label} 정렬` }));
const pickCategory = (view: View, category: string) => {
  fireEvent.focus(view.detail().getByRole("combobox", { name: "상세내용 분류 필터" }));
  click(view.detail().getByRole("option", { name: category }));
};
const allBox = (view: View) =>
  view.detail().getByRole("checkbox", { name: "삭제 가능한 내역 전체 선택" }) as HTMLInputElement;
const rowBox = (view: View, name: RegExp) =>
  view.detail().getByRole("checkbox", { name }) as HTMLInputElement;
const bulkBar = (view: View) => view.container.querySelector(".detail-bulk-actions");
const bulkDelete = (view: View) =>
  click(view.detail().getByRole("button", { name: "선택 삭제" }));

const defaultOrder = ["📩저축", "식비", "교통", "월급"];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-10T09:00:00"));
  mocks.calls.length = 0;
  mocks.results.clear();
  mocks.confirm.mockResolvedValue(true);
  mocks.appData.isDemoMode = false;
  window.localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("HomeClient 달력 카드", () => {
  const items = () => [...document.querySelectorAll(".calendar-content--item")];

  it("오늘과 선택일, 내역 있는 날을 표시한다", async () => {
    const view = await setup();

    expect(view.day(10)).toHaveClass("is-today", "is-selected");
    expect(view.day(5)).not.toHaveClass("is-selected");
    for (const date of [1, 5, 10, 20]) {
      expect(view.day(date).querySelector(".main-overview--day-dot")).toBeInTheDocument();
    }
    expect(view.day(11).querySelector(".main-overview--day-dot")).not.toBeInTheDocument();
  });

  it("날짜를 고르면 선택일 목록과 입력 날짜가 바뀐다", async () => {
    const view = await setup();

    expect(view.calendar().getByRole("heading")).toHaveTextContent("2026.03.10 현황");
    expect(view.calendar().getByText("1건")).toBeInTheDocument();
    expect(items()).toHaveLength(1);
    expect(items()[0]).toHaveTextContent("점심");

    click(view.day(5));

    expect(view.calendar().getByRole("heading")).toHaveTextContent("2026.03.05 현황");
    expect(items()).toHaveLength(1);
    expect(items()[0]).toHaveTextContent("버스");
    expect(view.inputDate()).toHaveValue("2026-03-05");
    expect(view.day(5)).toHaveClass("is-selected");
    expect(view.day(10)).toHaveClass("is-today");
    expect(view.day(10)).not.toHaveClass("is-selected");

    click(view.day(6));

    expect(view.calendar().getByText("0건")).toBeInTheDocument();
    expect(items()).toHaveLength(0);
  });

  it("이전 달과 다음 달은 1일로 이동한다", async () => {
    const view = await setup();

    await moveMonth(view, "다음 달");
    expect(view.calendar().getByRole("heading")).toHaveTextContent("2026.04.01 현황");
    expect(view.calendar().getByText("2026.04")).toBeInTheDocument();
    expect(view.inputDate()).toHaveValue("2026-04-01");

    await moveMonth(view, "이전 달");
    await moveMonth(view, "이전 달");
    expect(view.calendar().getByRole("heading")).toHaveTextContent("2026.02.01 현황");
    expect(view.day(1)).toHaveClass("is-selected");
  });
});

describe("HomeClient 카테고리 지출 비율", () => {
  it("이번 달 지출의 비율을 큰 순서로 보여준다", async () => {
    const view = await setup();

    expect(
      view.rate().getAllByRole("progressbar").map((bar) => bar.getAttribute("aria-label")),
    ).toEqual(["식비 75.0%", "교통 25.0%"]);
    expect(view.rate().queryByText("이번 달 지출 내역이 없습니다.")).not.toBeInTheDocument();
  });

  it("지출이 없으면 빈 문구를 보여준다", async () => {
    const view = await setup([pay]);

    expect(view.rate().getByText("이번 달 지출 내역이 없습니다.")).toBeInTheDocument();
    expect(view.rate().queryByRole("progressbar")).not.toBeInTheDocument();
  });
});

describe("HomeClient 상세 내역 정렬과 필터", () => {
  it("같은 열을 누르면 오름차순, 내림차순, 해제 순으로 바뀐다", async () => {
    const view = await setup();
    expect(view.categories()).toEqual(defaultOrder);

    sortBy(view, "금액");
    expect(view.categories()).toEqual(["교통", "📩저축", "식비", "월급"]);
    sortBy(view, "금액");
    expect(view.categories()).toEqual(["월급", "식비", "📩저축", "교통"]);
    sortBy(view, "금액");
    expect(view.categories()).toEqual(defaultOrder);
  });

  it("다른 열을 누르면 그 열의 오름차순부터 시작한다", async () => {
    const view = await setup();
    sortBy(view, "금액");
    sortBy(view, "금액");
    sortBy(view, "날짜");

    expect(view.categories()).toEqual(["월급", "교통", "식비", "📩저축"]);
  });

  it("분류를 고르면 걸러 보여주고 선택을 해제한다", async () => {
    const view = await setup();
    click(allBox(view));
    expect(bulkBar(view)).toBeInTheDocument();

    pickCategory(view, "식비");

    expect(view.categories()).toEqual(["식비"]);
    expect(view.get(".detail-filter__summary")).toHaveTextContent("총 1건");
    expect(bulkBar(view)).not.toBeInTheDocument();
    expect(allBox(view).checked).toBe(false);

    click(view.detail().getByRole("button", { name: "식비 선택 해제" }));
    await waitFor(() => expect(view.categories()).toEqual(defaultOrder));
  });

  it("달을 바꾸면 필터가 적용되지 않고, 돌아오면 다시 적용된다", async () => {
    const view = await setup();
    pickCategory(view, "식비");

    await moveMonth(view, "다음 달");
    expect(view.categories()).toEqual(["문화", "식비", "교통"]);
    expect(view.detail().queryByRole("button", { name: "식비 선택 해제" })).toBeNull();

    await moveMonth(view, "이전 달");
    expect(view.categories()).toEqual(["식비"]);
  });

  it("조회 실패 뒤 다시 시도가 성공해도 정렬이 유지된다", async () => {
    const view = await setup();
    sortBy(view, "금액");

    mocks.results.set("getExpensesByRange", () => {
      throw new Error("fail");
    });
    await moveMonth(view, "다음 달");
    expect(view.container.querySelector(".main-detail")).not.toBeInTheDocument();

    mocks.results.set("getExpensesByRange", () => allEntries);
    click(screen.getByRole("button", { name: "다시 시도" }));
    await waitForLoaded();

    expect(view.categories()).toEqual(["교통", "문화", "식비"]);
  });
});

describe("HomeClient 상세 내역 선택", () => {
  it("개별 선택은 전체 선택 상자를 일부 선택으로, 전부 고르면 전체 선택으로 만든다", async () => {
    const view = await setup();

    click(rowBox(view, /^식비 .* 내역 선택$/));
    expect(allBox(view).indeterminate).toBe(true);
    expect(allBox(view).checked).toBe(false);
    expect(bulkBar(view)).toHaveTextContent("1건 선택 · 지출 3,000원");

    click(rowBox(view, /^교통 /));
    click(rowBox(view, /^월급 /));
    expect(allBox(view).indeterminate).toBe(false);
    expect(allBox(view).checked).toBe(true);
    expect(bulkBar(view)).toHaveTextContent("3건 선택 · 수입 50,000원 · 지출 4,000원");

    click(rowBox(view, /^월급 /));
    expect(allBox(view).indeterminate).toBe(true);
    expect(bulkBar(view)).toHaveTextContent("2건 선택");
  });

  it("전체 선택과 선택 해제", async () => {
    const view = await setup();

    click(allBox(view));
    expect(bulkBar(view)).toHaveTextContent("3건 선택");
    click(allBox(view));
    expect(bulkBar(view)).not.toBeInTheDocument();

    click(allBox(view));
    click(view.detail().getByRole("button", { name: "선택 해제" }));
    expect(bulkBar(view)).not.toBeInTheDocument();
  });

  it("정기 항목은 고를 수 없다", async () => {
    const view = await setup();
    const box = rowBox(view, /정기 항목은 해당 관리 메뉴에서 변경해주세요/);

    expect(box).toBeDisabled();
    click(allBox(view));
    expect(box.checked).toBe(false);
  });

  it("목록에서 사라진 선택은 그 내역이 다시 보여도 되살아나지 않는다", async () => {
    const view = await setup();
    click(rowBox(view, /^식비 /));

    await moveMonth(view, "다음 달");
    expect(bulkBar(view)).not.toBeInTheDocument();
    await moveMonth(view, "이전 달");

    expect(rowBox(view, /^식비 /).checked).toBe(false);
    expect(bulkBar(view)).not.toBeInTheDocument();
  });

  it("고를 수 있는 내역이 없으면 전체 선택 상자가 비활성화된다", async () => {
    const view = await setup([recurring]);

    expect(allBox(view)).toBeDisabled();
  });
});

describe("HomeClient 선택 삭제", () => {
  it("확인 뒤 화면 순서대로 삭제를 요청하고 목록과 선택을 비운다", async () => {
    let resolve: () => void = () => undefined;
    mocks.results.set("deleteExpenses", () => new Promise<void>((done) => (resolve = done)));
    const view = await setup();
    sortBy(view, "금액");
    click(allBox(view));
    bulkDelete(view);

    await waitFor(() => expect(mocks.calls).toEqual([["deleteExpenses", ["bus", "food", "pay"]]]));
    expect(mocks.confirm).toHaveBeenCalledWith("선택한 내역 3건을 삭제할까요?", {
      description: "수입 50,000원 · 지출 4,000원의 내역이 삭제됩니다. 이 작업은 되돌릴 수 없습니다.",
      confirmText: "삭제",
      cancelText: "취소",
    });
    expect(view.detail().getByRole("button", { name: "삭제 중..." })).toBeDisabled();
    expect(allBox(view)).toBeDisabled();
    expect(rowBox(view, /^식비 /)).toBeDisabled();
    expect(view.rows()).toHaveLength(4);

    await act(async () => resolve());

    expect(view.categories()).toEqual(["📩저축"]);
    expect(bulkBar(view)).not.toBeInTheDocument();
    expect(mocks.alert).not.toHaveBeenCalled();
  });

  it("금액이 모두 0원이면 확인창에 금액을 적지 않는다", async () => {
    mocks.confirm.mockResolvedValueOnce(false);
    const view = await setup([entry("free", "2026-03-10", "식비", 0, "무료")]);
    click(allBox(view));
    bulkDelete(view);

    await waitFor(() =>
      expect(mocks.confirm).toHaveBeenCalledWith("선택한 내역 1건을 삭제할까요?", {
        description: "선택한 내역이 삭제됩니다. 이 작업은 되돌릴 수 없습니다.",
        confirmText: "삭제",
        cancelText: "취소",
      }),
    );
  });

  it("확인을 취소하면 아무것도 바꾸지 않는다", async () => {
    mocks.confirm.mockResolvedValue(false);
    const view = await setup();
    click(allBox(view));
    bulkDelete(view);

    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    await act(async () => undefined);
    expect(mocks.calls).toEqual([]);
    expect(view.rows()).toHaveLength(4);
    expect(bulkBar(view)).toHaveTextContent("3건 선택");
  });

  it.each([
    ["Error", new Error("삭제 실패 원인"), "삭제 실패 원인"],
    ["Error가 아닌 값", "문자열", "선택한 내역을 삭제하지 못했습니다."],
  ])("%s로 실패하면 알리고 목록과 선택을 남긴다", async (_label, thrown, message) => {
    mocks.results.set("deleteExpenses", () => {
      throw thrown;
    });
    const view = await setup();
    click(allBox(view));
    bulkDelete(view);

    await waitFor(() => expect(mocks.alert).toHaveBeenCalledWith(message));
    expect(view.rows()).toHaveLength(4);
    expect(bulkBar(view)).toHaveTextContent("3건 선택");
    expect(view.detail().getByRole("button", { name: "선택 삭제" })).toBeEnabled();
  });

  it("데모 모드는 API 없이 localStorage에 반영한다", async () => {
    mocks.appData.isDemoMode = true;
    window.localStorage.setItem(DEMO_EXPENSES_STORAGE_KEY, JSON.stringify([food, bus]));
    const view = await setup();
    const storedIds = () =>
      (JSON.parse(window.localStorage.getItem(DEMO_EXPENSES_STORAGE_KEY)!) as { id: string }[]).map(
        (item) => item.id,
      );
    expect(storedIds()).toContain("food");

    click(rowBox(view, /^식비 26\.3\.10 /));
    bulkDelete(view);

    await waitFor(() => expect(bulkBar(view)).not.toBeInTheDocument());
    expect(storedIds()).not.toContain("food");
    expect(storedIds()).toContain("bus");
    expect(view.detail().queryByText("점심")).not.toBeInTheDocument();
    expect(mocks.calls).toEqual([]);
  });

  it.each([
    ["수정 중인 항목을 지우면 입력 폼이 추가 모드로 돌아간다", /^식비 /, "추가", ""],
    ["다른 항목을 지우면 수정 모드를 유지한다", /^교통 /, "수정", "3,000"],
  ])("%s", async (_label, target, tab, amount) => {
    const view = await setup();
    click(view.form().getByRole("tab", { name: "수정" }));
    expect(view.form().getByLabelText("금액")).toHaveValue("3,000");

    click(rowBox(view, target));
    bulkDelete(view);

    await waitFor(() => expect(bulkBar(view)).not.toBeInTheDocument());
    expect(view.form().getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
    expect(view.form().getByLabelText("금액")).toHaveValue(amount);
  });
});
