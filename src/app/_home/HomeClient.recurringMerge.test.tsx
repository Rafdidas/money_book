import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HomeClient from "./HomeClient";
import { DEMO_DATA_VERSION_STORAGE_KEY, DEMO_EXPENSES_STORAGE_KEY } from "@/lib/demo";
import { encodeFixedExpenseMemo, encodeSavingsMemo } from "./utils";

// 적금·고정지출 수정 폼에서 데이터가 바뀔 때 입력한 값은 남고, 손대지 않은 값만 따라가는지 확인한다.
const mocks = vi.hoisted(() => {
  const calls: unknown[][] = [];
  const data = {
    expenses: [] as unknown[],
    savingsAccounts: [] as unknown[],
    savingsPayments: [] as unknown[],
    fixedRules: [] as unknown[],
    fixedPayments: [] as unknown[],
  };
  const failures = new Map<string, unknown>();
  const pending = new Map<string, Promise<unknown>>();
  const api = (name: string, result: () => unknown = () => undefined) =>
    async (...args: unknown[]) => {
      calls.push([name, ...args]);
      if (pending.has(name)) await pending.get(name);
      if (failures.has(name)) throw failures.get(name);
      return result();
    };

  return {
    calls,
    data,
    failures,
    pending,
    api,
    alert: vi.fn<(message: string) => void>(),
    confirm: vi.fn<(message: string) => Promise<boolean>>(),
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
  createExpense: mocks.api("createExpense", () => []),
  createExpenses: mocks.api("createExpenses", () => []),
  deleteExpense: mocks.api("deleteExpense"),
  deleteExpenses: mocks.api("deleteExpenses"),
  getExpensesByRange: mocks.api("getExpensesByRange", () => mocks.data.expenses),
  updateExpense: mocks.api("updateExpense"),
}));
vi.mock("@/lib/api/savings", () => ({
  cancelFutureSavingsPayments: mocks.api("cancelFutureSavingsPayments"),
  createSavingsAccount: mocks.api("createSavingsAccount", () => ({ id: "account-new" })),
  createSavingsPayments: mocks.api("createSavingsPayments"),
  deleteSavingsAccount: mocks.api("deleteSavingsAccount"),
  getSavingsAccounts: mocks.api("getSavingsAccounts", () => mocks.data.savingsAccounts),
  getSavingsPaidPayments: mocks.api("getSavingsPaidPayments", () => []),
  getSavingsPaymentsByRange: mocks.api("getSavingsPaymentsByRange", () => mocks.data.savingsPayments),
  updateSavingsAccount: mocks.api("updateSavingsAccount"),
  updateSavingsPayments: mocks.api("updateSavingsPayments"),
}));
vi.mock("@/lib/api/fixedExpense", () => ({
  cancelFutureFixedExpensePayments: mocks.api("cancelFutureFixedExpensePayments"),
  createFixedExpensePayments: mocks.api("createFixedExpensePayments"),
  createFixedExpenseRule: mocks.api("createFixedExpenseRule", () => ({ id: "rule-new" })),
  deleteFixedExpenseRule: mocks.api("deleteFixedExpenseRule"),
  getFixedExpensePaymentsByRange: mocks.api(
    "getFixedExpensePaymentsByRange",
    () => mocks.data.fixedPayments,
  ),
  getFixedExpenseRules: mocks.api("getFixedExpenseRules", () => mocks.data.fixedRules),
  updateFixedExpensePayments: mocks.api("updateFixedExpensePayments"),
  updateFixedExpenseRule: mocks.api("updateFixedExpenseRule"),
}));

const createdAt = "2026-01-01T00:00:00.000Z";
const months = ["2026-02", "2026-03", "2026-04", "2026-05"];

type Kind = {
  kind: string;
  card: string;
  menu: string;
  select: string;
  amountLabel: string;
  dayLabel: RegExp;
  dateLabel: string;
  noDate: string;
  update: string;
  createPayments: string;
  cancel: string;
  paymentDay: number;
  // 3월 금액, 4월 금액
  march: number;
  april: number;
};

const kinds: Kind[] = [
  {
    kind: "적금",
    card: ".main-overview--savings",
    menu: "적금 메뉴 열기",
    select: "수정할 적금",
    amountLabel: "납입 금액",
    dayLabel: /^납입일/,
    dateLabel: "만기일",
    noDate: "만기일 없음",
    update: "updateSavingsAccount",
    createPayments: "createSavingsPayments",
    cancel: "cancelFutureSavingsPayments",
    paymentDay: 15,
    march: 100000,
    april: 150000,
  },
  {
    kind: "고정지출",
    card: ".main-overview--fix",
    menu: "고정지출 메뉴 열기",
    select: "수정할 고정지출",
    amountLabel: "지출 금액",
    dayLabel: /^지출일/,
    dateLabel: "종료일",
    noDate: "종료일 설정 안함",
    update: "updateFixedExpenseRule",
    createPayments: "createFixedExpensePayments",
    cancel: "cancelFutureFixedExpensePayments",
    paymentDay: 25,
    march: 30000,
    april: 45000,
  },
];

// 계좌(규칙) 방식 2건. 첫 항목은 4월 금액이 다르다.
const seed = (k: Kind, ids = ["one", "two"], endDate: string | null = "2026-05-28") => {
  const names: Record<string, string> = { one: "가", two: "나" };
  const isSavings = k.kind === "적금";
  const base = (id: string) => ({
    id,
    user_id: "user-1",
    name: names[id],
    payment_day: k.paymentDay,
    start_date: `2026-02-${k.paymentDay}`,
    status: "active",
    created_at: createdAt,
  });
  const payments = ids.flatMap((id) =>
    months.map((month) => ({
      id: `${id}-${month}`,
      user_id: "user-1",
      [isSavings ? "savings_account_id" : "fixed_expense_rule_id"]: id,
      amount: id === "one" && month === "2026-04" ? k.april : k.march,
      payment_date: `${month}-${k.paymentDay}`,
      status: "scheduled",
      paid_at: null,
      created_at: createdAt,
    })),
  );
  if (isSavings) {
    mocks.data.savingsAccounts = ids.map((id) => ({
      ...base(id),
      monthly_amount: k.march,
      maturity_date: endDate,
      has_no_maturity: endDate === null,
      initial_amount: 500000,
    }));
    mocks.data.savingsPayments = payments;
  } else {
    mocks.data.fixedRules = ids.map((id) => ({
      ...base(id),
      amount: k.march,
      category: names[id],
      end_date: endDate,
      has_no_end_date: endDate === null,
    }));
    mocks.data.fixedPayments = payments;
  }
};

const waitForLoaded = () =>
  waitFor(() => expect(screen.queryByText("불러오는 중")).not.toBeInTheDocument());
const click = (element: Element) => fireEvent.click(element);
const type = (element: Element, value: string) =>
  fireEvent.change(element, { target: { value } });
const move = async (name: "다음 달" | "이전 달") => {
  await act(async () => void click(screen.getByRole("button", { name })));
  await waitForLoaded();
};
const won = (value: number) => value.toLocaleString();

const open = async (k: Kind, { strict = false, edit = true } = {}) => {
  const { container } = render(<HomeClient />, strict ? { wrapper: StrictMode } : undefined);
  await waitForLoaded();
  const card = () => within(container.querySelector<HTMLElement>(k.card)!);
  if (edit) click(card().getByRole("tab", { name: "수정" }));
  mocks.calls.length = 0;
  const input = (label: string | RegExp) => card().getByLabelText(label) as HTMLInputElement;
  return {
    card,
    amount: () => input(k.amountLabel),
    day: () => input(k.dayLabel),
    date: () => card().getByLabelText(k.dateLabel, { selector: "input[type=date]" }) as HTMLInputElement,
    name: () =>
      k.kind === "적금" ? input("적금 이름") : (card().getByPlaceholderText("지출명") as HTMLInputElement),
    current: () => input("현재 금액"),
    selected: () => input(k.select),
    noDate: () => card().getByRole("checkbox", { name: k.noDate }),
    thisMonth: () => card().getByRole("checkbox", { name: "이번 달 부터 변경" }),
    editTab: () => card().getByRole("tab", { name: "수정" }),
  };
};
type View = Awaited<ReturnType<typeof open>>;

const typeAll = (k: Kind, view: View) => {
  type(view.amount(), "7000");
  type(view.day(), "7");
  type(view.date(), "2026-06-30");
  type(view.name(), "입력 중");
  if (k.kind === "적금") type(view.current(), "1234");
};
const expectAll = (k: Kind, view: View) => {
  expect(view.editTab()).toHaveAttribute("aria-selected", "true");
  expect(view.amount()).toHaveValue("7,000");
  expect(view.day()).toHaveValue("7");
  expect(view.date()).toHaveValue("2026-06-30");
  expect(view.name()).toHaveValue("입력 중");
  if (k.kind === "적금") expect(view.current()).toHaveValue("1,234");
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-10T09:00:00"));
  mocks.confirm.mockResolvedValue(true);
  mocks.alert.mockClear();
  mocks.calls.length = 0;
  mocks.failures.clear();
  mocks.pending.clear();
  mocks.appData.isDemoMode = false;
  window.localStorage.clear();
  Object.assign(mocks.data, {
    expenses: [],
    savingsAccounts: [],
    savingsPayments: [],
    fixedRules: [],
    fixedPayments: [],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe.each(kinds)("$kind 수정 입력 유지", (k) => {
  it.each([
    ["일반", false],
    ["StrictMode", true],
  ])("달을 바꿔도 입력한 금액, 날짜 칸, 이름을 남긴다 (%s)", async (_, strict) => {
    seed(k);
    const view = await open(k, { strict });
    typeAll(k, view);

    await move("다음 달");
    expectAll(k, view);
    await move("이전 달");
    expectAll(k, view);
  });

  it("달력에서 날짜를 골라도 입력을 남긴다", async () => {
    seed(k);
    const view = await open(k);
    typeAll(k, view);
    const day = [...document.querySelectorAll<HTMLElement>(".main-overview--day:not(.is-muted)")].find(
      (tile) => tile.querySelector(".day-unit")?.textContent === "5",
    )!;

    click(day);

    expectAll(k, view);
  });

  it("손대지 않은 금액은 그 달 납입액을 따르고 입력한 이름은 남는다", async () => {
    seed(k);
    const view = await open(k);
    expect(view.amount()).toHaveValue(won(k.march));
    type(view.name(), "새 이름");

    await move("다음 달");

    expect(view.amount()).toHaveValue(won(k.april));
    expect(view.name()).toHaveValue("새 이름");
  });

  it("입력한 금액은 납입액이 다른 달에도 남는다", async () => {
    seed(k);
    const view = await open(k);
    type(view.amount(), "7000");

    await move("다음 달");

    expect(view.amount()).toHaveValue("7,000");
    expect(view.name()).toHaveValue("가");
  });

  it("지운 칸은 입력한 값으로 보고 남긴다", async () => {
    seed(k);
    const view = await open(k);
    type(view.amount(), "");
    type(view.name(), "");

    await move("다음 달");

    expect(view.amount()).toHaveValue("");
    expect(view.name()).toHaveValue("");
  });

  it("새 납입액과 같게 입력하면 그 뒤로는 손대지 않은 값이다", async () => {
    seed(k);
    const view = await open(k);
    type(view.amount(), String(k.april));

    await move("다음 달");
    expect(view.amount()).toHaveValue(won(k.april));
    await move("다음 달");

    expect(view.amount()).toHaveValue(won(k.march));
  });

  it("날짜와 없음 선택은 손대지 않았으면 함께 갱신한다", async () => {
    seed(k);
    const view = await open(k);
    type(view.name(), "새 이름");
    seed(k, ["one", "two"], null);

    await move("다음 달");

    expect(view.noDate()).toBeChecked();
    expect(view.date()).toHaveValue(`2026-05-${k.paymentDay}`);
  });

  it.each(["날짜", "없음 선택"])("%s만 바꿔도 두 값을 함께 남긴다", async (field) => {
    seed(k);
    const view = await open(k);
    if (field === "날짜") type(view.date(), "2026-06-30");
    else click(view.noDate());
    seed(k, ["one", "two"], "2026-07-31");

    await move("다음 달");

    expect(view.date()).toHaveValue(field === "날짜" ? "2026-06-30" : "2026-05-28");
    if (field === "날짜") expect(view.noDate()).not.toBeChecked();
    else expect(view.noDate()).toBeChecked();
  });

  it("이번 달 부터 선택은 달을 바꿔도 남고, 다른 항목과 탭 전환에서는 다시 켠다", async () => {
    seed(k);
    const view = await open(k);
    click(view.thisMonth());

    await move("다음 달");
    expect(view.thisMonth()).not.toBeChecked();

    type(view.selected(), "two");
    expect(view.thisMonth()).toBeChecked();
    click(view.thisMonth());
    click(view.card().getByRole("tab", { name: "추가" }));
    click(view.editTab());
    expect(view.thisMonth()).toBeChecked();
  });

  it("고치던 항목을 만기·종료 처리하면 처리한 값으로 채우고, 실패하면 입력을 남긴다", async () => {
    seed(k);
    const view = await open(k);
    typeAll(k, view);
    const isSavings = k.kind === "적금";
    const finish = async () => {
      click(view.card().getAllByRole("button", { name: isSavings ? "만기 처리" : "종료" })[0]);
      if (isSavings) {
        click(within(screen.getByRole("dialog")).getByRole("button", { name: "납입함" }));
      }
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    };

    mocks.failures.set(k.update, new Error("처리 실패"));
    await finish();
    expect(mocks.alert).toHaveBeenCalledWith("처리 실패");
    expectAll(k, view);

    mocks.failures.clear();
    const endDate = `2026-03-${k.paymentDay}`;
    const { savingsAccounts, fixedRules } = mocks.data as Record<string, object[]>;
    if (isSavings) {
      const done = { ...savingsAccounts[0], maturity_date: endDate, status: "completed" };
      mocks.data.savingsAccounts = [done, savingsAccounts[1]];
    } else {
      mocks.data.fixedRules = [{ ...fixedRules[0], end_date: endDate, status: "ended" }, fixedRules[1]];
    }
    await finish();

    expect(view.date()).toHaveValue(endDate);
    expect(view.name()).toHaveValue("가");
    expect(view.amount()).toHaveValue(won(k.march));
  });

  it("다른 항목을 고르면 입력을 버리고 저장값으로 채운다", async () => {
    seed(k);
    const view = await open(k);
    typeAll(k, view);

    type(view.selected(), "two");

    expect(view.name()).toHaveValue("나");
    expect(view.amount()).toHaveValue(won(k.march));
    expect(view.day()).toHaveValue(String(k.paymentDay));
    expect(view.date()).toHaveValue("2026-05-28");
    type(view.selected(), "one");
    expect(view.name()).toHaveValue("가");
  });

  it("선택한 항목이 사라지면 첫 항목의 저장값으로 모두 채운다", async () => {
    seed(k);
    const view = await open(k);
    type(view.selected(), "two");
    typeAll(k, view);
    seed(k, ["one"]);

    await move("다음 달");

    expect(view.selected()).toHaveValue("one");
    expect(view.name()).toHaveValue("가");
    expect(view.amount()).toHaveValue(won(k.april));
    expect(view.date()).toHaveValue("2026-05-28");
  });

  it("조회에 실패한 뒤 다시 시도해도 수정 모드, 선택, 입력이 남는다", async () => {
    seed(k);
    const view = await open(k);
    type(view.selected(), "two");
    typeAll(k, view);
    click(view.thisMonth());
    mocks.failures.set("getExpensesByRange", new Error("x"));

    await move("다음 달");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    mocks.failures.clear();
    await act(async () => void click(screen.getByRole("button", { name: "다시 시도" })));
    await waitForLoaded();

    expect(view.selected()).toHaveValue("two");
    expect(view.thisMonth()).not.toBeChecked();
    expectAll(k, view);
  });

  it("다시 시도한 뒤에도 손대지 않은 값은 그 달을 따른다", async () => {
    seed(k);
    const view = await open(k);
    type(view.name(), "새 이름");
    mocks.failures.set("getExpensesByRange", new Error("x"));
    await move("다음 달");
    mocks.failures.clear();

    await act(async () => void click(screen.getByRole("button", { name: "다시 시도" })));
    await waitForLoaded();

    expect(view.amount()).toHaveValue(won(k.april));
    expect(view.name()).toHaveValue("새 이름");
  });

  it("달을 바꾼 뒤 저장하면 화면의 값을 그 달부터 보낸다", async () => {
    seed(k);
    const view = await open(k);
    type(view.day(), "7");
    type(view.date(), "2026-06-30");
    type(view.name(), "새 이름");
    await move("다음 달");
    mocks.calls.length = 0;

    click(view.card().getByRole("button", { name: "수정 저장" }));
    await waitFor(() => expect(mocks.calls.map(([name]) => name)).toContain(k.createPayments));

    const call = (name: string) => mocks.calls.find(([called]) => called === name)!;
    expect(call(k.update)[2]).toMatchObject({
      name: "새 이름",
      payment_day: 7,
      [k.kind === "적금" ? "monthly_amount" : "amount"]: k.april,
      [k.kind === "적금" ? "maturity_date" : "end_date"]: "2026-06-30",
    });
    expect(call(k.cancel)[2]).toBe("2026-04-01");
    expect(call(k.createPayments)[1]).toMatchObject(
      ["04", "05", "06"].map((month) => ({ payment_date: `2026-${month}-07`, amount: k.april })),
    );
    // 저장 뒤에는 지금처럼 비운다.
    await waitFor(() => expect(view.name()).toHaveValue(""));
  });

  it("저장에 실패한 뒤 달을 바꿔도 입력이 남는다", async () => {
    seed(k);
    const view = await open(k);
    typeAll(k, view);
    mocks.failures.set(k.update, new Error("실패"));
    await act(async () => void click(view.card().getByRole("button", { name: "수정 저장" })));
    await waitFor(() => expect(mocks.alert).toHaveBeenCalledWith("실패"));

    await move("다음 달");

    expectAll(k, view);
  });
});

// 메모 방식 기록. 4월 금액만 다르다.
const legacyItems = (k: Kind) =>
  months.map((month) => {
    const isSavings = k.kind === "적금";
    const memo = isSavings
      ? encodeSavingsMemo({
          id: "legacy",
          name: "옛 기록",
          paymentDay: k.paymentDay,
          maturityDate: "2026-05-15",
          initialAmount: 0,
          hasNoMaturity: false,
        })
      : encodeFixedExpenseMemo({
          id: "legacy",
          name: "옛 기록",
          paymentDay: k.paymentDay,
          endDate: "2026-05-25",
          hasNoEndDate: false,
        });
    return {
      id: `legacy-${month}`,
      user_id: "demo-user",
      amount: month === "2026-04" ? k.april : k.march,
      type: "expense",
      entry_type: isSavings ? "savings" : "expense",
      category: isSavings ? "📩저축" : "옛 기록",
      memo,
      date: `${month}-${k.paymentDay}`,
      created_at: createdAt,
    };
  });

describe.each(kinds)("메모 방식 $kind 수정 입력 유지", (k) => {
  it.each([
    ["일반", false],
    ["데모", true],
  ])("달을 바꾸면 입력한 이름은 남고 금액은 그 달을 따른다 (%s)", async (_, isDemoMode) => {
    if (isDemoMode) {
      mocks.appData.isDemoMode = true;
      window.localStorage.setItem(DEMO_DATA_VERSION_STORAGE_KEY, "3");
      // 저축 기록이 없으면 데모 기본 데이터가 추가되므로 지난 저축 1건을 둔다.
      const past = {
        ...legacyItems(k)[0],
        id: "past",
        entry_type: "savings",
        category: "📩저축",
        memo: "지난 기록",
        date: "2020-01-15",
      };
      window.localStorage.setItem(
        DEMO_EXPENSES_STORAGE_KEY,
        JSON.stringify([...legacyItems(k), past]),
      );
    } else {
      mocks.data.expenses = legacyItems(k);
    }
    const view = await open(k);
    // 메모 방식 적금은 지난 저축 기록과 함께 목록에 있을 수 있다.
    type(view.selected(), "legacy");
    type(view.name(), "새 이름");

    await move("다음 달");

    expect(view.selected()).toHaveValue("legacy");
    expect(view.amount()).toHaveValue(won(k.april));
    expect(view.name()).toHaveValue("새 이름");
  });
});
