import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Profiler } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HomeClient from "./HomeClient";

// 대시보드 조회가 실패했을 때의 안내와 다시 시도를 확인하는 테스트.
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

const title = "대시보드를 불러오지 못했어요";
const description =
  "저장된 기록이 지워진 것은 아니에요. 인터넷 연결을 확인한 뒤 다시 시도해주세요.";
const rawError = "RAW_DB_ERROR_DETAIL";
const loaders = [
  "getExpensesByRange",
  "getSavingsAccounts",
  "getSavingsPaymentsByRange",
  "getFixedExpenseRules",
  "getFixedExpensePaymentsByRange",
];

const expense = {
  id: "expense-1",
  user_id: "user-1",
  amount: 12345,
  type: "expense",
  entry_type: "expense",
  category: "식비",
  memo: "점심 기록",
  date: "2026-03-05",
  created_at: "2026-03-05T00:00:00.000Z",
};

const fail = (name: string) =>
  mocks.results.set(name, () => {
    throw new Error(rawError);
  });

const waitForLoaded = () =>
  waitFor(() => expect(screen.queryByText("불러오는 중")).not.toBeInTheDocument());

const setup = async () => {
  const view = render(<HomeClient />);
  await waitForLoaded();
  return view;
};

const retryButton = () => screen.getByRole("button", { name: "다시 시도" });
const loadCount = () => mocks.calls.filter(([name]) => name === "getExpensesByRange").length;

const expectBodyHidden = (container: HTMLElement) => {
  for (const selector of [
    ".main-overview",
    ".dashboard-schedule-card",
    ".main-overview--form-card",
    ".main-overview--savings",
    ".main-overview--fix",
    ".main-detail",
  ]) {
    expect(container.querySelector(selector)).not.toBeInTheDocument();
  }
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-10T09:00:00"));
  mocks.calls.length = 0;
  mocks.results.clear();
  mocks.appData.isDemoMode = false;
  window.localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("HomeClient 로딩 실패 안내", () => {
  it.each(loaders)("%s 조회가 실패하면 본문 대신 안내를 보여준다", async (name) => {
    fail(name);
    const { container } = await setup();

    expect(screen.getByRole("alert")).toHaveTextContent(title);
    expect(screen.getByRole("alert")).toHaveTextContent(description);
    expect(screen.getByRole("heading", { name: "대시보드" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /2026/ })).toBeInTheDocument();
    expectBodyHidden(container);
  });

  it("다시 시도가 성공하면 데이터를 보여주고 안내를 지운다", async () => {
    fail("getExpensesByRange");
    const { container } = await setup();

    mocks.results.set("getExpensesByRange", () => [expense]);
    fireEvent.click(retryButton());
    await waitForLoaded();

    expect(screen.queryByText(title)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "다시 시도" })).not.toBeInTheDocument();
    expect(container.querySelector(".main-detail")).toHaveTextContent("점심 기록");
  });

  it("재시도 중에는 본문과 알림 문구가 없고 요청이 겹치지 않는다", async () => {
    fail("getExpensesByRange");
    const { container } = await setup();
    const button = retryButton();
    button.focus();

    let reject: (error: Error) => void = () => undefined;
    mocks.results.set(
      "getExpensesByRange",
      () => new Promise((_, rejectPromise) => (reject = rejectPromise)),
    );
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);

    expect(loadCount()).toBe(2);
    expect(screen.getByText("불러오는 중")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    expect(retryButton()).toBe(button);
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveFocus();
    expectBodyHidden(container);

    await act(async () => reject(new Error(rawError)));
    await waitForLoaded();

    expect(screen.getByRole("alert")).toHaveTextContent(title);
    expect(retryButton()).toBe(button);
    expect(button).toHaveAttribute("aria-disabled", "false");
    expect(button).toHaveFocus();
    expectBodyHidden(container);
  });

  it("다시 실패하면 알림 문구를 새로 렌더한다", async () => {
    fail("getExpensesByRange");
    await setup();
    const firstTitle = screen.getByText(title);

    fireEvent.click(retryButton());
    await waitForLoaded();

    expect(loadCount()).toBe(2);
    expect(screen.getByText(title)).not.toBe(firstTitle);
    expect(screen.getByRole("alert")).toHaveTextContent(title);
  });

  it("실패한 뒤 달을 바꾸면 새 범위로 불러온다", async () => {
    fail("getExpensesByRange");
    const { container } = await setup();
    mocks.results.clear();
    mocks.calls.length = 0;

    fireEvent.click(screen.getByRole("button", { name: /2026/ }));
    fireEvent.click(document.querySelector(".react-calendar__navigation__next-button")!);
    const day = [...document.querySelectorAll(".react-calendar__month-view__days button")].find(
      (tile) => tile.textContent?.includes("15"),
    )!;
    fireEvent.click(day);
    await waitForLoaded();

    expect(mocks.calls).toContainEqual(["getExpensesByRange", "2025-04-01", "2027-04-30"]);
    expect(screen.queryByText(title)).not.toBeInTheDocument();
    expect(container.querySelector(".main-detail")).toBeInTheDocument();
  });

  it("누적액 조회만 실패하면 안내 없이 확인 불가를 보여준다", async () => {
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
    fail("getSavingsPaidPayments");
    const { container } = await setup();

    expect(screen.queryByText(title)).not.toBeInTheDocument();
    expect(container.querySelector(".main-overview--savings")).toHaveTextContent("확인 불가");
  });

  it("데모 모드에서는 조회하지 않고 안내를 보여주지 않는다", async () => {
    loaders.forEach(fail);
    mocks.appData.isDemoMode = true;
    const { container } = await setup();

    expect(screen.queryByText(title)).not.toBeInTheDocument();
    expect(container.querySelector(".main-detail")).toBeInTheDocument();
    expect(mocks.calls).toEqual([]);
  });

  it("오류 원문을 화면이나 로그에 남기지 않는다", async () => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
      vi.spyOn(console, method),
    );
    fail("getExpensesByRange");
    await setup();

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(rawError);
    logs.forEach((log) => expect(JSON.stringify(log.mock.calls)).not.toContain(rawError));
    expect(mocks.alert).not.toHaveBeenCalled();
  });
});

describe("HomeClient 불러오는 중 표시 시점", () => {
  afterEach(() => {
    mocks.appData.isAuthResolved = true;
  });

  const nextMonth = () => fireEvent.click(screen.getByRole("button", { name: "다음 달" }));
  const loading = () => screen.queryByText("불러오는 중");

  it("달을 바꾸면 조회가 끝날 때까지 표시한다", async () => {
    await setup();
    let resolve: (value: unknown[]) => void = () => undefined;
    mocks.results.set("getExpensesByRange", () => new Promise((done) => (resolve = done)));

    nextMonth();
    expect(loading()).toBeInTheDocument();

    await act(async () => resolve([]));
    await waitForLoaded();
  });

  it("인증이 풀리면 표시하고 실패 안내를 지운 뒤, 확인되면 다시 불러온다", async () => {
    fail("getExpensesByRange");
    const view = await setup();

    mocks.appData.isAuthResolved = false;
    view.rerender(<HomeClient />);
    expect(loading()).toBeInTheDocument();
    expect(screen.queryByText(title)).not.toBeInTheDocument();

    mocks.results.clear();
    mocks.appData.isAuthResolved = true;
    view.rerender(<HomeClient />);
    expect(loading()).toBeInTheDocument();
    await waitForLoaded();
    expect(loadCount()).toBe(2);
  });

  it("데모 모드에서는 달을 바꾼 어느 렌더에서도 표시하지 않는다", async () => {
    mocks.appData.isDemoMode = true;
    const seen: boolean[] = [];
    let watching = false;
    render(
      <Profiler id="home" onRender={() => watching && seen.push(loading() !== null)}>
        <HomeClient />
      </Profiler>,
    );
    await waitForLoaded();
    watching = true;

    await act(async () => void nextMonth());

    expect(seen.length).toBeGreaterThan(0);
    expect(seen).not.toContain(true);
  });
});

describe("HomeClient 불러오는 중 첫 렌더", () => {
  it("달을 바꾼 첫 렌더부터 표시한다", async () => {
    mocks.results.set("getExpensesByRange", () => []);
    const seen: boolean[] = [];
    let watching = false;
    render(
      <Profiler
        id="home"
        onRender={() => watching && seen.push(screen.queryByText("불러오는 중") !== null)}
      >
        <HomeClient />
      </Profiler>,
    );
    await waitForLoaded();
    watching = true;

    fireEvent.click(screen.getByRole("button", { name: "다음 달" }));

    expect(seen[0]).toBe(true);
    await waitForLoaded();
  });
});
