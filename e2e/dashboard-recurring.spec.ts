import { expect, test, type Locator, type Page } from "@playwright/test";

// 오늘 날짜에 따라 결과가 달라지지 않게 브라우저 시계를 고정한 시점에서 시작한다.
const NOW = new Date("2026-03-10T09:00:00");

// 데모 기본 내역 대신 이번 달이 비어 있는 상태로 시작한다.
// 오래된 저축 1건은 데모 적금 자동 추가를 막는 용도다.
const EMPTY_SEED = [
  {
    id: "seed-old-savings",
    user_id: "demo-user",
    amount: 1000,
    type: "expense",
    entry_type: "savings",
    category: "📩저축",
    memo: "지난 기록",
    date: "2020-01-15",
    created_at: "2020-01-15T09:00:00.000Z",
  },
];

// 실제 분석 데이터를 보내거나 운영 DB에 쓰지 않게 외부 요청을 가로챈다.
const stubExternalWrites = (page: Page) =>
  page.route(
    /^https:\/\/([^/]*\.)?(googletagmanager\.com|google-analytics\.com|google\.com|google\.co\.kr|doubleclick\.net|googlesyndication\.com|supabase\.co)\//,
    (route) => route.fulfill({ status: 204, body: "" }),
  );

const openDashboard = async (page: Page, seed: unknown[] | null = EMPTY_SEED) => {
  await stubExternalWrites(page);
  await page.clock.install({ time: NOW });

  if (seed) {
    await page.addInitScript((entries) => {
      if (localStorage.getItem("money-book:demo-mode")) return;
      localStorage.setItem("money-book:demo-mode", "true");
      localStorage.setItem("money-book:demo-data-version", "3");
      localStorage.setItem("money-book:demo-expenses", JSON.stringify(entries));
      document.cookie = "money-book-demo-mode=true; Path=/; SameSite=Lax";
    }, seed);
    await page.goto("/app");
  } else {
    await page.goto("/auth/login");
    await page.getByRole("button", { name: "데모 체험하기" }).click();
  }

  await expect(page.getByRole("heading", { name: "대시보드" })).toBeVisible();
  await expect(page.getByText("대시보드를 불러오는 중입니다")).toHaveCount(0);
};

const entryCard = (page: Page) => page.locator(".main-overview--form-card");
const savingsCard = (page: Page) => page.locator(".main-overview--savings");
const fixedCard = (page: Page) => page.locator(".main-overview--fix");

// 새로고침 직후에는 Next 스트리밍의 숨은 사본(<div hidden id="S:0">)도 잡혀 보이는 요소만 고른다.
const summaryCard = (page: Page, title: string) =>
  page
    .locator(".main-overview-card article")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) })
    .filter({ visible: true });

const expectSummary = async (
  page: Page,
  expected: { remaining: string; income: string; expense: string; assets: string },
) => {
  const value = (title: string) => summaryCard(page, title).locator(".main-overview--num");

  await expect(value("현재 남은 돈")).toHaveText(expected.remaining);
  await expect(value("이번 달 수입")).toHaveText(expected.income);
  await expect(value("이번 달 지출")).toHaveText(expected.expense);
  await expect(value("저축/투자")).toHaveText(expected.assets);
  await expect(
    page.locator(".dashboard-expected-balance .main-overview--num").filter({ visible: true }),
  ).toHaveText(expected.remaining);
};

const confirmDialog = async (page: Page, message: string, button = "확인") => {
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(message);
  await dialog.getByRole("button", { name: button, exact: true }).click();
  await expect(dialog).toHaveCount(0);
};

const goMonth = async (page: Page, direction: "이전 달" | "다음 달", label: string) => {
  await page.getByRole("button", { name: direction, exact: true }).click();
  await expect(page.locator(".main-overview--calendar-nav")).toContainText(label);
};

const addEntry = async (page: Page, type: "지출" | "수입", amount: string, memo: string) => {
  const form = entryCard(page);
  await form.getByRole("tab", { name: type, exact: true }).click();
  await form.getByLabel("금액").fill(amount);
  await form.getByLabel("메모").fill(memo);
  await form.getByRole("button", { name: "내역 추가" }).click();
  await expect(
    page.locator(".main-detail tbody tr").filter({ hasText: memo }),
  ).toHaveCount(1);
};

const addSavings = async (
  page: Page,
  values: { amount: string; day: string; maturity: string; initial: string; name: string },
) => {
  const card = savingsCard(page);
  await card.getByLabel("납입 금액").fill(values.amount);
  await card.getByLabel("납입일").selectOption(values.day);
  await card.locator("#savings-maturity-date").fill(values.maturity);
  await card.getByLabel("현재 금액").fill(values.initial);
  await card.getByLabel("적금 이름").fill(values.name);
  await card.getByRole("button", { name: "적금 추가" }).click();
  await expect(savingsRow(page, values.name)).toHaveCount(1);
};

const addFixedExpense = async (
  page: Page,
  values: { amount: string; day: string; end: string; name: string },
) => {
  const card = fixedCard(page);
  await card.getByLabel("지출 금액").fill(values.amount);
  await card.getByLabel("지출일").selectOption(values.day);
  await card.locator("#fixed-expense-end-date").fill(values.end);
  await card.getByPlaceholder("지출명").fill(values.name);
  await card.getByRole("button", { name: "고정지출 추가" }).click();
  await expect(fixedRow(page, values.name)).toHaveCount(1);
};

const savingsRow = (page: Page, name: string) =>
  savingsCard(page).locator("tbody tr").filter({ hasText: name });
const fixedRow = (page: Page, name: string) =>
  fixedCard(page).locator("tbody tr").filter({ hasText: name });

const expectCells = (row: Locator, cells: (string | RegExp)[]) =>
  expect(row.locator("td")).toContainText(cells);

const togglePause = async (
  page: Page,
  row: Locator,
  menuName: string,
  itemName: string,
  message: string,
) => {
  await row.getByRole("button", { name: menuName }).click();
  await row.getByRole("menuitem", { name: itemName, exact: true }).click();
  await confirmDialog(page, message);
};

test("데모 기본 내역의 이번 달 요약 금액", async ({ page }) => {
  await openDashboard(page, null);

  await expectSummary(page, {
    remaining: "2,158,000원",
    income: "3,480,000원",
    expense: "402,000원",
    assets: "920,000원",
  });
  await expect(summaryCard(page, "이번 달 수입")).toContainText("총 2건 · 평균 1,740,000원");
  await expect(summaryCard(page, "이번 달 지출")).toContainText("총 6건 · 평균 67,000원");
  await expectCells(savingsRow(page, "비상금 적금"), [
    "적금",
    "비상금 적금",
    "50만원",
    "50만원",
    "매월 15일",
    "26.9.15",
  ]);
  await expectCells(fixedRow(page, "휴대폰 요금"), [
    "휴대폰 요금",
    "매월 25일",
    "59,000원",
    "26.3.25",
    "26.8.25",
  ]);
});

test("내역을 추가·수정·삭제하면 요약 금액이 바뀐다", async ({ page }) => {
  await openDashboard(page);
  await expectSummary(page, { remaining: "0원", income: "0원", expense: "0원", assets: "0원" });

  await addEntry(page, "수입", "3000000", "월급");
  await addEntry(page, "지출", "50000", "장보기");
  await expectSummary(page, {
    remaining: "2,950,000원",
    income: "3,000,000원",
    expense: "50,000원",
    assets: "0원",
  });

  const form = entryCard(page);
  await form.getByRole("tab", { name: "수정", exact: true }).click();
  await expect(form.getByLabel("금액")).toHaveValue("50,000");
  await form.getByLabel("금액").fill("70000");
  await form.getByRole("button", { name: "수정 저장" }).click();
  await expectSummary(page, {
    remaining: "2,930,000원",
    income: "3,000,000원",
    expense: "70,000원",
    assets: "0원",
  });

  await page.reload();
  await expectSummary(page, {
    remaining: "2,930,000원",
    income: "3,000,000원",
    expense: "70,000원",
    assets: "0원",
  });

  await form.getByRole("tab", { name: "수정", exact: true }).click();
  await expect(form.getByLabel("금액")).toHaveValue("70,000");
  await form.getByRole("button", { name: "삭제", exact: true }).click();
  await confirmDialog(page, "선택한 내역을 삭제할까요?");
  await expectSummary(page, {
    remaining: "3,000,000원",
    income: "3,000,000원",
    expense: "0원",
    assets: "0원",
  });

  await page.getByText("삭제 가능한 내역 전체 선택").locator("xpath=ancestor::label").click();
  await page.getByRole("button", { name: "선택 삭제", exact: true }).click();
  await confirmDialog(page, "선택한 내역 1건을 삭제할까요?", "삭제");
  await expectSummary(page, { remaining: "0원", income: "0원", expense: "0원", assets: "0원" });
});

test("적금을 추가·수정하면 선택 월 이후 납입액이 바뀐다", async ({ page }) => {
  await openDashboard(page);
  await addEntry(page, "수입", "3000000", "월급");
  await addSavings(page, {
    amount: "100000",
    day: "15",
    maturity: "2026-06-15",
    initial: "500000",
    name: "여행 적금",
  });

  await expectSummary(page, {
    remaining: "2,900,000원",
    income: "3,000,000원",
    expense: "0원",
    assets: "100,000원",
  });
  await expectCells(savingsRow(page, "여행 적금"), [
    "적금",
    "여행 적금",
    "10만원",
    "50만원",
    "매월 15일",
    "26.6.15",
  ]);

  const card = savingsCard(page);
  await card.getByRole("tab", { name: "수정", exact: true }).click();
  await expect(card.getByLabel("납입 금액")).toHaveValue("100,000");
  await card.getByLabel("납입 금액").fill("150000");
  await card.getByRole("button", { name: "수정 저장" }).click();
  await expectSummary(page, {
    remaining: "2,850,000원",
    income: "3,000,000원",
    expense: "0원",
    assets: "150,000원",
  });

  // 다음 달부터 변경하면 이번 달 금액은 그대로다.
  await card.getByRole("tab", { name: "수정", exact: true }).click();
  await card.getByText("이번 달 부터 변경").click();
  await confirmDialog(page, "3월이 아닌 4월 부터 납입금액이 변경됩니다.");
  await card.getByLabel("납입 금액").fill("200000");
  await card.getByRole("button", { name: "수정 저장" }).click();
  await expect(card.getByRole("button", { name: "적금 추가" })).toBeVisible();

  // 저장 뒤에는 첫 납입일이 있는 4월로 이동한다.
  await expect(page.locator(".main-overview--calendar-nav")).toContainText("2026.04");
  await expectSummary(page, {
    remaining: "-200,000원",
    income: "0원",
    expense: "0원",
    assets: "200,000원",
  });
  await goMonth(page, "이전 달", "2026.03");
  await expectSummary(page, {
    remaining: "2,850,000원",
    income: "3,000,000원",
    expense: "0원",
    assets: "150,000원",
  });
});

test("31일 납입 적금은 말일이 짧은 달에 말일로 잡힌다", async ({ page }) => {
  await openDashboard(page);
  await addSavings(page, {
    amount: "100000",
    day: "31",
    maturity: "2026-05-31",
    initial: "0",
    name: "말일 적금",
  });

  const detailRow = page.locator(".main-detail tbody tr").filter({ hasText: "말일 적금" });
  await expect(detailRow).toContainText("26.3.31");
  await goMonth(page, "다음 달", "2026.04");
  await expect(detailRow).toContainText("26.4.30");
  await goMonth(page, "다음 달", "2026.05");
  await expect(detailRow).toContainText("26.5.31");
  await goMonth(page, "다음 달", "2026.06");
  await expect(detailRow).toHaveCount(0);
  await expect(savingsCard(page)).toContainText("등록된 적금이 없습니다.");
});

test("적금을 이번 달 일시정지하고 삭제한다", async ({ page }) => {
  await openDashboard(page);
  await addEntry(page, "수입", "3000000", "월급");
  await addSavings(page, {
    amount: "100000",
    day: "15",
    maturity: "2026-06-15",
    initial: "0",
    name: "여행 적금",
  });

  const row = savingsRow(page, "여행 적금");
  await togglePause(page, row, "적금 메뉴 열기", "이번 달 일시정지", "이번 달 적금 납입을 일시정지할까요?");
  await expect(row).toContainText("일시정지");
  const paused = {
    remaining: "3,000,000원",
    income: "3,000,000원",
    expense: "0원",
    assets: "0원",
  };
  await expectSummary(page, paused);

  // 현재 동작 고정: 메모 방식 적금은 "일시정지 취소"를 눌러도 일시정지 상태가 유지된다.
  await togglePause(
    page,
    row,
    "적금 메뉴 열기",
    "이번 달 일시정지 취소",
    "이번 달 적금 납입을 일시정지할까요?",
  );
  await expect(row).toContainText("일시정지");
  await expectSummary(page, paused);

  await goMonth(page, "다음 달", "2026.04");
  await expectSummary(page, {
    remaining: "-100,000원",
    income: "0원",
    expense: "0원",
    assets: "100,000원",
  });
  await goMonth(page, "이전 달", "2026.03");

  const card = savingsCard(page);
  await card.getByRole("tab", { name: "수정", exact: true }).click();
  await card.getByRole("button", { name: "삭제", exact: true }).click();
  await confirmDialog(page, "선택한 적금과 예정 납입 내역을 모두 삭제할까요?");
  await expect(card).toContainText("등록된 적금이 없습니다.");
  await expectSummary(page, paused);
  await goMonth(page, "다음 달", "2026.04");
  await expectSummary(page, { remaining: "0원", income: "0원", expense: "0원", assets: "0원" });
});

const addMaturitySavings = async (page: Page) => {
  await openDashboard(page);
  await addSavings(page, {
    amount: "100000",
    day: "15",
    maturity: "2026-06-15",
    initial: "0",
    name: "여행 적금",
  });
};

const matureSavings = async (page: Page, button: "납입함" | "납입 안 함") => {
  await savingsRow(page, "여행 적금").getByRole("button", { name: "만기 처리" }).click();
  await page.getByRole("dialog").getByRole("button", { name: button, exact: true }).click();
};

const nothing = { remaining: "0원", income: "0원", expense: "0원", assets: "0원" };
const onePayment = { remaining: "-100,000원", income: "0원", expense: "0원", assets: "100,000원" };

test("적금 만기 처리: 납입함", async ({ page }) => {
  await addMaturitySavings(page);
  await matureSavings(page, "납입함");

  await expectSummary(page, onePayment);
  await expectCells(savingsRow(page, "여행 적금"), [
    "적금",
    "여행 적금",
    "10만원",
    "0원",
    "매월 15일",
    "26.3.15",
    "만기 월 납입 수정",
  ]);
  await goMonth(page, "다음 달", "2026.04");
  await expectSummary(page, nothing);
});

test("적금 만기 처리: 납입 안 함", async ({ page }) => {
  await addMaturitySavings(page);

  // 첫 납입월에는 남길 납입 내역이 없어 처리되지 않는다.
  await matureSavings(page, "납입 안 함");
  await confirmDialog(page, "남길 납입 내역이 없습니다.");
  await expectSummary(page, onePayment);

  await goMonth(page, "다음 달", "2026.04");
  await matureSavings(page, "납입 안 함");
  await expectSummary(page, nothing);
  await expect(savingsCard(page)).toContainText("등록된 적금이 없습니다.");
  await goMonth(page, "이전 달", "2026.03");
  await expectSummary(page, onePayment);
  await expectCells(savingsRow(page, "여행 적금"), [
    "적금",
    "여행 적금",
    "10만원",
    "0원",
    "매월 15일",
    "26.3.15",
  ]);
});

test("고정지출을 추가·수정·일시정지·종료·삭제한다", async ({ page }) => {
  await openDashboard(page);
  await addEntry(page, "수입", "3000000", "월급");
  await addFixedExpense(page, {
    amount: "30000",
    day: "25",
    end: "2026-06-25",
    name: "통신비",
  });

  const amounts = (remaining: string, expense: string) => ({
    remaining,
    income: "3,000,000원",
    expense,
    assets: "0원",
  });
  const row = fixedRow(page, "통신비");
  await expectSummary(page, amounts("2,970,000원", "30,000원"));
  await expectCells(row, ["통신비", "매월 25일", "30,000원", "26.3.25", "26.6.25", "종료"]);

  const card = fixedCard(page);
  await card.getByRole("tab", { name: "수정", exact: true }).click();
  await expect(card.getByLabel("지출 금액")).toHaveValue("30,000");
  await card.getByLabel("지출 금액").fill("40000");
  await card.getByRole("button", { name: "수정 저장" }).click();
  await expectSummary(page, amounts("2,960,000원", "40,000원"));
  await expectCells(row, ["통신비", "매월 25일", "40,000원"]);

  await togglePause(page, row, "고정지출 메뉴 열기", "이번 달 일시정지", "이번 달 고정지출을 일시정지할까요?");
  await expect(row).toContainText("일시정지");
  await expectSummary(page, amounts("3,000,000원", "0원"));

  // 현재 동작 고정: 메모 방식 고정지출은 "일시정지 취소"를 눌러도 일시정지 상태가 유지된다.
  await togglePause(
    page,
    row,
    "고정지출 메뉴 열기",
    "이번 달 일시정지 취소",
    "이번 달 고정지출을 일시정지할까요?",
  );
  await expect(row).toContainText("일시정지");
  await expectSummary(page, amounts("3,000,000원", "0원"));

  await row.getByRole("button", { name: "종료", exact: true }).click();
  await confirmDialog(page, "고정지출을 종료하시겠습니까?");
  await expect(row.getByRole("button", { name: "종료됨" })).toBeDisabled();
  // 종료 처리는 남긴 내역의 메모를 새로 써서 일시정지 표시가 사라진다.
  await expectSummary(page, amounts("2,960,000원", "40,000원"));
  await goMonth(page, "다음 달", "2026.04");
  await expectSummary(page, { remaining: "0원", income: "0원", expense: "0원", assets: "0원" });
  await goMonth(page, "이전 달", "2026.03");

  await card.getByRole("tab", { name: "수정", exact: true }).click();
  await card.getByRole("button", { name: "삭제", exact: true }).click();
  await confirmDialog(page, "선택한 고정지출과 예정 지출 내역을 모두 삭제할까요?");
  await expect(card).toContainText("등록된 고정지출이 없습니다.");
  await expectSummary(page, amounts("3,000,000원", "0원"));
});
