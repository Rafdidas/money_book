import { beforeEach, describe, expect, it, vi } from "vitest";

const { authGetUser, from } = vi.hoisted(() => ({ authGetUser: vi.fn(), from: vi.fn() }));

vi.mock("@/lib/supabase/client", () => ({
  supabase: { auth: { getUser: authGetUser }, from },
}));

import { getExpenses, getExpensesByRange, getExpensesByYear } from "./expense";
import { getFixedExpensePaymentsByRange } from "./fixedExpense";
import { getSavingsPaidPayments, getSavingsPaymentsByRange } from "./savings";

type Row = { id: string };
type Result = {
  data: Row[] | null;
  count: number | null;
  error: { code: string; message?: string } | null;
};
type Call = [string, ...unknown[]];

const makeRows = (total: number): Row[] =>
  Array.from({ length: total }, (_, index) => ({ id: `row-${index}` }));

// PostgREST 흉내: 요청당 상한(serverCap), 요청했을 때만 주는 count, 범위를 벗어난 offset의 416.
const mockServer = (
  initial: Row[],
  {
    serverCap = 1000,
    respond,
  }: {
    serverCap?: number;
    respond?: (request: number, table: { rows: Row[] }) => Result | void;
  } = {},
) => {
  const table = { rows: initial };
  const queries: Call[][] = [];
  let requests = 0;

  from.mockImplementation((name: string) => {
    const calls: Call[] = [["from", name]];
    let range: [number, number] | null = null;
    let wantsCount = false;

    const run = (): Result => {
      requests += 1;
      queries.push(calls);
      const override = respond?.(requests, table);
      if (override) return override;

      const [start, end] = range ?? [0, Infinity];
      if (wantsCount && start > table.rows.length) {
        return { data: null, count: null, error: { code: "PGRST103" } };
      }
      return {
        data: table.rows.slice(start, Math.min(end + 1, start + serverCap)),
        count: wantsCount ? table.rows.length : null,
        error: null,
      };
    };

    const builder = {
      select: (columns: string, options?: { count?: string }) => {
        calls.push(["select", columns]);
        wantsCount = options?.count === "exact";
        return builder;
      },
      eq: (...args: unknown[]) => (calls.push(["eq", ...args]), builder),
      neq: (...args: unknown[]) => (calls.push(["neq", ...args]), builder),
      gte: (...args: unknown[]) => (calls.push(["gte", ...args]), builder),
      lte: (...args: unknown[]) => (calls.push(["lte", ...args]), builder),
      order: (...args: unknown[]) => (calls.push(["order", ...args]), builder),
      range: (start: number, end: number) => ((range = [start, end]), builder),
      then: (resolve: (value: Result) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve().then(run).then(resolve, reject),
    };
    return builder;
  });

  return { queries, table };
};

const desc = { ascending: false };
const asc = { ascending: true };

const cases: { name: string; load: () => Promise<unknown>; query: Call[] }[] = [
  {
    name: "getSavingsPaymentsByRange",
    load: () => getSavingsPaymentsByRange("2026-01-01", "2026-12-31"),
    query: [
      ["from", "savings_payments"],
      ["select", "*"],
      ["eq", "user_id", "user-1"],
      ["gte", "payment_date", "2026-01-01"],
      ["lte", "payment_date", "2026-12-31"],
      ["order", "payment_date", desc],
      ["order", "id", asc],
      ["neq", "status", "cancelled"],
    ],
  },
  {
    name: "getFixedExpensePaymentsByRange",
    load: () => getFixedExpensePaymentsByRange("2026-01-01", "2026-12-31"),
    query: [
      ["from", "fixed_expense_payments"],
      ["select", "*"],
      ["eq", "user_id", "user-1"],
      ["gte", "payment_date", "2026-01-01"],
      ["lte", "payment_date", "2026-12-31"],
      ["order", "payment_date", desc],
      ["order", "id", asc],
      ["neq", "status", "cancelled"],
    ],
  },
  {
    name: "getExpenses",
    load: () => getExpenses(),
    query: [
      ["from", "expenses"],
      ["select", "*"],
      ["eq", "user_id", "user-1"],
      ["order", "date", desc],
      ["order", "id", asc],
    ],
  },
  {
    name: "getExpensesByYear",
    load: () => getExpensesByYear(2026),
    query: [
      ["from", "expenses"],
      ["select", "*"],
      ["eq", "user_id", "user-1"],
      ["gte", "date", "2026-01-01"],
      ["lte", "date", "2026-12-31"],
      ["order", "date", desc],
      ["order", "id", asc],
    ],
  },
  {
    name: "getExpensesByRange",
    load: () => getExpensesByRange("2026-02-01", "2026-02-28"),
    query: [
      ["from", "expenses"],
      ["select", "*"],
      ["eq", "user_id", "user-1"],
      ["gte", "date", "2026-02-01"],
      ["lte", "date", "2026-02-28"],
      ["order", "date", desc],
      ["order", "id", asc],
    ],
  },
  {
    name: "getSavingsPaidPayments",
    load: () => getSavingsPaidPayments("2026-03-10"),
    query: [
      ["from", "savings_payments"],
      ["select", "id, savings_account_id, amount, payment_date, status, created_at"],
      ["eq", "user_id", "user-1"],
      ["neq", "status", "cancelled"],
      ["lte", "payment_date", "2026-03-10"],
      ["order", "payment_date", asc],
      ["order", "id", asc],
    ],
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  authGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
});

describe.each(cases)("$name 나눠 읽기", ({ load, query }) => {
  it.each([
    [0, 1],
    [1, 1],
    [999, 1],
    [1000, 1],
    [1001, 2],
    [2000, 2],
    [2500, 3],
  ])("%i건을 순서대로 빠짐없이 %i번에 읽는다", async (total, requests) => {
    const rows = makeRows(total);
    const { queries } = mockServer(rows);

    expect(await load()).toEqual(rows);
    expect(queries).toEqual(Array(requests).fill(query));
  });

  it("서버 상한이 더 작아도 끝까지 읽는다", async () => {
    const rows = makeRows(1200);
    const { queries } = mockServer(rows, { serverCap: 500 });

    expect(await load()).toEqual(rows);
    expect(queries).toHaveLength(3);
  });

  it("둘째 페이지가 실패하면 일부만 돌려주지 않는다", async () => {
    mockServer(makeRows(1500), {
      respond: (request) =>
        request === 2 ? { data: null, count: null, error: { code: "42501" } } : undefined,
    });

    await expect(load()).rejects.toThrow("접근 권한이 없습니다.");
  });

  it("뒤 페이지의 416(PGRST103)은 목록의 끝으로 본다", async () => {
    const rows = makeRows(1500);
    mockServer(rows, {
      respond: (request) =>
        request === 2 ? { data: null, count: null, error: { code: "PGRST103" } } : undefined,
    });

    expect(await load()).toEqual(rows.slice(0, 1000));
  });

  it("첫 페이지의 416은 오류로 알린다", async () => {
    mockServer([], {
      respond: () => ({ data: null, count: null, error: { code: "PGRST103" } }),
    });

    await expect(load()).rejects.toThrow();
  });

  it("페이지 사이에 행이 삭제되어도 오류 없이 끝난다", async () => {
    const rows = makeRows(2500);
    const { queries } = mockServer(rows, {
      respond: (request, table) => {
        if (request === 2) table.rows = rows.slice(0, 600);
      },
    });

    expect(await load()).toEqual(rows.slice(0, 1000));
    expect(queries).toHaveLength(2);
  });

  it("페이지 사이에 앞쪽에 행이 추가되면 중복을 버리고 끝까지 읽는다", async () => {
    const rows = makeRows(2000);
    mockServer(rows, {
      respond: (request, table) => {
        if (request === 2) table.rows = [{ id: "new" }, ...rows];
      },
    });

    expect(await load()).toEqual(rows);
  });

  it("새 행이 없는 페이지가 오면 멈춘다", async () => {
    const rows = makeRows(1000);
    const { queries } = mockServer(rows, {
      respond: () => ({ data: rows, count: 5000, error: null }),
    });

    expect(await load()).toEqual(rows);
    expect(queries).toHaveLength(2);
  });
});

describe("취소 내역 포함 조회", () => {
  it.each([getSavingsPaymentsByRange, getFixedExpensePaymentsByRange])(
    "모든 페이지에 취소 제외 조건을 넣지 않는다",
    async (load) => {
      const { queries } = mockServer(makeRows(1500));

      await load("2026-01-01", "2026-12-31", { includeCancelled: true });

      expect(queries).toHaveLength(2);
      expect(queries.flat().filter(([method]) => method === "neq")).toEqual([]);
    },
  );
});
