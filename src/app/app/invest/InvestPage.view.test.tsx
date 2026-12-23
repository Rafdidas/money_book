import { fireEvent } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  eco,
  holdings,
  installHarness,
  kakao,
  mocks,
  quote,
  quotes,
  samsungIsa,
  setup,
  stock,
  unquoted,
} from "./investPageHarness";

installHarness();

type View = Awaited<ReturnType<typeof setup>>;
const cells = (view: View, index: number) =>
  [...view.rows()[index].querySelectorAll("td")].map((cell) =>
    [...(cell.querySelector("div") ?? cell).children].map(view.text),
  );
const allocations = (view: View) =>
  view.all(".invest-allocation-card").map((card) => ({
    title: view.text(card.querySelector("h4")),
    badge: card.querySelector("h4 + span")?.textContent ?? null,
    empty: card.querySelector(".invest-allocation-card--empty")?.textContent ?? null,
    items: [...card.querySelectorAll(".invest-allocation-item--heading")].map((item) =>
      [...item.querySelectorAll("strong, span")].map(view.text),
    ),
  }));

describe("요약과 보유 표", () => {
  it("계좌·시장·분할 매수를 묶어 이익, 손실, 0을 표시한다", async () => {
    const view = await setup({ stocks: holdings });

    expect(view.summary()).toEqual([
      ["총 평가금액", "1,555,000원", "기준일 2026.03.19"],
      ["총 투자금액", "1,460,000원"],
      ["총 평가손익", "+95,000원"],
      ["총 수익률", "+6.5%"],
      ["전일 대비", "+15,000원", "전일 대비 +1.0%"],
    ]);
    expect(view.rowNames()).toEqual(["삼성전자", "삼성전자", "카카오", "에코프로비엠"]);
    expect(cells(view, 0)).toEqual([
      ["삼성전자", "005930 · KOSPI · 15주", "ISA"],
      ["75,000원", "평균 66,667원"],
      ["+12.5%", "+125,000원"],
      ["1,000,000원", "평가 1,125,000원"],
      ["+1.4%", "+15,000원"],
    ]);
    expect(cells(view, 2)[2]).toEqual(["-10.0%", "-20,000원"]);
    expect(cells(view, 2)[4]).toEqual(["-1.1%", "-2,000원"]);
    expect(cells(view, 3)[2]).toEqual(["0.0%", "0원"]);
    expect(view.rows()[0].querySelector("td:nth-child(3) p")).toHaveClass("color-red");
    expect(view.rows()[2].querySelector("td:nth-child(3) p")).toHaveClass("color-blue");
    expect(view.rows()[3].querySelector("td:nth-child(3) p")).toHaveClass("color-gray");
    expect(view.text(view.get(".invest-holdings"))).toContain("4개 보유");
  });

  it("종가 없는 종목이 섞이면 합계와 비중을 감추고 원금은 더한다", async () => {
    const view = await setup({ stocks: [...holdings, unquoted] });

    expect(view.summary()).toEqual([
      ["총 평가금액", "-", "최근 종가 업데이트 후 표시"],
      ["총 투자금액", "1,490,000원"],
      ["총 평가손익", "-"],
      ["총 수익률", "-"],
      ["전일 대비", "-", "최근 종가 업데이트 후 표시"],
    ]);
    expect(cells(view, 4)).toEqual([
      ["가나다", "000660 · KOSPI · 3주", "일반계좌"],
      ["-", "평균 10,000원"],
      ["-", "조회 전"],
      ["30,000원", "평가 -"],
      ["-", "조회 전"],
    ]);
    allocations(view).forEach((card) => {
      expect(card.badge).toBeNull();
      expect(card.empty).toBe("최근 종가 업데이트 후 비중을 표시합니다.");
    });
  });

  it("보유 종목이 없으면 빈 상태를 표시한다", async () => {
    const view = await setup();

    expect(view.summary()[1]).toEqual(["총 투자금액", "0원"]);
    expect(view.summary()[0][1]).toBe("-");
    expect(view.text(view.get(".invest-holdings"))).toContain("0개 보유");
    expect(view.get(".invest-detail")).toBeNull();
    allocations(view).forEach((card) => {
      expect(card.empty).toBe("종목을 추가하면 비중을 표시합니다.");
    });
  });

  it("기준일이 없으면 가장 늦은 조회 시각을 표시한다", async () => {
    const at = (day: number) => ({
      baseDate: "2026-03",
      updatedAt: new Date(2026, 2, day, 9, 5).toISOString(),
    });
    const view = await setup({
      stocks: [samsungIsa, kakao],
      storedQuotes: {
        "005930": quote("005930", 1, 0, 0, at(18)),
        "035720": quote("035720", 1, 0, 0, at(19)),
        "999999": quote("999999", 1, 0, 0, { baseDate: undefined, updatedAt: "없음" }),
      },
    });

    const expected = new Date(2026, 2, 19, 9, 5).toLocaleString("ko-KR", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    expect(view.summary()[0][2]).toBe(`${expected} 조회 기준`);
  });

  it("보유하지 않은 종목의 저장 종가도 기준일에 반영한다", async () => {
    const view = await setup({
      stocks: [samsungIsa],
      storedQuotes: {
        ...quotes,
        "999999": quote("999999", 1, 0, 0, { baseDate: "20260320" }),
      },
    });

    expect(view.summary()[0][2]).toBe("기준일 2026.03.20");
  });

  it("조회 시각도 기준일도 없으면 기본 문구를 표시한다", async () => {
    const view = await setup({
      stocks: [samsungIsa],
      storedQuotes: { "005930": quote("005930", 1, 0, 0, { baseDate: "", updatedAt: "x" }) },
    });

    expect(view.summary()[0][2]).toBe("최근 거래일 종가 기준 평가");
  });
});

describe("포트폴리오 비중", () => {
  it("종목, 계좌, 시장, 통화별로 큰 순서대로 표시한다", async () => {
    const view = await setup({ stocks: holdings });

    expect(allocations(view)).toEqual([
      {
        title: "종목별 비중",
        badge: "3개",
        empty: null,
        items: [
          ["삼성전자", "005930 · KOSPI", "82.0%", "1,275,000원"],
          ["카카오", "035720 · KOSPI", "11.6%", "180,000원"],
          ["에코프로비엠", "247540 · KOSDAQ", "6.4%", "100,000원"],
        ],
      },
      {
        title: "계좌별 배분",
        badge: "3개",
        empty: null,
        items: [
          ["ISA", "계좌별 평가금액", "72.3%", "1,125,000원"],
          ["일반계좌", "계좌별 평가금액", "21.2%", "330,000원"],
          ["연금저축", "계좌별 평가금액", "6.4%", "100,000원"],
        ],
      },
      {
        title: "시장별 배분",
        badge: "2개",
        empty: null,
        items: [
          ["KOSPI", "시장별 평가금액", "93.6%", "1,455,000원"],
          ["KOSDAQ", "시장별 평가금액", "6.4%", "100,000원"],
        ],
      },
      {
        title: "통화별 배분",
        badge: "1개",
        empty: null,
        items: [["KRW", "통화별 평가금액", "100.0%", "1,555,000원"]],
      },
    ]);
  });

  it("평가금액이 0인 항목은 빼고 0개로 표시한다", async () => {
    const view = await setup({
      stocks: [eco],
      storedQuotes: { "247540": quote("247540", 0, 0, 0) },
    });

    expect(view.summary()[0][1]).toBe("0원");
    expect(view.summary()[2][1]).toBe("-100,000원");
    allocations(view).forEach((card) => {
      expect(card.badge).toBe("0개");
      expect(card.empty).toBe("최근 종가 업데이트 후 비중을 표시합니다.");
    });
    // 종가가 0이면 표의 평가손익은 0으로 본다.
    expect(cells(view, 0)[2]).toEqual(["0.0%", "0원"]);
  });
});

describe("연간 한도", () => {
  const limitText = (view: View) =>
    view.limitCards().map((card) => ({
      numbers: [...card.querySelectorAll(".invest-limit-card--numbers strong")].map(view.text),
      usage: view.text(card.querySelector("p")),
      bar: card.querySelector("[role=progressbar]")!.getAttribute("aria-valuenow"),
    }));
  const save = (view: View, index: number) =>
    view.click(view.limitCards()[index].querySelector("button")!);

  it("올해 구매분만 더하고 초과를 표시한다", async () => {
    const view = await setup({
      stocks: [
        ...holdings,
        stock("g", "005930", "삼성전자", 100, 1000, null, { accountType: "ISA" }),
      ],
      limits: { ISA: 20000000, PENSION: 50000 },
    });

    expect(limitText(view)).toEqual([
      { numbers: ["700,000원", "19,300,000원"], usage: "사용률 3.5%", bar: "3.5" },
      { numbers: ["100,000원", "-50,000원"], usage: "사용률 200.0%", bar: "100" },
    ]);
    expect(view.limitCards()[1].querySelector(".tr strong")).toHaveClass("color-red");
  });

  it("한도가 없으면 안내를 표시한다", async () => {
    const view = await setup({ stocks: holdings });

    expect(limitText(view)[0]).toEqual({
      numbers: ["700,000원", "-"],
      usage: "한도를 입력해주세요.",
      bar: "0",
    });
  });

  it.each([
    ["0", "0", "()"],
    ["9999", "9,999", "(9,999원)"],
    ["10000", "10,000", "(1만원)"],
    ["0020000000원", "20,000,000", "(2천만원)"],
    ["123456789", "123,456,789", "(1억 2천3백4십5만원)"],
    ["100000000", "100,000,000", "(1억원)"],
    ["11110000", "11,110,000", "(천백십1만원)"],
    ["abc", "", ""],
  ])("한도 입력 %s", async (input, value, korean) => {
    const view = await setup();
    view.type(view.limitInput(0), input);

    expect(view.limitInput(0).value).toBe(value);
    expect(view.text(view.limitCards()[0].querySelector("label div"))).toBe(`연간 한도${korean}`);
  });

  it("저장하면 해당 계좌만 올해 한도로 보낸다", async () => {
    const view = await setup({ stocks: holdings });
    view.type(view.limitInput(0), "1400000");
    view.type(view.limitInput(1), "5");
    await save(view, 0);

    expect(mocks.calls).toEqual([["upsertInvestmentAccountLimit", 2026, "ISA", 1400000]]);
    expect(limitText(view)[0].usage).toBe("사용률 50.0%");
    expect(limitText(view)[1].usage).toBe("한도를 입력해주세요.");
  });

  it("빈 값은 0으로 저장한다", async () => {
    const view = await setup({ limits: { ISA: 100, PENSION: 0 } });
    view.type(view.limitInput(0), "");
    await save(view, 0);

    expect(mocks.calls).toEqual([["upsertInvestmentAccountLimit", 2026, "ISA", 0]]);
  });

  it("숫자가 아니면 알리고 저장하지 않는다", async () => {
    const view = await setup();
    view.type(view.limitInput(0), "9".repeat(400));
    await save(view, 0);

    expect(mocks.alert.mock.calls).toEqual([["연간 한도는 0원 이상의 금액으로 입력해주세요."]]);
    expect(mocks.calls).toEqual([]);
  });

  it.each([
    [new Error("저장 실패"), "저장 실패"],
    [null, "연간 한도 저장에 실패했습니다."],
  ])("저장에 실패하면 알리고 입력을 남긴다 (%s)", async (error, message) => {
    mocks.results.set("upsertInvestmentAccountLimit", () => Promise.reject(error));
    const view = await setup({ stocks: holdings });
    view.type(view.limitInput(0), "1000");
    await save(view, 0);

    expect(mocks.alert.mock.calls).toEqual([[message]]);
    expect(view.limitInput(0).value).toBe("1,000");
    expect(limitText(view)[0].usage).toBe("한도를 입력해주세요.");
  });
});

describe("정렬과 선택", () => {
  const original = ["삼성", "에코", "카카오", "가나다"];
  const list = [
    stock("1", "A", "삼성", 1, 100, null),
    stock("2", "B", "에코", 1, 300, null),
    stock("3", "C", "카카오", 1, 200, null),
    stock("4", "D", "가나다", 1, 400, null),
  ];
  const storedQuotes = {
    A: quote("A", 150, 3, 0), // 손익 50
    B: quote("B", 290, 9, 0), // 손익 -10
    C: quote("C", 500, -5, 0), // 손익 300
    D: quote("D", 400, 1, 0), // 손익 0
  };

  it.each([
    ["종목명 정렬", ["가나다", "삼성", "에코", "카카오"]],
    ["총 수익 정렬", ["에코", "가나다", "삼성", "카카오"]],
    ["총 금액 정렬", ["삼성", "카카오", "에코", "가나다"]],
    ["전일 대비 정렬", ["카카오", "가나다", "삼성", "에코"]],
  ])("%s: 오름차순, 내림차순, 해제", async (label, ascending) => {
    const view = await setup({ stocks: list, storedQuotes });
    const button = view.get(`button[aria-label="${label}"]`);

    await view.click(button);
    expect(view.rowNames()).toEqual(ascending);
    await view.click(button);
    expect(view.rowNames()).toEqual([...ascending].reverse());
    await view.click(button);
    expect(view.rowNames()).toEqual(original);
  });

  it("다른 열을 누르면 오름차순부터 시작한다", async () => {
    const view = await setup({ stocks: list, storedQuotes });
    await view.click(view.get('button[aria-label="종목명 정렬"]'));
    await view.click(view.get('button[aria-label="총 금액 정렬"]'));

    expect(view.rowNames()).toEqual(["삼성", "카카오", "에코", "가나다"]);
  });

  it("같은 값은 원래 순서를 유지하고, 선택이 없으면 첫 행을 따른다", async () => {
    const view = await setup({ stocks: list, storedQuotes: null });
    await view.click(view.get('button[aria-label="총 수익 정렬"]'));
    expect(view.rowNames()).toEqual(original);
    await view.click(view.get('button[aria-label="총 수익 정렬"]'));
    expect(view.rowNames()).toEqual(original);
    await view.click(view.get('button[aria-label="종목명 정렬"]'));
    expect(view.text(view.get(".invest-detail h4"))).toBe("가나다");
  });

  it("클릭과 Enter, Space로 종목을 고른다", async () => {
    const view = await setup({ stocks: holdings });
    expect(view.rows()[0]).toHaveAttribute("aria-pressed", "true");

    await view.click(view.rows()[2]);
    expect(view.text(view.get(".invest-detail h4"))).toBe("카카오");
    expect(view.rows()[2]).toHaveClass("is-selected");
    fireEvent.keyDown(view.rows()[3], { key: "Enter" });
    expect(view.text(view.get(".invest-detail h4"))).toBe("에코프로비엠");
    fireEvent.keyDown(view.rows()[0], { key: "a" });
    expect(view.text(view.get(".invest-detail h4"))).toBe("에코프로비엠");
    fireEvent.keyDown(view.rows()[0], { key: " " });
    expect(view.text(view.get(".invest-detail h4"))).toBe("삼성전자");
    expect(view.text(view.get(".invest-detail--header"))).toContain("005930 · KOSPI · ISA");
    expect(view.text(view.get(".invest-detail--header"))).toContain("보유 기록 2건");
    expect(view.text(view.get(".invest-detail--daily"))).toContain("+15,000원 (+1.4%)");
  });

  it("구매 기록은 구매일 최신순이고 구매일 없는 것은 생성 시각 최신순으로 뒤에 둔다", async () => {
    const same = (id: string, date: string | null, createdAt: string) =>
      stock(id, "A", "삼성", 1, 1000, date, { createdAt, memo: id });
    const view = await setup({
      stocks: [
        same("none-old", null, "2026-01-01"),
        same("old", "2025-01-01", "2026-01-01"),
        same("none-new", null, "2026-02-01"),
        same("new", "2026-01-01", "2026-01-01"),
      ],
      storedQuotes: null,
    });

    expect(view.purchases().map((item) => item[2])).toEqual(["new", "old", "none-new", "none-old"]);
    expect(view.purchases()[0]).toEqual(["2026-01-01", "1주 · 1,000원 · 1,000원", "new"]);
    expect(view.purchases()[2][0]).toBe("구매일 미입력");
    expect(view.text(view.get(".invest-detail--daily"))).toContain("최근 종가 업데이트 후 표시");
  });
});

describe("표시 속성", () => {
  const classes = (view: View, selector: string) =>
    view.all(selector).map((element) => element.className);
  const bars = (view: View, selector: string) =>
    view.all(`${selector} [role=progressbar]`).map((bar) => [
      bar.getAttribute("aria-label"),
      bar.getAttribute("aria-valuemin"),
      bar.getAttribute("aria-valuemax"),
      bar.getAttribute("aria-valuenow"),
      (bar.firstElementChild as HTMLElement).style.width,
    ]);

  it("요약의 손익 색상은 이익, 손실, 평가 전을 구분한다", async () => {
    const selector = ".invest-summary--item strong, .invest-summary--item > span.caption--md";
    const gain = await setup({ stocks: holdings });
    expect(classes(gain, selector)).toEqual([
      "title--md",
      "title--md color-red",
      "title--md color-red",
      "title--md color-red",
      "caption--md color-red",
    ]);
    gain.unmount();

    const loss = await setup({ stocks: [kakao] });
    expect(classes(loss, selector).slice(1)).toEqual([
      "title--md color-blue",
      "title--md color-blue",
      "title--md color-blue",
      "caption--md color-blue",
    ]);
    loss.unmount();

    const pending = await setup({ stocks: [unquoted] });
    expect(classes(pending, selector).slice(1)).toEqual([
      "title--md ",
      "title--md ",
      "title--md ",
      "caption--md color-gray",
    ]);
  });

  it("한도와 비중 막대에 이름과 범위를 표시한다", async () => {
    const view = await setup({ stocks: [eco, kakao], limits: { ISA: 0, PENSION: 50000 } });

    expect(view.text(view.get(".invest-limits--heading"))).toContain("2026년 입력 한도 기준");
    expect(view.limitCards().map((card) => view.text(card.querySelector("h4 + span")))).toEqual([
      "2026년",
      "2026년",
    ]);
    expect(view.limitCards()[0].querySelector(".tr strong")).not.toHaveClass("color-red");
    expect(bars(view, ".invest-limit-card")).toEqual([
      ["ISA 사용률", "0", "100", "0", "0%"],
      ["연금저축 사용률", "0", "100", "100", "100%"],
    ]);
    expect(bars(view, ".invest-allocation-card")[0]).toEqual([
      "카카오 비중 64.3%",
      "0",
      "100",
      "64.3",
      expect.stringMatching(/^64\.28/),
    ]);
  });

  it("표의 전일 대비 색상과 키 입력의 기본 동작 차단, 선택 해제를 유지한다", async () => {
    const view = await setup({ stocks: [...holdings, unquoted] });
    const daily = (index: number) =>
      [...view.rows()[index].querySelectorAll("td:nth-child(5) > *")].map((el) => el.className);

    expect(daily(0)).toEqual(["label--lg color-red", "caption--md color-red"]);
    expect(daily(2)).toEqual(["label--lg color-blue", "caption--md color-blue"]);
    expect(daily(4)).toEqual(["label--lg color-gray", "caption--md color-gray"]);
    expect(fireEvent.keyDown(view.rows()[1], { key: "a" })).toBe(true);
    expect(fireEvent.keyDown(view.rows()[1], { key: "Enter" })).toBe(false);
    expect(fireEvent.keyDown(view.rows()[2], { key: " " })).toBe(false);
    expect(view.rows().map((row) => row.getAttribute("aria-pressed"))).toEqual([
      "false",
      "false",
      "true",
      "false",
      "false",
    ]);
    expect(view.rows()[0]).not.toHaveClass("is-selected");
  });

  it("상세 지표를 종가가 있을 때와 없을 때로 나눠 표시한다", async () => {
    const view = await setup({ stocks: [kakao, unquoted] });
    const metrics = () =>
      view.all(".invest-detail--metrics > div").map((item) => [...item.children].map(view.text));
    const tones = () =>
      classes(view, ".invest-detail--daily strong.label--lg, .invest-detail--metrics > div:last-child strong");

    expect(metrics()).toEqual([
      ["보유 수량", "4주"],
      ["평균 매입가", "50,000원"],
      ["평가금액", "180,000원"],
      ["평가손익", "-20,000원"],
    ]);
    expect(tones()).toEqual(["label--lg color-blue", "label--lg color-blue"]);

    await view.click(view.rows()[1]);
    expect(metrics().slice(2)).toEqual([
      ["평가금액", "-"],
      ["평가손익", "-"],
    ]);
    expect(view.text(view.get(".invest-detail--daily"))).toBe(
      "최근 종가-전일 대비최근 종가 업데이트 후 표시",
    );
    expect(tones()).toEqual(["label--lg color-gray", "label--lg "]);
  });

  it("메모 없는 기록은 메모 줄을 그리지 않고, 누른 기록을 수정 폼에 채운다", async () => {
    const view = await setup({ stocks: holdings });
    expect(view.purchases().map((item) => item.length)).toEqual([3, 2]);

    await view.click(view.purchaseButton(1, "수정"));
    expect([view.date().value, view.quantity().value, view.price().value]).toEqual([
      "2025-11-10",
      "5",
      "60,000",
    ]);
  });
});
