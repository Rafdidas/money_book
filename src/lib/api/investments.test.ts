import { beforeEach, describe, expect, it, vi } from "vitest";

const { authGetUser, from } = vi.hoisted(() => ({ authGetUser: vi.fn(), from: vi.fn() }));

vi.mock("@/lib/supabase/client", () => ({
  supabase: { auth: { getUser: authGetUser }, from },
}));

import { createInvestmentStocks } from "./investments";

describe("createInvestmentStocks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
  });

  it("받은 id로 쓰되 이미 있는 id는 건너뛰고 새로 들어간 행만 돌려준다", async () => {
    const select = vi.fn(async () => ({ data: [], error: null }));
    const upsert = vi.fn(() => ({ select }));
    from.mockReturnValue({ upsert });

    const result = await createInvestmentStocks([
      {
        id: "id-1",
        symbol: "005930",
        name: "삼성전자",
        market: "KOSPI",
        quantity: 1,
        unitPrice: 100,
        purchaseDate: null,
        accountType: "GENERAL",
        currency: "KRW",
        memo: "",
      },
    ]);

    expect(from).toHaveBeenCalledWith("investment_stocks");
    expect(upsert).toHaveBeenCalledWith(
      [
        {
          id: "id-1",
          user_id: "user-1",
          symbol: "005930",
          name: "삼성전자",
          market: "KOSPI",
          quantity: 1,
          unit_price: 100,
          purchase_date: null,
          account_type: "GENERAL",
          currency: "KRW",
          memo: "",
        },
      ],
      { onConflict: "id", ignoreDuplicates: true },
    );
    expect(result).toEqual([]);
  });
});
