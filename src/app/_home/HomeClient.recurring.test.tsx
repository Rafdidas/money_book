import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HomeClient from "./HomeClient";
import { encodeFixedExpenseMemo, encodeSavingsMemo } from "./utils";

// 비데모(Supabase) 분기의 API 호출 함수·인자·순서를 고정하는 테스트.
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
  const api = (name: string, result: (...args: unknown[]) => unknown = () => undefined) =>
    async (...args: unknown[]) => {
      calls.push([name, ...args]);
      if (failures.has(name)) throw failures.get(name);
      return result(...args);
    };

  return {
    calls,
    data,
    failures,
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
  getSavingsPaidPayments: mocks.api("getSavingsPaidPayments", (to) =>
    (mocks.data.savingsPayments as PaymentRow[]).filter(
      (row) => row.status !== "cancelled" && row.payment_date <= (to as string),
    ),
  ),
  getSavingsPaymentsByRange: mocks.api("getSavingsPaymentsByRange", (from, to) =>
    inRange(mocks.data.savingsPayments, from, to),
  ),
  updateSavingsAccount: mocks.api("updateSavingsAccount"),
  updateSavingsPayments: mocks.api("updateSavingsPayments"),
}));
vi.mock("@/lib/api/fixedExpense", () => ({
  cancelFutureFixedExpensePayments: mocks.api("cancelFutureFixedExpensePayments"),
  createFixedExpensePayments: mocks.api("createFixedExpensePayments"),
  createFixedExpenseRule: mocks.api("createFixedExpenseRule", () => ({ id: "rule-new" })),
  deleteFixedExpenseRule: mocks.api("deleteFixedExpenseRule"),
  getFixedExpensePaymentsByRange: mocks.api("getFixedExpensePaymentsByRange", (from, to) =>
    inRange(mocks.data.fixedPayments, from, to),
  ),
  getFixedExpenseRules: mocks.api("getFixedExpenseRules", () => mocks.data.fixedRules),
  updateFixedExpensePayments: mocks.api("updateFixedExpensePayments"),
  updateFixedExpenseRule: mocks.api("updateFixedExpenseRule"),
}));

type PaymentRow = { payment_date: string; status: string };
// 실제 API처럼 조회 범위 밖의 납입은 돌려주지 않는다.
function inRange(rows: unknown[], from: unknown, to: unknown) {
  return (rows as PaymentRow[]).filter(
    (row) => row.payment_date >= (from as string) && row.payment_date <= (to as string),
  );
}

const createdAt = "2026-01-01T00:00:00.000Z";
const months = ["2026-02", "2026-03", "2026-04"];

const savingsAccount = {
  id: "account-1",
  user_id: "user-1",
  name: "여행 적금",
  monthly_amount: 100000,
  payment_day: 15,
  start_date: "2026-02-15",
  maturity_date: "2026-04-15",
  has_no_maturity: false,
  initial_amount: 500000,
  status: "active",
  created_at: createdAt,
};
const savingsPayments = (marchStatus = "scheduled") =>
  months.map((month) => ({
    id: `sp-${month}`,
    user_id: "user-1",
    savings_account_id: "account-1",
    amount: 100000,
    payment_date: `${month}-15`,
    status: month === "2026-03" ? marchStatus : "scheduled",
    paid_at: null,
    created_at: createdAt,
  }));
const fixedRule = {
  id: "rule-1",
  user_id: "user-1",
  name: "통신비",
  amount: 30000,
  category: "통신비",
  payment_day: 25,
  start_date: "2026-02-25",
  end_date: "2026-04-25",
  has_no_end_date: false,
  status: "active",
  created_at: createdAt,
};
const fixedPayments = (marchStatus = "scheduled") =>
  months.map((month) => ({
    id: `fp-${month}`,
    user_id: "user-1",
    fixed_expense_rule_id: "rule-1",
    amount: 30000,
    payment_date: `${month}-25`,
    status: month === "2026-03" ? marchStatus : "scheduled",
    paid_at: null,
    created_at: createdAt,
  }));

const savingsMeta = {
  id: "savings-legacy",
  name: "옛 적금",
  paymentDay: 15,
  maturityDate: "2026-04-15",
  initialAmount: 0,
  hasNoMaturity: false,
};
const fixedMeta = {
  id: "fixed-legacy",
  name: "옛 요금",
  paymentDay: 25,
  endDate: "2026-04-25",
  hasNoEndDate: false,
};
const legacyExpense = (
  id: string,
  date: string,
  entryType: "savings" | "expense",
  category: string,
  amount: number,
  memo: string,
) => ({
  id,
  user_id: "user-1",
  amount,
  type: "expense",
  entry_type: entryType,
  category,
  memo,
  date,
  created_at: createdAt,
});
const legacySavings = () =>
  months.map((month) =>
    legacyExpense(
      `ls-${month}`,
      `${month}-15`,
      "savings",
      "📩저축",
      100000,
      encodeSavingsMemo(savingsMeta),
    ),
  );
const legacyFixed = () =>
  months.map((month) =>
    legacyExpense(
      `lf-${month}`,
      `${month}-25`,
      "expense",
      "옛 요금",
      30000,
      encodeFixedExpenseMemo(fixedMeta),
    ),
  );

const refreshSavings = [
  ["getSavingsAccounts"],
  ["getSavingsPaymentsByRange", "2025-03-01", "2027-03-31", { includeCancelled: true }],
  ["getSavingsPaidPayments", "2026-03-10"],
];
const refreshFixed = [
  ["getFixedExpenseRules"],
  ["getFixedExpensePaymentsByRange", "2025-03-01", "2027-03-31", { includeCancelled: true }],
];

const setup = async (data: Partial<typeof mocks.data> = {}) => {
  Object.assign(mocks.data, data);
  const { container } = render(<HomeClient />);
  await waitFor(() => expect(screen.queryByText("불러오는 중")).not.toBeInTheDocument());
  mocks.calls.length = 0;

  const scope = (selector: string) => within(container.querySelector<HTMLElement>(selector)!);
  return {
    entry: () => scope(".main-overview--form-card"),
    savings: () => scope(".main-overview--savings"),
    fixed: () => scope(".main-overview--fix"),
    detail: () => scope(".main-detail"),
    container,
  };
};

const type = (element: HTMLElement, value: string) =>
  fireEvent.change(element, { target: { value } });
const click = (element: HTMLElement) => fireEvent.click(element);
const button = (scope: ReturnType<typeof within>, name: string) =>
  scope.getByRole("button", { name });
const editTab = (scope: ReturnType<typeof within>) => click(scope.getByRole("tab", { name: "수정" }));

const expectCalls = async (expected: unknown[][]) => {
  await waitFor(() => expect(mocks.calls).toEqual(expected));
};

const fillSavingsCreate = (card: ReturnType<typeof within>) => {
  type(card.getByLabelText("납입 금액"), "100000");
  type(card.getByLabelText(/^납입일/), "15");
  type(card.getByLabelText("만기일", { selector: "input[type=date]" }), "2026-04-15");
  type(card.getByLabelText("현재 금액"), "5000");
  type(card.getByLabelText("적금 이름"), "새 적금");
  click(button(card, "적금 추가"));
};
const fillFixedCreate = (card: ReturnType<typeof within>) => {
  type(card.getByLabelText("지출 금액"), "30000");
  type(card.getByLabelText(/^지출일/), "25");
  type(card.getByLabelText("종료일", { selector: "input[type=date]" }), "2026-04-25");
  type(card.getByPlaceholderText("지출명"), "새 요금");
  click(button(card, "고정지출 추가"));
};
const togglePause = (card: ReturnType<typeof within>, menu: string, item: RegExp) => {
  click(button(card, menu));
  click(card.getByRole("menuitem", { name: item }));
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-10T09:00:00"));
  mocks.confirm.mockResolvedValue(true);
  mocks.calls.length = 0;
  mocks.failures.clear();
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

const storedSavings = (marchStatus?: string) => ({
  savingsAccounts: [savingsAccount],
  savingsPayments: savingsPayments(marchStatus),
});
const storedFixed = (marchStatus?: string) => ({
  fixedRules: [fixedRule],
  fixedPayments: fixedPayments(marchStatus),
});

describe("HomeClient 적금 API 호출", () => {
  const newAccountPayload = {
    name: "새 적금",
    monthly_amount: 100000,
    payment_day: 15,
    start_date: "2026-03-10",
    maturity_date: "2026-04-15",
    has_no_maturity: false,
    initial_amount: 5000,
  };

  it("추가하면 계좌를 만든 뒤 납입 내역을 만들고 다시 읽는다", async () => {
    const view = await setup();
    fillSavingsCreate(view.savings());

    await expectCalls([
      ["createSavingsAccount", newAccountPayload],
      [
        "createSavingsPayments",
        ["2026-03-15", "2026-04-15"].map((date) => ({
          savings_account_id: "account-new",
          amount: 100000,
          payment_date: date,
        })),
      ],
      ...refreshSavings,
    ]);
  });

  it.each([
    [new Error("상한 초과"), "상한 초과"],
    ["문자열 오류", "적금 저장 중 오류가 발생했습니다."],
  ])("계좌 생성이 실패하면 납입 내역을 만들지 않고 알린다 (%s)", async (error, message) => {
    mocks.failures.set("createSavingsAccount", error);
    const view = await setup();
    fillSavingsCreate(view.savings());

    await waitFor(() => expect(mocks.alert).toHaveBeenCalledWith(message));
    await expectCalls([["createSavingsAccount", newAccountPayload]]);
  });

  const editPayload = {
    name: "여행 적금",
    monthly_amount: 150000,
    payment_day: 15,
    maturity_date: "2026-04-15",
    has_no_maturity: false,
    initial_amount: 500000,
    status: "active",
  };

  it("수정하면 계좌 갱신, 이후 납입 취소, 새 납입 생성 순으로 호출한다", async () => {
    const view = await setup(storedSavings());
    editTab(view.savings());
    type(view.savings().getByLabelText("납입 금액"), "150000");
    click(button(view.savings(), "수정 저장"));

    await expectCalls([
      ["updateSavingsAccount", "account-1", editPayload],
      ["cancelFutureSavingsPayments", "account-1", "2026-03-01"],
      [
        "createSavingsPayments",
        ["2026-03-15", "2026-04-15"].map((date) => ({
          savings_account_id: "account-1",
          amount: 150000,
          payment_date: date,
        })),
      ],
      ...refreshSavings,
    ]);
  });

  it("수정 중 납입 취소가 실패하면 새 납입을 만들지 않는다", async () => {
    mocks.failures.set("cancelFutureSavingsPayments", new Error("취소 실패"));
    const view = await setup(storedSavings());
    editTab(view.savings());
    type(view.savings().getByLabelText("납입 금액"), "150000");
    click(button(view.savings(), "수정 저장"));

    await waitFor(() => expect(mocks.alert).toHaveBeenCalledWith("취소 실패"));
    await expectCalls([
      ["updateSavingsAccount", "account-1", editPayload],
      ["cancelFutureSavingsPayments", "account-1", "2026-03-01"],
    ]);
  });

  it("메모 방식 적금 수정은 이번 달 이후를 지우고 지난 내역을 갱신한 뒤 새로 만든다", async () => {
    const view = await setup({ expenses: legacySavings() });
    editTab(view.savings());
    type(view.savings().getByLabelText("납입 금액"), "150000");
    click(button(view.savings(), "수정 저장"));

    const memo = encodeSavingsMemo(savingsMeta);
    await expectCalls([
      ["deleteExpenses", ["ls-2026-03", "ls-2026-04"]],
      [
        "updateExpense",
        "ls-2026-02",
        {
          amount: 100000,
          category: "📩저축",
          memo,
          date: "2026-02-15",
          type: "expense",
          entry_type: "savings",
        },
      ],
      [
        "createExpenses",
        ["2026-03-15", "2026-04-15"].map((date) => ({
          amount: 150000,
          category: "📩저축",
          memo,
          date,
          type: "expense",
          entry_type: "savings",
        })),
      ],
    ]);
  });

  it("이번 달 일시정지와 취소는 선택 월 납입만 갱신하고 다시 읽는다", async () => {
    const paused = await setup(storedSavings());
    togglePause(paused.savings(), "적금 메뉴 열기", /^이번 달 일시정지$/);
    await expectCalls([
      ["updateSavingsPayments", ["sp-2026-03"], { status: "cancelled", paid_at: null }],
      ...refreshSavings,
    ]);
  });

  it("일시정지 취소는 취소된 납입을 예정으로 되돌린다", async () => {
    const view = await setup(storedSavings("cancelled"));
    togglePause(view.savings(), "적금 메뉴 열기", /^이번 달 일시정지 취소$/);

    await expectCalls([
      ["updateSavingsPayments", ["sp-2026-03"], { status: "scheduled", paid_at: null }],
      ...refreshSavings,
    ]);
  });

  it("일시정지 갱신이 실패하면 다시 읽지 않고 알린다", async () => {
    mocks.failures.set("updateSavingsPayments", "x");
    const view = await setup(storedSavings());
    togglePause(view.savings(), "적금 메뉴 열기", /^이번 달 일시정지$/);

    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith("적금 일시정지 중 오류가 발생했습니다."),
    );
    expect(mocks.calls.map(([name]) => name)).toEqual(["updateSavingsPayments"]);
  });

  it("메모 방식 적금 일시정지는 선택 월 내역 메모에 표시를 넣는다", async () => {
    const view = await setup({ expenses: legacySavings() });
    togglePause(view.savings(), "적금 메뉴 열기", /^이번 달 일시정지$/);

    const meta = encodeSavingsMemo(savingsMeta).replace("옛 적금 ", "");
    await expectCalls([
      [
        "updateExpense",
        "ls-2026-03",
        {
          amount: 100000,
          category: "📩저축",
          memo: `옛 적금 [[recurring-paused]] ${meta}`,
          date: "2026-03-15",
          type: "expense",
          entry_type: "savings",
        },
      ],
    ]);
  });

  it.each([
    ["납입함", "2026-03-15", []],
    ["납입 안 함", "2026-02-15", ["sp-2026-03"]],
  ])("만기 처리(%s)는 계좌, 선택 월 납입, 이후 납입 순으로 갱신한다", async (label, date, ids) => {
    const view = await setup(storedSavings());
    click(button(view.savings(), "만기 처리"));
    click(within(screen.getByRole("dialog")).getByRole("button", { name: label }));

    await expectCalls([
      [
        "updateSavingsAccount",
        "account-1",
        { maturity_date: date, has_no_maturity: false, status: "completed" },
      ],
      ["updateSavingsPayments", ids, { status: "cancelled", paid_at: null }],
      ["cancelFutureSavingsPayments", "account-1", "2026-04-01"],
      ...refreshSavings,
    ]);
  });

  it("메모 방식 적금 만기 처리는 남기지 않는 내역을 지우고 메타를 갱신한다", async () => {
    const view = await setup({ expenses: legacySavings() });
    click(button(view.savings(), "만기 처리"));
    click(within(screen.getByRole("dialog")).getByRole("button", { name: "납입함" }));

    const memo = encodeSavingsMemo({ ...savingsMeta, maturityDate: "2026-03-15" });
    await expectCalls([
      ["deleteExpenses", ["ls-2026-04"]],
      ...["2026-02", "2026-03"].map((month) => [
        "updateExpense",
        `ls-${month}`,
        {
          amount: 100000,
          category: "📩저축",
          memo,
          date: `${month}-15`,
          type: "expense",
          entry_type: "savings",
        },
      ]),
    ]);
  });

  it.each([
    ["계좌 방식", () => storedSavings(), [["deleteSavingsAccount", "account-1"], ...refreshSavings]],
    [
      "메모 방식",
      () => ({ expenses: legacySavings() }),
      [["deleteExpenses", ["ls-2026-02", "ls-2026-03", "ls-2026-04"]]],
    ],
  ])("삭제(%s)", async (_label, data, expected) => {
    const view = await setup(data());
    editTab(view.savings());
    click(button(view.savings(), "삭제"));

    await expectCalls(expected);
  });

  it("삭제가 실패하면 다시 읽지 않고 알린다", async () => {
    mocks.failures.set("deleteSavingsAccount", new Error("삭제 실패"));
    const view = await setup(storedSavings());
    editTab(view.savings());
    click(button(view.savings(), "삭제"));

    await waitFor(() => expect(mocks.alert).toHaveBeenCalledWith("삭제 실패"));
    await expectCalls([["deleteSavingsAccount", "account-1"]]);
  });
});

describe("HomeClient 고정지출 API 호출", () => {
  const newRulePayload = {
    name: "새 요금",
    amount: 30000,
    category: "새 요금",
    payment_day: 25,
    start_date: "2026-03-10",
    end_date: "2026-04-25",
    has_no_end_date: false,
  };

  it("추가하면 규칙을 만든 뒤 납입 내역을 만들고 다시 읽는다", async () => {
    const view = await setup();
    fillFixedCreate(view.fixed());

    await expectCalls([
      ["createFixedExpenseRule", newRulePayload],
      [
        "createFixedExpensePayments",
        ["2026-03-25", "2026-04-25"].map((date) => ({
          fixed_expense_rule_id: "rule-new",
          amount: 30000,
          payment_date: date,
        })),
      ],
      ...refreshFixed,
    ]);
  });

  it("규칙 생성이 실패하면 납입 내역을 만들지 않고 알린다", async () => {
    mocks.failures.set("createFixedExpenseRule", "x");
    const view = await setup();
    fillFixedCreate(view.fixed());

    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith("고정지출 저장 중 오류가 발생했습니다."),
    );
    await expectCalls([["createFixedExpenseRule", newRulePayload]]);
  });

  it("수정하면 규칙 갱신, 이후 납입 취소, 새 납입 생성 순으로 호출한다", async () => {
    const view = await setup(storedFixed());
    editTab(view.fixed());
    type(view.fixed().getByLabelText("지출 금액"), "40000");
    click(button(view.fixed(), "수정 저장"));

    await expectCalls([
      [
        "updateFixedExpenseRule",
        "rule-1",
        {
          name: "통신비",
          amount: 40000,
          category: "통신비",
          payment_day: 25,
          end_date: "2026-04-25",
          has_no_end_date: false,
          status: "active",
        },
      ],
      ["cancelFutureFixedExpensePayments", "rule-1", "2026-03-01"],
      [
        "createFixedExpensePayments",
        ["2026-03-25", "2026-04-25"].map((date) => ({
          fixed_expense_rule_id: "rule-1",
          amount: 40000,
          payment_date: date,
        })),
      ],
      ...refreshFixed,
    ]);
  });

  it("메모 방식 고정지출 수정은 이번 달 이후를 지우고 지난 내역을 갱신한 뒤 새로 만든다", async () => {
    const view = await setup({ expenses: legacyFixed() });
    editTab(view.fixed());
    type(view.fixed().getByLabelText("지출 금액"), "40000");
    click(button(view.fixed(), "수정 저장"));

    const memo = encodeFixedExpenseMemo(fixedMeta);
    await expectCalls([
      ["deleteExpenses", ["lf-2026-03", "lf-2026-04"]],
      [
        "updateExpense",
        "lf-2026-02",
        {
          amount: 30000,
          category: "옛 요금",
          memo,
          date: "2026-02-25",
          type: "expense",
          entry_type: "expense",
        },
      ],
      [
        "createExpenses",
        ["2026-03-25", "2026-04-25"].map((date) => ({
          amount: 40000,
          category: "옛 요금",
          memo,
          date,
          type: "expense",
          entry_type: "expense",
        })),
      ],
    ]);
  });

  it.each([
    [undefined, /^이번 달 일시정지$/, "cancelled"],
    ["cancelled", /^이번 달 일시정지 취소$/, "scheduled"],
  ])("일시정지/취소 (기존 상태 %s)", async (marchStatus, name, status) => {
    const view = await setup(storedFixed(marchStatus));
    togglePause(view.fixed(), "고정지출 메뉴 열기", name);

    await expectCalls([
      ["updateFixedExpensePayments", ["fp-2026-03"], { status, paid_at: null }],
      ...refreshFixed,
    ]);
  });

  it("메모 방식 고정지출 일시정지는 선택 월 내역 메모에 표시를 넣는다", async () => {
    const view = await setup({ expenses: legacyFixed() });
    togglePause(view.fixed(), "고정지출 메뉴 열기", /^이번 달 일시정지$/);

    const meta = encodeFixedExpenseMemo(fixedMeta).replace("옛 요금 ", "");
    await expectCalls([
      [
        "updateExpense",
        "lf-2026-03",
        {
          amount: 30000,
          category: "옛 요금",
          memo: `옛 요금 [[recurring-paused]] ${meta}`,
          date: "2026-03-25",
          type: "expense",
          entry_type: "expense",
        },
      ],
    ]);
  });

  it("종료하면 규칙을 종료하고 다음 달부터의 납입을 취소한다", async () => {
    const view = await setup(storedFixed());
    click(button(view.fixed(), "종료"));

    await expectCalls([
      [
        "updateFixedExpenseRule",
        "rule-1",
        { end_date: "2026-03-25", has_no_end_date: false, status: "ended" },
      ],
      ["cancelFutureFixedExpensePayments", "rule-1", "2026-04-01"],
      ...refreshFixed,
    ]);
  });

  it("종료 갱신이 실패하면 납입을 취소하지 않는다", async () => {
    mocks.failures.set("updateFixedExpenseRule", "x");
    const view = await setup(storedFixed());
    click(button(view.fixed(), "종료"));

    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith("고정지출 종료 중 오류가 발생했습니다."),
    );
    expect(mocks.calls.map(([name]) => name)).toEqual(["updateFixedExpenseRule"]);
  });

  it("메모 방식 고정지출 종료는 이후 내역을 지우고 메타를 갱신한다", async () => {
    const view = await setup({ expenses: legacyFixed() });
    click(button(view.fixed(), "종료"));

    const memo = encodeFixedExpenseMemo({ ...fixedMeta, endDate: "2026-03-25" });
    await expectCalls([
      ["deleteExpenses", ["lf-2026-04"]],
      ...["2026-02", "2026-03"].map((month) => [
        "updateExpense",
        `lf-${month}`,
        {
          amount: 30000,
          category: "옛 요금",
          memo,
          date: `${month}-25`,
          type: "expense",
          entry_type: "expense",
        },
      ]),
    ]);
  });

  it.each([
    ["규칙 방식", () => storedFixed(), [["deleteFixedExpenseRule", "rule-1"], ...refreshFixed]],
    [
      "메모 방식",
      () => ({ expenses: legacyFixed() }),
      [["deleteExpenses", ["lf-2026-02", "lf-2026-03", "lf-2026-04"]]],
    ],
  ])("삭제(%s)", async (_label, data, expected) => {
    const view = await setup(data());
    editTab(view.fixed());
    click(button(view.fixed(), "삭제"));

    await expectCalls(expected);
  });

  it("확인을 취소하면 아무 API도 호출하지 않는다", async () => {
    mocks.confirm.mockResolvedValue(false);
    const view = await setup(storedFixed());
    click(button(view.fixed(), "종료"));

    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    expect(mocks.calls).toEqual([]);
  });
});

describe("HomeClient 내역 API 호출", () => {
  const entry = legacyExpense("e-1", "2026-03-10", "expense", "🍚식비", 1000, "점심");
  const payload = {
    amount: 2000,
    category: "🍚식비",
    memo: "점심",
    date: "2026-03-10",
    type: "expense",
    entry_type: "expense",
  };

  it("추가", async () => {
    const view = await setup();
    type(view.entry().getByLabelText("금액"), "2000");
    type(view.entry().getByLabelText("메모"), "점심");
    click(button(view.entry(), "내역 추가"));

    await expectCalls([["createExpense", payload]]);
  });

  it("수정", async () => {
    const view = await setup({ expenses: [entry] });
    editTab(view.entry());
    type(view.entry().getByLabelText("금액"), "2000");
    click(button(view.entry(), "수정 저장"));

    await expectCalls([["updateExpense", "e-1", payload]]);
  });

  it("삭제", async () => {
    const view = await setup({ expenses: [entry] });
    editTab(view.entry());
    click(button(view.entry(), "삭제"));

    await expectCalls([["deleteExpense", "e-1"]]);
  });

  it("선택 삭제", async () => {
    const view = await setup({ expenses: [entry] });
    click(view.detail().getByRole("checkbox", { name: "삭제 가능한 내역 전체 선택" }));
    click(button(view.detail(), "선택 삭제"));

    await expectCalls([["deleteExpenses", ["e-1"]]]);
  });
});

// 시작일부터 count개월 동안 매월 같은 날의 납입 행을 만든다.
const monthlyRows = (
  owner: Record<string, string>,
  from: string,
  count: number,
  amount: number,
  status = "scheduled",
) => {
  const [year, month, day] = from.split("-").map(Number);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 + index, day)).toISOString().slice(0, 10);
    return {
      id: `${Object.values(owner)[0]}-${date}-${status}`,
      user_id: "user-1",
      ...owner,
      amount,
      payment_date: date,
      status,
      paid_at: null,
      created_at: createdAt,
    };
  });
};
const savingsOwner = (id: string) => ({ savings_account_id: id });
const openSavings = (start: string) => ({
  ...savingsAccount,
  start_date: start,
  maturity_date: null,
  has_no_maturity: true,
});
// 2023-01부터 2028-12까지. 2026-03-10 기준 납입분은 38건이다.
const longSavings = () => ({
  savingsAccounts: [openSavings("2023-01-15")],
  savingsPayments: monthlyRows(savingsOwner("account-1"), "2023-01-15", 72, 100000),
});

const currentAmountOf = (view: Awaited<ReturnType<typeof setup>>, name: string) =>
  within(view.savings().getByRole("row", { name: new RegExp(name) })).getAllByRole("cell")[3]
    .textContent;
const moveMonth = async (name: "이전 달" | "다음 달", times: number) => {
  for (let index = 0; index < times; index += 1) {
    click(screen.getByRole("button", { name }));
    await waitFor(() => expect(screen.queryByText("불러오는 중")).not.toBeInTheDocument());
  }
};

describe("HomeClient 적금 누적 납입액", () => {
  it("12개월보다 오래된 납입도 모두 더한다", async () => {
    const view = await setup(longSavings());

    expect(currentAmountOf(view, "여행 적금")).toBe("430만원");
  });

  it.each([
    ["1년 넘은 과거", "이전 달" as const],
    ["1년 넘은 미래", "다음 달" as const],
  ])("%s 달을 봐도 오늘까지의 누적액은 같다", async (_label, name) => {
    const view = await setup(longSavings());
    await moveMonth(name, 14);

    expect(currentAmountOf(view, "여행 적금")).toBe("430만원");
  });

  it("계좌별로 초기 금액을 더하고 중복·취소·미래 납입은 한 번만 세거나 뺀다", async () => {
    const first = monthlyRows(savingsOwner("account-1"), "2024-01-15", 30, 100000);
    const duplicate = { ...first[0], id: "duplicate", created_at: "2026-02-01T00:00:00.000Z" };
    const view = await setup({
      savingsAccounts: [
        savingsAccount,
        { ...savingsAccount, id: "account-2", name: "비상 적금", initial_amount: 0 },
      ],
      savingsPayments: [
        ...first,
        duplicate,
        ...monthlyRows(savingsOwner("account-2"), "2024-01-15", 2, 70000, "cancelled"),
        ...monthlyRows(savingsOwner("account-2"), "2024-03-15", 30, 30000),
      ],
    });

    // account-1: 500,000 + 26건, account-2: 24건
    expect(currentAmountOf(view, "여행 적금")).toBe("310만원");
    expect(currentAmountOf(view, "비상 적금")).toBe("72만원");
  });

  it("누적액 조회만 실패하면 금액 대신 확인 불가를 보여준다", async () => {
    mocks.failures.set("getSavingsPaidPayments", new Error("실패"));
    const view = await setup(longSavings());

    expect(currentAmountOf(view, "여행 적금")).toBe("확인 불가");
  });

  it("저장 뒤 누적액 조회만 실패하면 저장 오류로 알리지 않는다", async () => {
    const view = await setup(longSavings());
    mocks.failures.set("getSavingsPaidPayments", new Error("실패"));
    togglePause(view.savings(), "적금 메뉴 열기", /^이번 달 일시정지$/);

    await waitFor(() => expect(currentAmountOf(view, "여행 적금")).toBe("확인 불가"));
    expect(mocks.alert).not.toHaveBeenCalled();
  });

  it("일시정지 뒤에는 누적액을 다시 읽는다", async () => {
    const view = await setup(longSavings());
    mocks.data.savingsPayments = longSavings().savingsPayments.slice(1);
    togglePause(view.savings(), "적금 메뉴 열기", /^이번 달 일시정지$/);

    await waitFor(() => expect(currentAmountOf(view, "여행 적금")).toBe("420만원"));
  });

  it("데모 모드는 API를 부르지 않는다", async () => {
    mocks.appData.isDemoMode = true;
    try {
      render(<HomeClient />);
      await waitFor(() => expect(screen.queryByText("불러오는 중")).not.toBeInTheDocument());
      expect(mocks.calls).toEqual([]);
    } finally {
      mocks.appData.isDemoMode = false;
    }
  });
});

describe("HomeClient 오래된 정기 항목 수정", () => {
  const createdDates = (name: string) => {
    const call = mocks.calls.find(([callName]) => callName === name);
    return (call?.[1] as { payment_date: string }[]).map((row) => row.payment_date);
  };
  const submitSavingsEdit = async (view: Awaited<ReturnType<typeof setup>>) => {
    editTab(view.savings());
    click(button(view.savings(), "수정 저장"));
    await waitFor(() =>
      expect(mocks.calls.map(([name]) => name)).toContain("getSavingsPaidPayments"),
    );
    expect(mocks.alert).not.toHaveBeenCalled();
  };
  const updatePayload = (name: string) =>
    mocks.calls.find(([callName]) => callName === name)?.[2];

  it("적금 수정은 저장된 시작일을 바꾸지 않는다", async () => {
    const view = await setup(longSavings());
    await submitSavingsEdit(view);

    expect(updatePayload("updateSavingsAccount")).not.toHaveProperty("start_date");
  });

  it("고정지출 수정은 저장된 시작일을 바꾸지 않는다", async () => {
    const view = await setup({
      fixedRules: [{ ...fixedRule, start_date: "2023-01-25" }],
      fixedPayments: monthlyRows({ fixed_expense_rule_id: "rule-1" }, "2023-01-25", 40, 30000),
    });
    editTab(view.fixed());
    click(button(view.fixed(), "수정 저장"));
    await waitFor(() =>
      expect(mocks.calls.map(([name]) => name)).toContain("getFixedExpensePaymentsByRange"),
    );

    expect(updatePayload("updateFixedExpenseRule")).not.toHaveProperty("start_date");
  });

  it("시작 후 10년이 지난 만기 없는 적금도 조회된 첫 납입부터 10년치를 다시 만든다", async () => {
    const view = await setup({
      savingsAccounts: [openSavings("2010-01-15")],
      savingsPayments: monthlyRows(savingsOwner("account-1"), "2024-01-15", 48, 100000),
    });
    await submitSavingsEdit(view);

    const dates = createdDates("createSavingsPayments");
    expect([dates[0], dates.at(-1)]).toEqual(["2026-03-15", "2035-03-15"]);
  });

  it("시작 후 10년이 지났고 조회된 납입이 없어도 선택 월부터 10년치를 만든다", async () => {
    const view = await setup({
      fixedRules: [
        { ...fixedRule, start_date: "2010-01-25", end_date: null, has_no_end_date: true },
      ],
    });
    editTab(view.fixed());
    type(view.fixed().getByLabelText("지출 금액"), "30000");
    click(button(view.fixed(), "수정 저장"));
    await waitFor(() =>
      expect(mocks.calls.map(([name]) => name)).toContain("createFixedExpensePayments"),
    );

    const dates = createdDates("createFixedExpensePayments");
    expect([dates[0], dates.at(-1)]).toEqual(["2026-03-25", "2036-02-25"]);
    expect(mocks.alert).not.toHaveBeenCalled();
  });

  it("조회 범위 뒤에 시작하는 만기 없는 적금은 저장된 시작일부터 10년치를 만든다", async () => {
    const view = await setup({ savingsAccounts: [openSavings("2028-01-15")] });
    editTab(view.savings());
    type(view.savings().getByLabelText("납입 금액"), "100000");
    click(button(view.savings(), "수정 저장"));
    await waitFor(() =>
      expect(mocks.calls.map(([name]) => name)).toContain("createSavingsPayments"),
    );

    expect(createdDates("createSavingsPayments").at(-1)).toBe("2038-01-15");
  });
});
