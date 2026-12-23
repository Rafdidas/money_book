import { beforeEach, describe, expect, it, vi } from "vitest";

const { authGetUser, from } = vi.hoisted(() => ({ authGetUser: vi.fn(), from: vi.fn() }));

vi.mock("@/lib/supabase/client", () => ({
  supabase: { auth: { getUser: authGetUser }, from },
}));

import { getSavingsPaidPayments } from "./savings";

// 서버의 요청당 행 수 상한(serverCap)까지 흉내 내는 조회 빌더.
const mockTable = (total: number, { serverCap = 1000, count = true } = {}) => {
  const rows = Array.from({ length: total }, (_, index) => ({ id: String(index) }));
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    neq: vi.fn(() => builder),
    lte: vi.fn(() => builder),
    order: vi.fn(() => builder),
    range: vi.fn(async (start: number, end: number) => ({
      data: rows.slice(start, Math.min(end + 1, start + serverCap)),
      count: count ? total : null,
      error: null as unknown,
    })),
  };
  from.mockReturnValue(builder);
  return { rows, builder };
};

describe("getSavingsPaidPayments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
  });

  it("내 취소되지 않은 오늘까지의 납입을 필요한 열만 날짜, id 순으로 읽는다", async () => {
    const { builder } = mockTable(1);
    await getSavingsPaidPayments("2026-03-10");

    expect(from).toHaveBeenCalledWith("savings_payments");
    expect(builder.select).toHaveBeenCalledWith(
      "id, savings_account_id, amount, payment_date, status, created_at",
      { count: "exact" },
    );
    expect(builder.eq).toHaveBeenCalledWith("user_id", "user-1");
    expect(builder.neq).toHaveBeenCalledWith("status", "cancelled");
    expect(builder.lte).toHaveBeenCalledWith("payment_date", "2026-03-10");
    expect(builder.order.mock.calls).toEqual([
      ["payment_date", { ascending: true }],
      ["id", { ascending: true }],
    ]);
  });

  it.each([
    [0, 1],
    [999, 1],
    [1000, 1],
    [1001, 2],
    [2000, 2],
    [2500, 3],
  ])("%i건을 빠짐없이 %i번에 읽는다", async (total, requests) => {
    const { rows, builder } = mockTable(total);

    expect(await getSavingsPaidPayments("2026-03-10")).toEqual(rows);
    expect(builder.range).toHaveBeenCalledTimes(requests);
  });

  it("서버 상한이 페이지 크기보다 작아도 끝까지 읽는다", async () => {
    const { rows } = mockTable(1200, { serverCap: 500 });

    expect(await getSavingsPaidPayments("2026-03-10")).toEqual(rows);
  });

  it("전체 건수를 받지 못하면 빈 페이지가 올 때까지 읽는다", async () => {
    const { rows, builder } = mockTable(1000, { count: false });

    expect(await getSavingsPaidPayments("2026-03-10")).toEqual(rows);
    expect(builder.range).toHaveBeenCalledTimes(2);
  });

  it("중간 페이지가 실패하면 일부만 돌려주지 않는다", async () => {
    const { builder } = mockTable(2000);
    builder.range.mockResolvedValueOnce({
      data: [{ id: "0" }],
      count: 2000,
      error: null,
    });
    builder.range.mockResolvedValueOnce({ data: [], count: null, error: { code: "42501" } });

    await expect(getSavingsPaidPayments("2026-03-10")).rejects.toThrow("접근 권한이 없습니다.");
  });
});
