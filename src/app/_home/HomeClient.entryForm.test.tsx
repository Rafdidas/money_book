import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_EXPENSES_STORAGE_KEY } from "@/lib/demo";
import HomeClient from "./HomeClient";

// 내역 추가/수정 카드의 화면 동작과 저장·삭제 흐름을 고정하는 테스트.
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
    categoryState: {
      categories: [] as unknown[],
      isLoading: false,
      loadError: "",
      mutationError: "",
      busyKey: "",
      reload: vi.fn(),
      addCategory: vi.fn(),
      renameCategory: vi.fn(),
      deleteCategory: vi.fn(),
      toggleFavorite: vi.fn(),
      recordUsedCategory: vi.fn(),
    },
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

const hiddenMeta = "[[savings:broken]]";
const food = entry("food", "2026-03-10", "🍚식비", 3000, `점심 ${hiddenMeta}`);
const bus = entry("bus", "2026-03-05", "🚗교통비", 1000, "버스");
const gift = entry("gift", "2026-03-15", "병원비", 9000, "");
const pay = entry("pay", "2026-03-01", "💵월급", 50000, "급여", "income");
const allEntries = [food, bus, gift, pay];

const customCategory = (id: string, type: string, name: string, lastUsedAt: string) => ({
  id,
  type,
  name,
  lastUsedAt,
  isFavorite: false,
});
const hospital = customCategory("c1", "expense", "병원", "2026-03-02T00:00:00.000Z");
const present = customCategory("c2", "expense", "선물", "2026-03-01T00:00:00.000Z");
const allowance = customCategory("c3", "income", "용돈벌이", "2026-03-01T00:00:00.000Z");

const waitForLoaded = () =>
  waitFor(() => expect(screen.queryByText("불러오는 중")).not.toBeInTheDocument());

const setup = async (expenses: unknown[] = allEntries, { strict = false } = {}) => {
  mocks.results.set("getExpensesByRange", () => expenses);
  const { container } = render(<HomeClient />, strict ? { wrapper: StrictMode } : undefined);
  await waitForLoaded();
  mocks.calls.length = 0;

  const get = <T extends Element = HTMLElement>(selector: string) =>
    container.querySelector(selector) as T;
  const form = () => within(get(".main-overview--form-card"));
  const calendar = () => within(get(".main-overview--calendar-card"));
  const field = (label: string) => form().getByLabelText(label) as HTMLInputElement;
  return {
    container,
    get,
    form,
    calendar,
    field,
    tab: (name: string) => form().getByRole("tab", { name }),
    button: (name: string) => form().getByRole("button", { name }) as HTMLButtonElement,
    list: () => field("이번 달 수정할 직접 입력 내역"),
    category: () => field("카테고리"),
    amount: () => field("금액"),
    memo: () => field("메모"),
    date: () => get<HTMLInputElement>(".main-overview--form-card input[type=date]"),
    custom: () => get<HTMLInputElement>("#inline-custom-category"),
    day: (date: number) =>
      [...container.querySelectorAll<HTMLElement>(".main-overview--day:not(.is-muted)")].find(
        (tile) => tile.querySelector(".day-unit")?.textContent === String(date),
      )!,
  };
};

type View = Awaited<ReturnType<typeof setup>>;

// 저장하지 않은 수정 입력. 저장된 food 값과 모든 칸이 다르다.
const typeDraft = (view: View) => {
  change(view.field("대카테고리 변경"), "income");
  change(view.category(), "__custom__");
  change(view.custom(), "용돈");
  change(view.amount(), "7777");
  change(view.memo(), "입력 중");
  change(view.date(), "2026-03-20");
};
const expectDraft = (view: View) => {
  expect(view.list()).toHaveValue("food");
  expect(view.field("대카테고리 변경")).toHaveValue("income");
  expect(view.category()).toHaveValue("__custom__");
  expect(view.custom()).toHaveValue("용돈");
  expect(view.amount()).toHaveValue("7,777");
  expect(view.memo()).toHaveValue("입력 중");
  expect(view.date()).toHaveValue("2026-03-20");
};
const expectStoredFood = (view: View) => {
  expect(view.list()).toHaveValue("food");
  expect(view.field("대카테고리 변경")).toHaveValue("expense");
  expect(view.category()).toHaveValue("🍚식비");
  expect(view.amount()).toHaveValue("3,000");
  expect(view.memo()).toHaveValue("점심");
  expect(view.date()).toHaveValue("2026-03-10");
};

const click = (element: Element) => fireEvent.click(element);
const change = (element: Element, value: string) =>
  fireEvent.change(element, { target: { value } });
const submit = async (view: View, name = "내역 추가") => {
  await act(async () => void click(view.button(name)));
};
const remove = async (view: View) => {
  await act(async () => void click(view.button("삭제")));
};
const openManager = (view: View) => click(view.button("카테고리 관리"));
const manager = () => within(document.querySelector<HTMLElement>(".category-manager")!);
const expectSelectedTab = (view: View, name: string) =>
  expect(view.tab(name)).toHaveAttribute("aria-selected", "true");
const stored = () =>
  JSON.parse(window.localStorage.getItem(DEMO_EXPENSES_STORAGE_KEY)!) as Record<string, unknown>[];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-10T09:00:00"));
  mocks.calls.length = 0;
  mocks.results.clear();
  mocks.alert.mockReset();
  mocks.toast.mockReset();
  mocks.confirm.mockReset().mockResolvedValue(true);
  mocks.categoryState.categories = [];
  mocks.categoryState.recordUsedCategory.mockReset().mockResolvedValue(undefined);
  mocks.categoryState.deleteCategory.mockReset().mockResolvedValue(true);
  mocks.appData.isDemoMode = false;
  window.localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("HomeClient 내역 추가", () => {
  it("종류를 바꾸면 카테고리 기본값과 투자 안내, 직접 입력이 초기화된다", async () => {
    const view = await setup();
    change(view.amount(), "1234");
    change(view.memo(), "메모");
    change(view.category(), "__custom__");
    change(view.custom(), "병원");

    for (const [tab, category] of [
      ["수입", "💵월급"],
      ["저축", "📩저축"],
      ["투자", "📈주식"],
      ["지출", "🍚식비"],
    ]) {
      click(view.tab(tab));
      expectSelectedTab(view, tab);
      expect(view.category()).toHaveValue(category);
      expect(view.custom()).not.toBeInTheDocument();
      expect(view.get(".invest-noti") !== null).toBe(tab === "투자");
    }

    change(view.category(), "__custom__");
    expect(view.custom()).toHaveValue("");
    expect(view.amount()).toHaveValue("1,234");
    expect(view.memo()).toHaveValue("메모");
  });

  it("금액, 카테고리 순으로 확인하고 저장하지 않는다", async () => {
    const view = await setup();
    change(view.category(), "__custom__");
    change(view.custom(), "   ");

    await submit(view);
    expect(mocks.alert.mock.calls).toEqual([["금액을 입력해주세요."]]);

    change(view.amount(), "0");
    await submit(view);
    expect(mocks.alert).toHaveBeenLastCalledWith("금액을 입력해주세요.");

    change(view.amount(), "100");
    await submit(view);
    expect(mocks.alert).toHaveBeenLastCalledWith("카테고리를 선택하거나 입력해주세요.");
    expect(mocks.calls).toEqual([]);
  });

  it("성공하면 입력을 초기화하고 저장한 날짜를 선택한 뒤 알린다", async () => {
    mocks.results.set("createExpense", () => [
      entry("new", "2026-03-20", "💵월급", 12000, "저녁", "income"),
    ]);
    const view = await setup();
    click(view.tab("수입"));
    change(view.amount(), "12000");
    change(view.memo(), "  저녁  ");
    change(view.date(), "2026-03-20");

    await submit(view);

    expect(mocks.calls).toEqual([
      [
        "createExpense",
        {
          amount: 12000,
          category: "💵월급",
          memo: "저녁",
          date: "2026-03-20",
          type: "income",
          entry_type: "income",
        },
      ],
    ]);
    expect(view.amount()).toHaveValue("");
    expect(view.memo()).toHaveValue("");
    expect(view.date()).toHaveValue("2026-03-20");
    expect(view.category()).toHaveValue("🍚식비");
    expectSelectedTab(view, "지출");
    expect(view.calendar().getByRole("heading")).toHaveTextContent("2026.03.20 현황");
    expect(view.calendar().getByText("1건")).toBeInTheDocument();
    expect(mocks.toast).toHaveBeenCalledWith("내역을 추가했습니다.", { tone: "success" });
    expect(mocks.categoryState.recordUsedCategory).not.toHaveBeenCalled();
    expect(mocks.alert).not.toHaveBeenCalled();
  });

  it.each([
    ["Error", new Error("저장 실패 원인"), "저장 실패 원인"],
    ["Error가 아닌 값", "문자열", "저장 중 오류가 발생했습니다."],
  ])("%s로 실패하면 알리고 입력값을 남긴다", async (_label, thrown, message) => {
    mocks.results.set("createExpense", () => {
      throw thrown;
    });
    const view = await setup();
    click(view.tab("투자"));
    change(view.amount(), "500");
    change(view.memo(), "메모");
    change(view.date(), "2026-03-20");

    await submit(view);

    expect(mocks.alert).toHaveBeenCalledWith(message);
    expect(view.amount()).toHaveValue("500");
    expect(view.memo()).toHaveValue("메모");
    expect(view.date()).toHaveValue("2026-03-20");
    expectSelectedTab(view, "투자");
    expect(view.calendar().getByRole("heading")).toHaveTextContent("2026.03.10 현황");
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(view.button("내역 추가")).toBeEnabled();
  });

  it("저장 중에는 버튼이 비활성화된다", async () => {
    let resolve: (value: unknown[]) => void = () => undefined;
    mocks.results.set("createExpense", () => new Promise((done) => (resolve = done)));
    const view = await setup();
    change(view.amount(), "500");

    await submit(view);
    expect(view.button("저장 중...")).toBeDisabled();

    await act(async () => resolve([]));
    expect(view.button("내역 추가")).toBeEnabled();
  });
});

describe("HomeClient 직접 입력 카테고리", () => {
  it("최근 카테고리 칩으로 고르고 지운다", async () => {
    mocks.categoryState.categories = [present, hospital, allowance];
    const view = await setup();
    change(view.category(), "__custom__");
    const chips = within(view.form().getByRole("group", { name: "최근 직접입력 카테고리" }));

    expect(chips.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "병원",
      expect.any(String),
      "선물",
      expect.any(String),
    ]);
    click(chips.getByRole("button", { name: "선물" }));
    expect(view.custom()).toHaveValue("선물");
    click(chips.getByRole("button", { name: "병원 최근 카테고리 삭제" }));
    expect(mocks.categoryState.deleteCategory).toHaveBeenCalledWith(hospital);
    expect(view.custom()).toHaveValue("선물");

    click(view.tab("저축"));
    change(view.category(), "__custom__");
    expect(view.form().queryByRole("group", { name: "최근 직접입력 카테고리" })).toBeNull();
  });

  it.each([
    ["성공", false],
    ["실패", true],
  ])("최근 카테고리 기록이 %s해도 저장은 성공 처리한다", async (_label, fails) => {
    if (fails) mocks.categoryState.recordUsedCategory.mockRejectedValue(new Error("x"));
    const view = await setup();
    change(view.amount(), "500");
    change(view.category(), "__custom__");
    change(view.custom(), "  병원  ");

    await submit(view);

    expect(mocks.calls[0]).toEqual(["createExpense", expect.objectContaining({ category: "병원" })]);
    expect(mocks.categoryState.recordUsedCategory).toHaveBeenCalledWith("expense", "병원");
    expect(mocks.alert.mock.calls).toEqual(
      fails ? [["최근 카테고리를 저장하지 못했습니다."]] : [],
    );
    expect(mocks.toast).toHaveBeenCalledWith("내역을 추가했습니다.", { tone: "success" });
    expect(view.amount()).toHaveValue("");
    expect(view.custom()).not.toBeInTheDocument();
  });
});

describe("HomeClient 내역 수정", () => {
  it.each([
    [10, "food", "3,000"],
    [5, "bus", "1,000"],
    [11, "gift", "9,000"],
  ])("%i일을 고른 채 수정에 들어가면 %s가 선택된다", async (date, id, amount) => {
    const view = await setup();
    click(view.day(date));
    click(view.tab("수정"));

    expect(view.list()).toHaveValue(id);
    expect(view.amount()).toHaveValue(amount);
    expectSelectedTab(view, "지출");
  });

  it("목록은 최신순이고 다른 항목을 고르면 폼이 채워진다", async () => {
    const view = await setup();
    click(view.tab("수정"));

    expect([...view.list().querySelectorAll("option")].map((option) => option.textContent)).toEqual(
      [
        "2026-03-15 · 병원비 · 9,000원",
        "2026-03-10 · 점심 · 3,000원",
        "2026-03-05 · 버스 · 1,000원",
      ],
    );
    expect(view.memo()).toHaveValue("점심");

    change(view.list(), "gift");

    expect(view.amount()).toHaveValue("9,000");
    expect(view.category()).toHaveValue("__custom__");
    expect(view.custom()).toHaveValue("병원비");
    expect(view.memo()).toHaveValue("");
    expect(view.date()).toHaveValue("2026-03-15");
  });

  it("종류 탭은 내역이 있으면 목록을 바꾸고 없으면 알린다", async () => {
    const view = await setup();
    click(view.tab("수정"));

    click(view.tab("투자"));
    expect(mocks.alert).toHaveBeenCalledWith("이번 달 수정할 직접 입력 내역이 없습니다.");
    expectSelectedTab(view, "지출");
    expect(view.list()).toHaveValue("food");

    click(view.tab("수입"));
    expectSelectedTab(view, "수입");
    expect(view.list()).toHaveValue("pay");
    expect(view.amount()).toHaveValue("50,000");
    expect(view.category()).toHaveValue("💵월급");

    click(view.tab("추가"));
    expect(view.amount()).toHaveValue("");
    expectSelectedTab(view, "지출");
    click(view.tab("수정"));
    expectSelectedTab(view, "지출");
  });

  it("직접 입력 내역이 없으면 목록과 버튼이 비활성화된다", async () => {
    const view = await setup([]);
    click(view.tab("수정"));

    expect(view.list()).toBeDisabled();
    expect(view.list()).toHaveTextContent("이번 달 직접 입력 내역 없음");
    expect(view.button("삭제")).toBeDisabled();
    expect(view.button("수정 저장")).toBeDisabled();
  });

  it("분류를 바꿔 저장하면 목록 종류도 바뀌고 항목이 선택된 채 남는다", async () => {
    const view = await setup();
    click(view.tab("수정"));
    change(view.field("대카테고리 변경"), "income");
    expectSelectedTab(view, "지출");
    expect(view.category()).toHaveValue("💵월급");

    await submit(view, "수정 저장");

    expect(mocks.calls).toEqual([
      [
        "updateExpense",
        "food",
        {
          amount: 3000,
          category: "💵월급",
          memo: `점심 ${hiddenMeta}`,
          date: "2026-03-10",
          type: "income",
          entry_type: "income",
        },
      ],
    ]);
    expectSelectedTab(view, "수입");
    expect(view.list()).toHaveValue("food");
    expect(view.field("대카테고리 변경")).toHaveValue("income");
    expect(mocks.toast).toHaveBeenCalledWith("내역을 수정했습니다.", { tone: "success" });
  });

  it("메모의 숨은 메타를 보존하고 바꾼 날짜로 이동한다", async () => {
    const view = await setup();
    click(view.tab("수정"));
    change(view.memo(), " 저녁 ");
    change(view.date(), "2026-03-12");

    await submit(view, "수정 저장");

    expect(mocks.calls).toEqual([
      [
        "updateExpense",
        "food",
        expect.objectContaining({ memo: `저녁 ${hiddenMeta}`, date: "2026-03-12" }),
      ],
    ]);
    expect(view.calendar().getByRole("heading")).toHaveTextContent("2026.03.12 현황");
    expect(view.list()).toHaveValue("food");
    expect(view.memo()).toHaveValue("저녁");
    expect(view.date()).toHaveValue("2026-03-12");
  });

  it("실패하면 알리고 입력값과 목록을 남긴다", async () => {
    mocks.results.set("updateExpense", () => {
      throw new Error("수정 실패 원인");
    });
    const view = await setup();
    click(view.tab("수정"));
    change(view.amount(), "7777");

    await submit(view, "수정 저장");

    expect(mocks.alert).toHaveBeenCalledWith("수정 실패 원인");
    expect(view.amount()).toHaveValue("7,777");
    expect(view.list()).toHaveTextContent("3,000원");
    expect(mocks.toast).not.toHaveBeenCalled();
  });
});

describe("HomeClient 달력 선택과 입력 폼", () => {
  it("추가 모드는 날짜만 바꾸고 나머지 입력을 남긴다", async () => {
    const view = await setup();
    click(view.tab("수입"));
    change(view.category(), "__custom__");
    change(view.custom(), "용돈");
    change(view.amount(), "700");
    change(view.memo(), "메모");

    click(view.day(5));

    expect(view.date()).toHaveValue("2026-03-05");
    expect(view.custom()).toHaveValue("용돈");
    expect(view.amount()).toHaveValue("700");
    expect(view.memo()).toHaveValue("메모");
    expectSelectedTab(view, "수입");
  });

  it("수정 모드는 날짜를 바꿔도 입력 중이던 값을 모두 남긴다", async () => {
    const view = await setup();
    click(view.tab("수정"));
    typeDraft(view);

    for (const date of [5, 11, 10]) {
      click(view.day(date));
      expectDraft(view);
    }
  });

  it("StrictMode에서도 처음 채우고 날짜를 바꿔도 입력을 남긴다", async () => {
    const view = await setup(allEntries, { strict: true });
    click(view.tab("수정"));
    expectStoredFood(view);
    typeDraft(view);

    click(view.day(5));

    expectDraft(view);
  });

  it.each([
    [
      "다른 항목을 골랐다가 돌아오면",
      (view: View) => {
        change(view.list(), "gift");
        expect(view.amount()).toHaveValue("9,000");
        change(view.list(), "food");
      },
    ],
    [
      "종류 탭을 바꿨다가 돌아오면",
      (view: View) => {
        click(view.tab("수입"));
        expect(view.amount()).toHaveValue("50,000");
        click(view.tab("지출"));
        change(view.list(), "food");
      },
    ],
    [
      "추가 모드에 다녀오면",
      (view: View) => {
        click(view.tab("추가"));
        click(view.tab("수정"));
      },
    ],
  ])("%s 저장된 값으로 새로 채운다", async (_label, leaveAndReturn) => {
    const view = await setup();
    click(view.tab("수정"));
    typeDraft(view);

    leaveAndReturn(view);

    expectStoredFood(view);
  });

  it.each([
    ["내역 없는 달", [] as unknown[], ""],
    ["다른 내역이 있는 달", [entry("april", "2026-04-02", "🍚식비", 400, "사월")], "400"],
  ])("%s에 다녀오면 저장된 값으로 새로 채운다", async (_label, aprilEntries, aprilAmount) => {
    const view = await setup([...allEntries, ...aprilEntries]);
    click(view.tab("수정"));
    typeDraft(view);

    click(view.calendar().getByRole("button", { name: "다음 달" }));
    await waitForLoaded();
    expect(view.amount()).toHaveValue(aprilAmount);
    click(view.calendar().getByRole("button", { name: "이전 달" }));
    await waitForLoaded();
    change(view.list(), "food");

    expectStoredFood(view);
  });

  it.each([
    ["내용이 같으면 입력을 남긴다", 400, "7,777"],
    ["내용이 바뀌었으면 새로 채운다", 450, "450"],
  ])("다시 불러온 항목의 %s", async (_label, reloadedAmount, expected) => {
    const april = entry("april", "2026-04-02", "🍚식비", 400, "사월");
    const view = await setup([...allEntries, april]);
    click(view.tab("수정"));
    let resolve: (value: unknown[]) => void = () => undefined;
    mocks.results.set("getExpensesByRange", () => new Promise((done) => (resolve = done)));

    click(view.calendar().getByRole("button", { name: "다음 달" }));
    change(view.amount(), "7777");
    await act(async () => resolve([...allEntries, { ...april, amount: reloadedAmount }]));
    await waitForLoaded();

    expect(view.amount()).toHaveValue(expected);
  });

  it("수정 모드에서 내역 없는 달로 가면 폼을 비우고 수정 모드를 유지한다", async () => {
    const view = await setup();
    click(view.tab("수정"));

    click(view.calendar().getByRole("button", { name: "다음 달" }));
    await waitForLoaded();

    expectSelectedTab(view, "수정");
    expect(view.list()).toBeDisabled();
    expect(view.amount()).toHaveValue("");
    expect(view.date()).toHaveValue("2026-04-01");
  });

  it("조회 실패 뒤 다시 시도가 성공해도 입력 중이던 내용이 남는다", async () => {
    const view = await setup();
    change(view.amount(), "700");
    change(view.memo(), "메모");

    mocks.results.set("getExpensesByRange", () => {
      throw new Error("fail");
    });
    click(view.calendar().getByRole("button", { name: "다음 달" }));
    await waitForLoaded();
    expect(view.get(".main-overview--form-card")).toBeNull();

    mocks.results.set("getExpensesByRange", () => allEntries);
    click(screen.getByRole("button", { name: "다시 시도" }));
    await waitForLoaded();

    expect(view.amount()).toHaveValue("700");
    expect(view.memo()).toHaveValue("메모");
    expect(view.date()).toHaveValue("2026-04-01");
  });
});

describe("HomeClient 수정 저장 뒤 폼", () => {
  const useStorage = (isDemoMode: boolean) => {
    mocks.appData.isDemoMode = isDemoMode;
    window.localStorage.setItem(DEMO_EXPENSES_STORAGE_KEY, JSON.stringify(allEntries));
  };

  it.each([
    ["데모", true],
    ["비데모", false],
  ])("%s 저장은 저장된 값을 보여주고 이후 입력도 남긴다", async (_label, isDemoMode) => {
    useStorage(isDemoMode);
    const view = await setup();
    click(view.tab("수정"));
    change(view.amount(), "7777");
    change(view.category(), "__custom__");
    change(view.custom(), "  병원  ");
    change(view.memo(), "  저녁  ");
    change(view.date(), "2026-03-12");

    await submit(view, "수정 저장");

    expect(view.calendar().getByRole("heading")).toHaveTextContent("2026.03.12 현황");
    expect(view.list()).toHaveValue("food");
    expect(view.amount()).toHaveValue("7,777");
    expect(view.custom()).toHaveValue("병원");
    expect(view.memo()).toHaveValue("저녁");
    expect(view.date()).toHaveValue("2026-03-12");

    change(view.amount(), "8888");
    click(view.day(5));
    expect(view.amount()).toHaveValue("8,888");
    expect(view.date()).toHaveValue("2026-03-12");
  });

  it.each([
    ["데모", true],
    ["비데모", false],
  ])("%s 저장한 내용이 그대로여도 다듬은 값으로 다시 채운다", async (_label, isDemoMode) => {
    useStorage(isDemoMode);
    const view = await setup();
    click(view.tab("수정"));
    change(view.memo(), "  점심  ");

    await submit(view, "수정 저장");

    expect(view.memo()).toHaveValue("점심");
  });

  it("저장에 실패한 뒤 날짜를 눌러도 입력이 남는다", async () => {
    mocks.results.set("updateExpense", () => {
      throw new Error("수정 실패 원인");
    });
    const view = await setup();
    click(view.tab("수정"));
    typeDraft(view);

    await submit(view, "수정 저장");
    click(view.day(5));

    expectDraft(view);
  });
});

describe("HomeClient 내역 삭제", () => {
  it("확인을 취소하면 아무것도 바꾸지 않는다", async () => {
    mocks.confirm.mockResolvedValue(false);
    const view = await setup();
    click(view.tab("수정"));

    await remove(view);

    expect(mocks.confirm).toHaveBeenCalledWith("선택한 내역을 삭제할까요?");
    expect(mocks.calls).toEqual([]);
    expect(view.list()).toHaveValue("food");
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("성공하면 추가 모드로 돌아가고 알린다", async () => {
    let resolve: () => void = () => undefined;
    mocks.results.set("deleteExpense", () => new Promise<void>((done) => (resolve = done)));
    const view = await setup();
    click(view.day(5));
    click(view.tab("수정"));

    await remove(view);
    expect(mocks.calls).toEqual([["deleteExpense", "bus"]]);
    expect(view.button("삭제 중...")).toBeDisabled();
    expect(view.button("수정 저장")).toBeDisabled();

    await act(async () => resolve());

    expectSelectedTab(view, "추가");
    expect(view.amount()).toHaveValue("");
    expect(view.date()).toHaveValue("2026-03-05");
    expect(view.calendar().getByText("0건")).toBeInTheDocument();
    expect(mocks.toast).toHaveBeenCalledWith("내역을 삭제했습니다.", { tone: "info" });
  });

  it.each([
    ["Error", new Error("삭제 실패 원인"), "삭제 실패 원인"],
    ["Error가 아닌 값", "문자열", "삭제 중 오류가 발생했습니다."],
  ])("%s로 실패하면 알리고 수정 모드를 유지한다", async (_label, thrown, message) => {
    mocks.results.set("deleteExpense", () => {
      throw thrown;
    });
    const view = await setup();
    click(view.tab("수정"));

    await remove(view);

    expect(mocks.alert).toHaveBeenCalledWith(message);
    expect(view.list()).toHaveValue("food");
    expect(view.amount()).toHaveValue("3,000");
    expect(view.button("삭제")).toBeEnabled();
    expect(mocks.toast).not.toHaveBeenCalled();
  });
});

describe("HomeClient 데모 저장", () => {
  it("추가, 수정, 삭제를 API 없이 localStorage에 반영한다", async () => {
    mocks.appData.isDemoMode = true;
    window.localStorage.setItem(DEMO_EXPENSES_STORAGE_KEY, JSON.stringify([food]));
    const view = await setup();
    const added = () => stored().find((item) => item.amount === 4321);

    change(view.amount(), "4321");
    await submit(view);
    expect(added()).toMatchObject({
      id: expect.stringMatching(/^demo-\d+$/),
      user_id: "demo-user",
      category: "🍚식비",
      date: "2026-03-10",
      entry_type: "expense",
    });
    expect(stored()[0]).toEqual(added());

    click(view.tab("수정"));
    change(view.list(), added()!.id as string);
    change(view.memo(), "데모 수정");
    await submit(view, "수정 저장");
    expect(added()).toMatchObject({ memo: "데모 수정" });

    await remove(view);
    expect(added()).toBeUndefined();
    expectSelectedTab(view, "추가");
    expect(mocks.calls).toEqual([]);
  });
});

describe("HomeClient 카테고리 관리 모달", () => {
  it("모달의 종류 변경이 폼에 반영된다", async () => {
    const view = await setup();
    change(view.category(), "__custom__");
    change(view.custom(), "병원");
    openManager(view);

    click(manager().getByRole("button", { name: "저축 카테고리" }));

    expectSelectedTab(view, "저축");
    expect(view.category()).toHaveValue("📩저축");
    expect(view.custom()).not.toBeInTheDocument();
    expect(manager().getByRole("button", { name: "저축 카테고리" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("사용을 누르면 종류와 직접 입력이 채워지고 모달이 닫힌다", async () => {
    mocks.categoryState.categories = [allowance];
    const view = await setup();
    change(view.amount(), "700");
    openManager(view);
    click(manager().getByRole("button", { name: "수입 카테고리" }));
    click(manager().getByRole("button", { name: "용돈벌이 카테고리 사용" }));

    await waitFor(() => expect(document.querySelector(".category-manager")).toBeNull());
    expectSelectedTab(view, "수입");
    expect(view.category()).toHaveValue("__custom__");
    expect(view.custom()).toHaveValue("용돈벌이");
    expect(view.amount()).toHaveValue("700");
  });

  it("수정 모드에서는 분류만 바뀌고 목록 종류는 남는다", async () => {
    mocks.categoryState.categories = [allowance];
    const view = await setup();
    click(view.tab("수정"));
    openManager(view);
    click(manager().getByRole("button", { name: "수입 카테고리" }));
    click(manager().getByRole("button", { name: "용돈벌이 카테고리 사용" }));

    expectSelectedTab(view, "지출");
    expect(view.list()).toHaveValue("food");
    expect(view.field("대카테고리 변경")).toHaveValue("income");
    expect(view.custom()).toHaveValue("용돈벌이");
  });
});

describe("HomeClient 추가 모드의 날짜와 데이터 갱신", () => {
  it("다른 데이터를 다시 불러오면 직접 고른 날짜는 선택일로 돌아가고 나머지는 남는다", async () => {
    mocks.results.set("getSavingsAccounts", () => [
      {
        id: "account-1",
        user_id: "user-1",
        name: "여행 적금",
        monthly_amount: 100000,
        payment_day: 15,
        start_date: "2026-03-15",
        maturity_date: "2026-04-15",
        has_no_maturity: false,
        initial_amount: 0,
        status: "active",
        created_at: "2026-01-01T00:00:00.000Z",
      },
    ]);
    mocks.results.set("getSavingsPaymentsByRange", () => [
      {
        id: "payment-1",
        user_id: "user-1",
        savings_account_id: "account-1",
        amount: 100000,
        payment_date: "2026-03-15",
        status: "scheduled",
        paid_at: null,
        created_at: "2026-01-01T00:00:00.000Z",
      },
    ]);
    const view = await setup();
    change(view.amount(), "700");
    change(view.date(), "2026-03-20");
    const savings = within(view.get(".main-overview--savings"));

    click(savings.getByRole("button", { name: "적금 메뉴 열기" }));
    await act(async () => void click(savings.getByRole("menuitem")));

    await waitFor(() => expect(view.date()).toHaveValue("2026-03-10"));
    expect(view.amount()).toHaveValue("700");
  });
});
