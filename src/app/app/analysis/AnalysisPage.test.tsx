import { act, cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AnalysisPage from "./page";

const mocks = vi.hoisted(() => ({
  getEntries: vi.fn(),
  readDemoExpenses: vi.fn(),
  appData: {
    displayName: "테스트",
    displayEmail: "test@example.com",
    isDemoMode: false,
    isAuthResolved: true,
  },
}));

vi.mock("@/app/providers", () => ({ useAppData: () => mocks.appData }));
vi.mock("@/components/common/SideMenu", () => ({ default: () => null }));
vi.mock("@/components/loading/Loading", () => ({
  default: ({ message }: { message: string }) => <p data-loading>{message}</p>,
}));
vi.mock("@/components/chart/CategoryDoughnutChart", () => ({ default: () => null }));
vi.mock("@/components/chart/MonthlyFlowChart", () => ({ default: () => null }));
vi.mock("@/lib/api/moneyBookEntries", () => ({ getMoneyBookEntriesByYear: mocks.getEntries }));
vi.mock("@/lib/demo", () => ({ readDemoExpenses: mocks.readDemoExpenses }));

const income = (year: number, amount: number) => ({
  id: `income-${year}`,
  source: "expense",
  amount,
  type: "income",
  category: "월급",
  memo: "",
  date: `${year}-01-05`,
  originId: `income-${year}`,
});

const deferred = () => {
  let resolve!: (value: unknown) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};

const flush = () => act(async () => {});

const setup = async () => {
  const view = render(<AnalysisPage />);
  await flush();
  const get = (selector: string) => view.container.querySelector<HTMLElement>(selector);
  const click = async (name: string) => {
    fireEvent.click(within(view.container).getByRole("button", { name }));
    await flush();
  };
  return {
    ...view,
    get,
    click,
    year: () => get(".analysis-year-control--label")?.textContent,
    totalIncome: () => get(".analysis-yearly-summary--item strong")?.textContent,
    loading: () => get("[data-loading]") !== null,
    alert: () => within(view.container).queryByRole("alert"),
    refresh: async () => {
      view.rerender(<AnalysisPage />);
      await flush();
    },
  };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 2, 20, 12));
  mocks.getEntries.mockReset().mockImplementation(async (year: number) => [income(year, year)]);
  mocks.readDemoExpenses.mockReset().mockReturnValue([]);
  Object.assign(mocks.appData, { isDemoMode: false, isAuthResolved: true });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("분석 화면 불러오기", () => {
  it("인증이 끝날 때까지 로딩을 보이고 요청하지 않는다", async () => {
    mocks.appData.isAuthResolved = false;
    const view = await setup();
    expect(view.loading()).toBe(true);
    expect(mocks.getEntries).not.toHaveBeenCalled();

    mocks.appData.isAuthResolved = true;
    await view.refresh();

    expect(view.loading()).toBe(false);
    expect(mocks.getEntries.mock.calls).toEqual([[2026]]);
    expect(view.totalIncome()).toBe("2,026원");
  });

  it("해를 바꾸면 응답까지 직전 값 위에 로딩을 보인다", async () => {
    const view = await setup();
    const next = deferred();
    mocks.getEntries.mockReturnValueOnce(next.promise);
    await view.click("이전 해");

    expect(view.year()).toBe("2025");
    expect(view.loading()).toBe(true);
    expect(view.totalIncome()).toBe("2,026원");

    next.resolve([income(2025, 500)]);
    await flush();

    expect(view.loading()).toBe(false);
    expect(view.totalIncome()).toBe("500원");
  });

  it("빠르게 바꾸면 늦게 온 이전 응답은 버리고, 돌아온 해는 다시 조회한다", async () => {
    const view = await setup();
    const old = deferred();
    const back = deferred();
    mocks.getEntries.mockReturnValueOnce(old.promise).mockReturnValueOnce(back.promise);
    await view.click("이전 해");
    await view.click("다음 해");

    expect(view.loading()).toBe(true);
    expect(mocks.getEntries.mock.calls).toEqual([[2026], [2025], [2026]]);

    old.resolve([income(2025, 500)]);
    await flush();
    expect(view.loading()).toBe(true);
    expect(view.totalIncome()).toBe("2,026원");

    back.resolve([income(2026, 700)]);
    await flush();
    expect(view.loading()).toBe(false);
    expect(view.totalIncome()).toBe("700원");
  });

  it("데모 모드는 요청 없이 저장된 기록을 보인다", async () => {
    mocks.appData.isDemoMode = true;
    mocks.readDemoExpenses.mockReturnValue([
      { id: "d", amount: 900, type: "income", category: "월급", memo: "", date: "2026-02-01" },
    ]);
    const view = await setup();

    expect(view.loading()).toBe(false);
    expect(view.totalIncome()).toBe("900원");
    await view.click("이전 해");
    expect(view.loading()).toBe(false);
    expect(view.totalIncome()).toBe("0원");
    expect(mocks.getEntries).not.toHaveBeenCalled();
  });
});

describe("분석 화면 불러오기 실패", () => {
  const title = "분석 기록을 불러오지 못했어요";
  const body = (view: Awaited<ReturnType<typeof setup>>) => view.get(".analysis-yearly-summary");
  const failOnce = () => mocks.getEntries.mockRejectedValueOnce(new Error("raw secret"));

  it("본문 대신 실패 안내를 보이고 원문 오류는 숨긴다", async () => {
    failOnce();
    const view = await setup();

    expect(view.alert()).toHaveTextContent(title);
    expect(body(view)).toBeNull();
    expect(view.loading()).toBe(false);
    expect(view.container).not.toHaveTextContent("raw secret");
    expect(view.year()).toBe("2026");
  });

  it("다시 시도하는 동안 카드를 유지하고 한 번만 요청하며, 또 실패하면 다시 알린다", async () => {
    failOnce();
    const view = await setup();
    const retry = deferred();
    mocks.getEntries.mockReturnValueOnce(retry.promise);
    await view.click("다시 시도");
    await view.click("다시 시도");

    expect(mocks.getEntries).toHaveBeenCalledTimes(2);
    expect(view.loading()).toBe(true);
    expect(view.alert()).toBeEmptyDOMElement();
    expect(body(view)).toBeNull();

    retry.reject(new Error("again"));
    await flush();
    expect(view.loading()).toBe(false);
    expect(view.alert()).toHaveTextContent(title);

    await view.click("다시 시도");
    expect(view.alert()).toBeNull();
    expect(view.totalIncome()).toBe("2,026원");
  });

  it("실패한 상태에서 해를 바꾸면 새 해를 불러온다", async () => {
    failOnce();
    const view = await setup();
    const next = deferred();
    mocks.getEntries.mockReturnValueOnce(next.promise);
    await view.click("이전 해");

    expect(view.loading()).toBe(true);
    expect(body(view)).toBeNull();

    next.resolve([income(2025, 500)]);
    await flush();
    expect(view.alert()).toBeNull();
    expect(view.totalIncome()).toBe("500원");
  });

  it("데모 모드로 바뀌면 안내를 보이지 않는다", async () => {
    failOnce();
    const view = await setup();
    mocks.appData.isDemoMode = true;
    await view.refresh();

    expect(view.alert()).toBeNull();
    expect(body(view)).not.toBeNull();
  });
});
