import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HomeClient from "./HomeClient";
import { DEMO_DATA_VERSION_STORAGE_KEY, DEMO_EXPENSES_STORAGE_KEY } from "@/lib/demo";
import { encodeFixedExpenseMemo, encodeSavingsMemo } from "./utils";

// 적금·고정지출 카드의 입력 검증, 화면 상태, 실패 처리, 데모 저장을 고정하는 테스트.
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
const months = ["2026-02", "2026-03", "2026-04"];
const account = (id: string, name: string, extra: object = {}) => ({
  id,
  user_id: "user-1",
  name,
  monthly_amount: 100000,
  payment_day: 15,
  start_date: "2026-02-15",
  maturity_date: "2026-04-15",
  has_no_maturity: false,
  initial_amount: 500000,
  status: "active",
  created_at: createdAt,
  ...extra,
});
const rule = (id: string, name: string, extra: object = {}) => ({
  id,
  user_id: "user-1",
  name,
  amount: 30000,
  category: name,
  payment_day: 25,
  start_date: "2026-02-25",
  end_date: "2026-04-25",
  has_no_end_date: false,
  status: "active",
  created_at: createdAt,
  ...extra,
});
const rows = (ownerKey: string, ownerId: string, day: number, amount: number) =>
  months.map((month) => ({
    id: `${ownerId}-${month}`,
    user_id: "user-1",
    [ownerKey]: ownerId,
    amount,
    payment_date: `${month}-${day}`,
    status: "scheduled",
    paid_at: null,
    created_at: createdAt,
  }));
const savingsRows = (id = "account-1") => rows("savings_account_id", id, 15, 100000);
const fixedRows = (id = "rule-1") => rows("fixed_expense_rule_id", id, 25, 30000);
const storedSavings = () => ({
  savingsAccounts: [account("account-1", "여행 적금")],
  savingsPayments: savingsRows(),
});
const storedFixed = () => ({
  fixedRules: [rule("rule-1", "통신비")],
  fixedPayments: fixedRows(),
});

const savingsMeta = {
  id: "savings-legacy",
  name: "옛 적금",
  paymentDay: 15,
  maturityDate: "2026-04-15",
  initialAmount: 1000,
  hasNoMaturity: false,
};
const fixedMeta = {
  id: "fixed-legacy",
  name: "옛 요금",
  paymentDay: 25,
  endDate: "2026-04-25",
  hasNoEndDate: false,
};
const legacy = (
  id: string,
  date: string,
  entryType: "savings" | "expense",
  category: string,
  amount: number,
  memo: string,
) => ({
  id,
  user_id: "demo-user",
  amount,
  type: "expense" as const,
  entry_type: entryType,
  category,
  memo,
  date,
  created_at: createdAt,
});
const legacySavings = () =>
  months.map((month) =>
    legacy(`ls-${month}`, `${month}-15`, "savings", "📩저축", 100000, encodeSavingsMemo(savingsMeta)),
  );
const legacyFixed = () =>
  months.map((month) =>
    legacy(`lf-${month}`, `${month}-25`, "expense", "옛 요금", 30000, encodeFixedExpenseMemo(fixedMeta)),
  );

const waitForLoaded = () =>
  waitFor(() => expect(screen.queryByText("불러오는 중")).not.toBeInTheDocument());

const setup = async (data: Partial<typeof mocks.data> = {}) => {
  Object.assign(mocks.data, data);
  const { container } = render(<HomeClient />);
  await waitForLoaded();
  mocks.calls.length = 0;

  const scope = (selector: string) => within(container.querySelector<HTMLElement>(selector)!);
  return {
    savings: () => scope(".main-overview--savings"),
    fixed: () => scope(".main-overview--fix"),
    container,
  };
};

// 데모 모드는 저장소의 내역을 읽는다. 버전과 저축 1건을 넣어 기본 데이터 자동 추가를 막는다.
const demoSeed = legacy("seed", "2020-01-15", "savings", "📩저축", 1000, "지난 기록");
const setupDemo = async (expenses: unknown[] = []) => {
  mocks.appData.isDemoMode = true;
  window.localStorage.setItem(DEMO_DATA_VERSION_STORAGE_KEY, "3");
  window.localStorage.setItem(DEMO_EXPENSES_STORAGE_KEY, JSON.stringify([...expenses, demoSeed]));
  return setup();
};
const stored = () =>
  (JSON.parse(window.localStorage.getItem(DEMO_EXPENSES_STORAGE_KEY)!) as (typeof demoSeed)[])
    .filter((item) => item.id !== "seed");

type Scope = ReturnType<typeof within>;
const type = (element: HTMLElement, value: string) =>
  fireEvent.change(element, { target: { value } });
const click = (element: HTMLElement) => fireEvent.click(element);
const button = (scope: Scope, name: string) => scope.getByRole("button", { name });
const tab = (scope: Scope, name: "추가" | "수정") => click(scope.getByRole("tab", { name }));
const input = (scope: Scope, label: string | RegExp) =>
  scope.getByLabelText(label) as HTMLInputElement;
const dateInput = (scope: Scope, label: string) =>
  scope.getByLabelText(label, { selector: "input[type=date]" }) as HTMLInputElement;
const flush = () => act(async () => {});
const names = () => mocks.calls.map(([name]) => name);
const header = () => screen.getByRole("button", { name: /, 20\d\d$/ }).textContent;
const togglePause = (card: Scope, menu: string, item: RegExp) => {
  click(button(card, menu));
  click(card.getByRole("menuitem", { name: item }));
};
const deferred = (name: string) => {
  let resolve: () => void = () => undefined;
  mocks.pending.set(name, new Promise<void>((done) => (resolve = done)));
  return () => act(async () => resolve());
};

const savingsForm = (card: Scope) => ({
  amount: input(card, "납입 금액"),
  day: input(card, /^납입일/),
  date: dateInput(card, "만기일"),
  current: input(card, "현재 금액"),
  name: input(card, "적금 이름"),
});
const fixedForm = (card: Scope) => ({
  amount: input(card, "지출 금액"),
  day: input(card, /^지출일/),
  date: dateInput(card, "종료일"),
  name: card.getByPlaceholderText("지출명") as HTMLInputElement,
});
const values = (form: Record<string, HTMLInputElement>) =>
  Object.values(form).map((element) => element.value);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-10T09:00:00"));
  mocks.confirm.mockResolvedValue(true);
  mocks.alert.mockClear();
  mocks.confirm.mockClear();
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

const kinds = [
  {
    kind: "적금",
    card: ".main-overview--savings",
    form: savingsForm,
    submit: "적금 추가",
    messages: [
      "납입 금액을 입력해주세요.",
      "만기일을 선택해주세요.",
      "적금 이름을 입력해주세요.",
      "만기일은 첫 납입월 이후로 선택해주세요.",
      "추가할 납입 내역이 없습니다.",
    ],
    menu: "적금 메뉴 열기",
    noDate: "만기일 없음",
    empty: "등록된 적금이 없습니다.",
  },
  {
    kind: "고정지출",
    card: ".main-overview--fix",
    form: fixedForm,
    submit: "고정지출 추가",
    messages: [
      "지출 금액을 입력해주세요.",
      "지출기한을 선택해주세요.",
      "지출 이름을 입력해주세요.",
      "지출기한은 첫 지출월 이후로 선택해주세요.",
      "추가할 고정지출 내역이 없습니다.",
    ],
    menu: "고정지출 메뉴 열기",
    noDate: "종료일 설정 안함",
    empty: "등록된 고정지출이 없습니다.",
  },
];

describe.each(kinds)("HomeClient $kind 입력 검증", ({ card, form, submit, messages, empty }) => {
  it("금액, 날짜, 이름, 시작월, 납입 내역 순서로 알리고 저장하지 않는다", async () => {
    const view = await setup();
    const scope = within(view.container.querySelector<HTMLElement>(card)!);
    const fields = form(scope);
    const save = () => click(button(scope, submit));
    expect(scope.getByText(empty)).toBeInTheDocument();

    type(fields.date, "");
    save();
    type(fields.amount, "0");
    save();
    type(fields.amount, "1000");
    save();
    type(fields.date, "2026-03-09");
    type(fields.name, "   ");
    save();
    type(fields.name, "이름");
    save();
    type(fields.day, "15");
    type(fields.date, "2026-03-12");
    save();
    await flush();

    const [amount, date, name, start, none] = messages;
    expect(mocks.alert.mock.calls.map(([message]) => message)).toEqual([
      amount, amount, date, name, start, none,
    ]);
    expect(mocks.calls).toEqual([]);
    expect(fields.name.value).toBe("이름");
  });
});

describe("HomeClient 만기·종료일 없음과 말일 보정", () => {
  const dates = (name: string) =>
    (mocks.calls.find(([call]) => call === name)![1] as { payment_date: string }[]).map(
      (row) => row.payment_date,
    );

  it("적금은 날짜 칸을 끄고 10년치를 null 만기로 만든다", async () => {
    const view = await setup();
    const fields = savingsForm(view.savings());
    click(view.savings().getByRole("checkbox", { name: "만기일 없음" }));
    expect(fields.date).toBeDisabled();
    type(fields.amount, "1000");
    type(fields.day, "15");
    type(fields.name, "무기한");
    click(button(view.savings(), "적금 추가"));
    await waitFor(() => expect(names()).toContain("createSavingsPayments"));

    expect(mocks.calls[0][1]).toMatchObject({ maturity_date: null, has_no_maturity: true, initial_amount: 0 });
    const made = dates("createSavingsPayments");
    expect([made.length, made[0], made.at(-1)]).toEqual([120, "2026-03-15", "2036-02-15"]);
  });

  it("고정지출은 날짜 칸을 끄고 10년치를 null 종료일로 만든다", async () => {
    const view = await setup();
    const fields = fixedForm(view.fixed());
    click(view.fixed().getByRole("checkbox", { name: "종료일 설정 안함" }));
    expect(fields.date).toBeDisabled();
    type(fields.amount, "1000");
    type(fields.day, "25");
    type(fields.name, "무기한");
    click(button(view.fixed(), "고정지출 추가"));
    await waitFor(() => expect(names()).toContain("createFixedExpensePayments"));

    expect(mocks.calls[0][1]).toMatchObject({ end_date: null, has_no_end_date: true });
    const made = dates("createFixedExpensePayments");
    expect([made.length, made[0], made.at(-1)]).toEqual([120, "2026-03-25", "2036-02-25"]);
  });

  it.each(["적금", "고정지출"])("%s 31일은 짧은 달의 말일로 만든다", async (kind) => {
    const view = await setup();
    const isSavings = kind === "적금";
    const card = isSavings ? view.savings() : view.fixed();
    const fields = isSavings ? savingsForm(card) : fixedForm(card);
    type(fields.amount, "1000");
    type(fields.day, "31");
    type(fields.date, "2026-05-31");
    type(fields.name, "말일");
    click(button(card, `${kind} 추가`));
    const call = isSavings ? "createSavingsPayments" : "createFixedExpensePayments";
    await waitFor(() => expect(names()).toContain(call));

    expect(dates(call)).toEqual(["2026-03-31", "2026-04-30", "2026-05-31"]);
  });

  it.each(["적금", "고정지출"])("%s 수정에서 이번 달 부터를 끄면 알리고 다음 달부터 바꾼다", async (kind) => {
    const view = await setup({ ...storedSavings(), ...storedFixed() });
    const isSavings = kind === "적금";
    const card = isSavings ? view.savings() : view.fixed();
    tab(card, "수정");
    click(card.getByRole("checkbox", { name: "이번 달 부터 변경" }));
    expect(mocks.alert.mock.calls).toEqual([["3월이 아닌 4월 부터 납입금액이 변경됩니다."]]);
    click(button(card, "수정 저장"));
    const call = isSavings ? "createSavingsPayments" : "createFixedExpensePayments";
    await waitFor(() => expect(names()).toContain(call));

    expect(mocks.calls.find(([name]) => String(name).startsWith("cancelFuture"))![2]).toBe("2026-04-01");
    expect(dates(call)[0]).toBe(isSavings ? "2026-04-15" : "2026-04-25");
    // 저장 뒤에는 첫 납입일로 선택일을 옮긴다.
    await waitFor(() => expect(header()).toContain("Apr"));
  });
});

describe("HomeClient 수정 모드의 선택과 초기화", () => {
  const second = () => ({
    savingsAccounts: [
      account("account-1", "여행 적금"),
      account("account-2", "비상 적금", {
        monthly_amount: 200000,
        maturity_date: null,
        has_no_maturity: true,
        initial_amount: 0,
      }),
    ],
    savingsPayments: [...savingsRows(), ...savingsRows("account-2").map((row) => ({ ...row, amount: 200000 }))],
    fixedRules: [
      rule("rule-1", "통신비"),
      rule("rule-2", "월세", { payment_day: 28, end_date: null, has_no_end_date: true, amount: 500000 }),
    ],
    fixedPayments: [...fixedRows(), ...fixedRows("rule-2").map((row) => ({ ...row, amount: 500000 }))],
  });

  it("적금: 첫 항목을 채우고 다른 항목을 고르면 바뀌며, 추가로 돌아가면 초기화한다", async () => {
    const view = await setup(second());
    tab(view.savings(), "수정");
    const select = input(view.savings(), "수정할 적금");
    const fields = savingsForm(view.savings());
    expect(select.value).toBe("account-1");
    expect(values(fields)).toEqual(["100,000", "15", "2026-04-15", "500,000", "여행 적금"]);

    type(select, "account-2");
    expect(values(fields)).toEqual(["200,000", "15", "2026-04-15", "0", "비상 적금"]);
    expect(view.savings().getByRole("checkbox", { name: "만기일 없음" })).toBeChecked();

    tab(view.savings(), "추가");
    expect(values(savingsForm(view.savings()))).toEqual(["", "1", "2026-03-10", "", ""]);
    expect(view.savings().getByRole("checkbox", { name: "만기일 없음" })).not.toBeChecked();
    // 다시 수정으로 가면 첫 항목부터 시작한다.
    tab(view.savings(), "수정");
    expect(input(view.savings(), "수정할 적금").value).toBe("account-1");
  });

  it("고정지출: 첫 항목을 채우고 다른 항목을 고르면 바뀌며, 추가로 돌아가면 초기화한다", async () => {
    const view = await setup(second());
    tab(view.fixed(), "수정");
    const select = input(view.fixed(), "수정할 고정지출");
    const fields = fixedForm(view.fixed());
    expect(select.value).toBe("rule-1");
    expect(values(fields)).toEqual(["30,000", "25", "2026-04-25", "통신비"]);

    type(select, "rule-2");
    expect(values(fields)).toEqual(["500,000", "28", "2026-04-25", "월세"]);
    expect(view.fixed().getByRole("checkbox", { name: "종료일 설정 안함" })).toBeChecked();

    tab(view.fixed(), "추가");
    expect(values(fixedForm(view.fixed()))).toEqual(["", "1", "2026-03-10", ""]);
    tab(view.fixed(), "수정");
    expect(input(view.fixed(), "수정할 고정지출").value).toBe("rule-1");
  });

  it("적금: 선택 항목이 사라지면 첫 항목, 모두 사라지면 추가 모드로 돌아간다", async () => {
    const view = await setup(second());
    tab(view.savings(), "수정");
    type(input(view.savings(), "수정할 적금"), "account-2");
    mocks.data.savingsAccounts = [account("account-1", "여행 적금")];
    click(view.savings().getAllByRole("button", { name: "적금 메뉴 열기" })[0]);
    click(view.savings().getByRole("menuitem", { name: "이번 달 일시정지" }));
    await waitFor(() => expect(savingsForm(view.savings()).name.value).toBe("여행 적금"));
    expect(input(view.savings(), "수정할 적금").value).toBe("account-1");

    mocks.data.savingsAccounts = [];
    togglePause(view.savings(), "적금 메뉴 열기", /^이번 달 일시정지$/);
    await waitFor(() => expect(view.savings().queryByRole("tab", { name: "수정" })).not.toBeInTheDocument());
    await waitFor(() => expect(values(savingsForm(view.savings()))).toEqual(["", "1", "2026-03-10", "", ""]));
  });

  it("고정지출: 선택 항목이 사라지면 첫 항목, 모두 사라지면 추가 모드로 돌아간다", async () => {
    const view = await setup(second());
    tab(view.fixed(), "수정");
    type(input(view.fixed(), "수정할 고정지출"), "rule-2");
    mocks.data.fixedRules = [rule("rule-1", "통신비")];
    click(view.fixed().getAllByRole("button", { name: "고정지출 메뉴 열기" })[0]);
    click(view.fixed().getByRole("menuitem", { name: "이번 달 일시정지" }));
    await waitFor(() => expect(fixedForm(view.fixed()).name.value).toBe("통신비"));

    mocks.data.fixedRules = [];
    togglePause(view.fixed(), "고정지출 메뉴 열기", /^이번 달 일시정지$/);
    await waitFor(() => expect(view.fixed().queryByRole("tab", { name: "수정" })).not.toBeInTheDocument());
    await waitFor(() => expect(values(fixedForm(view.fixed()))).toEqual(["", "1", "2026-03-10", ""]));
  });

  it.each(["적금", "고정지출"])("%s: 달을 바꿔도 추가 입력은 남고, 수정 입력은 저장값으로 다시 채운다", async (kind) => {
    const view = await setup(second());
    const isSavings = kind === "적금";
    const card = () => (isSavings ? view.savings() : view.fixed());
    const form = () => (isSavings ? savingsForm(card()) : fixedForm(card()));
    type(form().amount, "7000");
    type(form().name, "입력 중");
    click(screen.getByRole("button", { name: "다음 달" }));
    await waitForLoaded();
    expect([form().amount.value, form().name.value, form().date.value]).toEqual(["7,000", "입력 중", "2026-03-10"]);

    tab(card(), "수정");
    const saved = form().amount.value;
    type(form().amount, "7000");
    click(screen.getByRole("button", { name: "다음 달" }));
    await waitForLoaded();
    expect(card().getByRole("tab", { name: "수정" })).toHaveAttribute("aria-selected", "true");
    expect(form().amount.value).toBe(saved);
    // 추가로 돌아가면 그때의 선택일이 기본 날짜가 된다.
    tab(card(), "추가");
    expect(form().date.value).toBe("2026-05-01");
  });

  it("조회 실패로 본문이 사라졌다가 돌아와도 추가 입력과 열린 메뉴가 남는다", async () => {
    const view = await setup(second());
    type(savingsForm(view.savings()).name, "적금 입력");
    type(fixedForm(view.fixed()).name, "지출 입력");
    click(view.savings().getAllByRole("button", { name: "적금 메뉴 열기" })[0]);
    mocks.failures.set("getExpensesByRange", new Error("x"));
    click(screen.getByRole("button", { name: "다음 달" }));
    await waitForLoaded();
    expect(view.container.querySelector(".main-overview--savings")).not.toBeInTheDocument();

    mocks.failures.clear();
    click(screen.getByRole("button", { name: "다시 시도" }));
    await waitForLoaded();
    expect(savingsForm(view.savings()).name.value).toBe("적금 입력");
    expect(fixedForm(view.fixed()).name.value).toBe("지출 입력");
    expect(view.savings().getByRole("menuitem")).toBeInTheDocument();
  });
});

describe("HomeClient 저장 중 상태와 단계별 실패", () => {
  const fill = (kind: string, card: Scope) => {
    const fields = kind === "적금" ? savingsForm(card) : fixedForm(card);
    type(fields.amount, "1000");
    type(fields.day, "28");
    type(fields.date, "2026-04-30");
    type(fields.name, "이름");
    return fields;
  };

  it.each([
    ["적금", "createSavingsAccount"],
    ["고정지출", "createFixedExpenseRule"],
  ])("%s 저장 중에는 버튼을 막고, 성공하면 첫 납입일로 옮기고 비운다", async (kind, api) => {
    const view = await setup();
    const card = kind === "적금" ? view.savings() : view.fixed();
    const fields = fill(kind, card);
    const release = deferred(api);
    click(button(card, `${kind} 추가`));
    expect(button(card, "저장 중...")).toBeDisabled();
    await release();

    await waitFor(() => expect(button(card, `${kind} 추가`)).toBeEnabled());
    expect(header()).toBe("Mar 28, 2026");
    // 초기화한 날짜는 저장을 누른 시점의 선택일이다.
    expect([fields.amount.value, fields.name.value, fields.date.value]).toEqual(["", "", "2026-03-10"]);
  });

  it.each([
    ["적금", "createSavingsPayments", ["createSavingsAccount", "createSavingsPayments"]],
    ["적금", "getSavingsAccounts", ["createSavingsAccount", "createSavingsPayments", "getSavingsAccounts"]],
    ["고정지출", "createFixedExpensePayments", ["createFixedExpenseRule", "createFixedExpensePayments"]],
    ["고정지출", "getFixedExpenseRules", ["createFixedExpenseRule", "createFixedExpensePayments", "getFixedExpenseRules"]],
  ])("%s 추가 중 %s 실패는 입력을 남기고 버튼을 되돌린다", async (kind, api, expected) => {
    const view = await setup();
    const card = kind === "적금" ? view.savings() : view.fixed();
    const fields = fill(kind, card);
    mocks.failures.set(api, new Error("실패"));
    click(button(card, `${kind} 추가`));

    await waitFor(() => expect(mocks.alert).toHaveBeenCalledWith("실패"));
    expect(names().slice(0, expected.length)).toEqual(expected);
    expect(button(card, `${kind} 추가`)).toBeEnabled();
    expect([fields.amount.value, fields.name.value]).toEqual(["1,000", "이름"]);
    expect(header()).toBe("Mar 10, 2026");
  });

  it.each([
    ["적금", "updateSavingsAccount"],
    ["적금", "createSavingsPayments"],
    ["고정지출", "updateFixedExpenseRule"],
    ["고정지출", "cancelFutureFixedExpensePayments"],
    ["고정지출", "createFixedExpensePayments"],
  ])("%s 수정 중 %s 실패는 수정 입력을 남긴다", async (kind, api) => {
    const view = await setup({ ...storedSavings(), ...storedFixed() });
    const card = kind === "적금" ? view.savings() : view.fixed();
    tab(card, "수정");
    const fields = kind === "적금" ? savingsForm(card) : fixedForm(card);
    type(fields.amount, "7000");
    mocks.failures.set(api, new Error("실패"));
    click(button(card, "수정 저장"));

    await waitFor(() => expect(mocks.alert).toHaveBeenCalledWith("실패"));
    expect(names().at(-1)).toBe(api);
    expect(button(card, "수정 저장")).toBeEnabled();
    expect(fields.amount.value).toBe("7,000");
  });

  it.each([
    ["적금", "deleteSavingsAccount", "적금 삭제 중 오류가 발생했습니다.", "선택한 적금과 예정 납입 내역을 모두 삭제할까요?"],
    ["고정지출", "deleteFixedExpenseRule", "고정지출 삭제 중 오류가 발생했습니다.", "선택한 고정지출과 예정 지출 내역을 모두 삭제할까요?"],
  ])("%s 삭제는 취소하면 호출하지 않고, 처리 중에는 막으며, 실패하면 알린다", async (kind, api, message, question) => {
    const view = await setup({ ...storedSavings(), ...storedFixed() });
    const card = kind === "적금" ? view.savings() : view.fixed();
    tab(card, "수정");
    mocks.confirm.mockResolvedValueOnce(false);
    click(button(card, "삭제"));
    await flush();
    expect(mocks.confirm).toHaveBeenLastCalledWith(question);
    expect(mocks.calls).toEqual([]);

    mocks.failures.set(api, "x");
    const release = deferred(api);
    click(button(card, "삭제"));
    await flush();
    expect(button(card, "삭제 중...")).toBeDisabled();
    expect(button(card, "수정 저장")).toBeDisabled();
    await release();

    await waitFor(() => expect(mocks.alert).toHaveBeenCalledWith(message));
    expect(button(card, "삭제")).toBeEnabled();
    expect(card.getByRole("tab", { name: "수정" })).toHaveAttribute("aria-selected", "true");
  });

  it.each([
    ["적금", () => ({ expenses: legacySavings() })],
    ["고정지출", () => ({ expenses: legacyFixed() })],
  ])("메모 방식 %s 삭제가 실패하면 목록을 남긴다", async (kind, data) => {
    const view = await setup(data());
    const card = kind === "적금" ? view.savings() : view.fixed();
    tab(card, "수정");
    mocks.failures.set("deleteExpenses", new Error("실패"));
    click(button(card, "삭제"));

    await waitFor(() => expect(mocks.alert).toHaveBeenCalledWith("실패"));
    expect(card.getAllByRole("row")).toHaveLength(2);
  });
});

describe("HomeClient 만기 처리 모달과 메뉴", () => {
  it("모달 문구를 보여주고 취소하면 아무것도 하지 않는다", async () => {
    const view = await setup(storedSavings());
    click(button(view.savings(), "만기 처리"));
    const dialog = screen.getByRole("dialog", { name: "적금 만기 처리" });
    expect(dialog).toHaveTextContent("여행 적금의 3월 납입을 저축 금액에 포함할까요?");
    expect(view.container.querySelector("main")).not.toContainElement(dialog);
    click(within(dialog).getByRole("button", { name: "취소" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await flush();
    expect(mocks.calls).toEqual([]);
  });

  it("처리 중에는 만기 버튼을 막고 실패하면 알린다", async () => {
    const view = await setup(storedSavings());
    mocks.failures.set("updateSavingsAccount", "x");
    const release = deferred("updateSavingsAccount");
    click(button(view.savings(), "만기 처리"));
    click(within(screen.getByRole("dialog")).getByRole("button", { name: "납입함" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(button(view.savings(), "만기 처리")).toBeDisabled();
    await release();

    await waitFor(() => expect(mocks.alert).toHaveBeenCalledWith("만기 처리 중 오류가 발생했습니다."));
    expect(names()).toEqual(["updateSavingsAccount"]);
    expect(button(view.savings(), "만기 처리")).toBeEnabled();
  });

  it("완료된 계좌는 만기 월 납입 수정, 종료 월 고정지출은 종료됨을 보여준다", async () => {
    const view = await setup({
      savingsAccounts: [account("account-1", "여행 적금", { status: "completed" })],
      savingsPayments: savingsRows().map((row) => ({ ...row, status: "cancelled" })),
      fixedRules: [rule("rule-1", "통신비", { end_date: "2026-03-25" })],
      fixedPayments: fixedRows().map((row) => ({ ...row, status: "cancelled" })),
    });

    expect(button(view.savings(), "만기 월 납입 수정")).toBeInTheDocument();
    expect(view.savings().getByText("일시정지")).toBeInTheDocument();
    expect(button(view.fixed(), "종료됨")).toBeDisabled();
    expect(view.fixed().getByText("일시정지")).toBeInTheDocument();
  });

  it.each(kinds)("$kind 메뉴는 열고 닫으며 한 번에 하나만 열린다", async ({ card, menu }) => {
    const view = await setup({
      savingsAccounts: [account("account-1", "가"), account("account-2", "나")],
      savingsPayments: [...savingsRows(), ...savingsRows("account-2")],
      fixedRules: [rule("rule-1", "가"), rule("rule-2", "나")],
      fixedPayments: [...fixedRows(), ...fixedRows("rule-2")],
    });
    const scope = within(view.container.querySelector<HTMLElement>(card)!);
    const [first, second] = scope.getAllByRole("button", { name: menu });
    click(first);
    expect(first).toHaveAttribute("aria-expanded", "true");
    click(second);
    expect(first).toHaveAttribute("aria-expanded", "false");
    expect(scope.getAllByRole("menu")).toHaveLength(1);
    click(second);
    expect(scope.queryByRole("menu")).not.toBeInTheDocument();

    // 확인을 취소하면 메뉴는 그대로 열려 있다.
    mocks.confirm.mockResolvedValueOnce(false);
    click(first);
    click(scope.getByRole("menuitem"));
    await flush();
    expect(scope.getByRole("menu")).toBeInTheDocument();
    expect(mocks.calls).toEqual([]);
  });

  it.each([
    ["적금", "updateSavingsPayments", "적금 메뉴 열기"],
    ["고정지출", "updateFixedExpensePayments", "고정지출 메뉴 열기"],
  ])("%s 일시정지 처리 중에는 메뉴를 닫고 메뉴 버튼을 막는다", async (kind, api, menu) => {
    const view = await setup({ ...storedSavings(), ...storedFixed() });
    const card = kind === "적금" ? view.savings() : view.fixed();
    const release = deferred(api);
    togglePause(card, menu, /^이번 달 일시정지$/);
    await flush();
    expect(card.queryByRole("menu")).not.toBeInTheDocument();
    expect(button(card, menu)).toBeDisabled();
    await release();
    await waitFor(() => expect(button(card, menu)).toBeEnabled());
  });
});

describe("HomeClient 데모 모드 저장 내용", () => {
  const row = (items: ReturnType<typeof stored>) =>
    items.map((item) => [item.date, item.amount, item.category, item.memo]);
  const now = () => new Date("2026-03-10T09:00:00").getTime();
  const paused = (memo: string, name: string) =>
    `${name} [[recurring-paused]] ${memo.replace(`${name} `, "")}`;

  it("적금 추가와 수정", async () => {
    const view = await setupDemo();
    const fields = savingsForm(view.savings());
    type(fields.amount, "1000");
    type(fields.day, "15");
    type(fields.date, "2026-04-15");
    type(fields.name, "새 적금");
    click(button(view.savings(), "적금 추가"));
    await flush();

    const meta = {
      id: `savings-${now()}`, name: "새 적금", paymentDay: 15,
      maturityDate: "2026-04-15", initialAmount: 0, hasNoMaturity: false,
    };
    const memo = encodeSavingsMemo(meta);
    expect(stored().map((item) => item.id)).toEqual([0, 1].map((i) => `demo-${meta.id}-${i}-${now()}`));
    expect(row(stored())).toEqual(["2026-03-15", "2026-04-15"].map((d) => [d, 1000, "📩저축", memo]));

    tab(view.savings(), "수정");
    type(savingsForm(view.savings()).amount, "2000");
    click(button(view.savings(), "수정 저장"));
    await flush();
    expect(row(stored())).toEqual(["2026-03-15", "2026-04-15"].map((d) => [d, 2000, "📩저축", memo]));
    expect(mocks.calls).toEqual([]);
  });

  it("고정지출 추가와 수정", async () => {
    const view = await setupDemo(legacyFixed());
    tab(view.fixed(), "수정");
    type(fixedForm(view.fixed()).amount, "40000");
    type(fixedForm(view.fixed()).name, "새 이름");
    click(button(view.fixed(), "수정 저장"));
    await flush();

    const memo = encodeFixedExpenseMemo({ ...fixedMeta, name: "새 이름" });
    expect(row(stored())).toEqual([
      ["2026-03-25", 40000, "새 이름", memo],
      ["2026-04-25", 40000, "새 이름", memo],
      ["2026-02-25", 30000, "새 이름", memo],
    ]);
  });

  it.each([
    ["적금", legacySavings, "옛 적금", "적금 메뉴 열기"],
    ["고정지출", legacyFixed, "옛 요금", "고정지출 메뉴 열기"],
  ])("%s 일시정지와 삭제", async (kind, data, name, menu) => {
    const view = await setupDemo(data());
    const card = kind === "적금" ? view.savings() : view.fixed();
    togglePause(card, menu, /^이번 달 일시정지$/);
    await flush();
    const original = data()[1].memo;
    expect(stored().map((item) => item.memo)).toEqual([original, paused(original, name), original]);

    tab(card, "수정");
    click(button(card, "삭제"));
    await flush();
    expect(stored()).toEqual([]);
    expect(mocks.calls).toEqual([]);
  });

  it.each([
    ["납입함", "2026-03-15", ["2026-02-15", "2026-03-15"]],
    ["납입 안 함", "2026-02-15", ["2026-02-15"]],
  ])("적금 만기 처리(%s)", async (label, maturityDate, dates) => {
    const view = await setupDemo(legacySavings());
    click(button(view.savings(), "만기 처리"));
    click(within(screen.getByRole("dialog")).getByRole("button", { name: label }));
    await flush();

    const memo = encodeSavingsMemo({ ...savingsMeta, maturityDate });
    expect(row(stored())).toEqual(dates.map((d) => [d, 100000, "📩저축", memo]));
  });

  it("고정지출 종료", async () => {
    const view = await setupDemo(legacyFixed());
    click(button(view.fixed(), "종료"));
    await flush();

    const memo = encodeFixedExpenseMemo({ ...fixedMeta, endDate: "2026-03-25" });
    expect(row(stored())).toEqual(["2026-02-25", "2026-03-25"].map((d) => [d, 30000, "옛 요금", memo]));
    expect(button(view.fixed(), "종료됨")).toBeDisabled();
  });
});
