import { expect, test, type Page } from "@playwright/test";

type Violation = { directive: string; blocked: string; page: string };

const PUBLIC_PATHS = [
  "/",
  "/auth/login",
  "/auth/signup",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/legal/terms",
  "/legal/privacy",
];

const APP_PATHS = [
  "/app",
  "/app/analysis",
  "/app/invest",
  "/app/mypage",
  "/app/inquiries",
];

// 테스트가 실제 분석 데이터를 보내거나 운영 DB에 쓰지 않게 외부 요청을 가로챈다.
// CSP 검사는 가로채기보다 먼저라 위반은 그대로 잡힌다.
const stubExternalWrites = (page: Page) =>
  page.route(
    /^https:\/\/([^/]*\.)?(google-analytics\.com|google\.com|google\.co\.kr|doubleclick\.net|googlesyndication\.com|supabase\.co)\//,
    (route) => route.fulfill({ status: 204, body: "" }),
  );

const collectViolations = async (page: Page) => {
  const violations: Violation[] = [];
  const consoleErrors: string[] = [];

  await page.exposeFunction("reportViolation", (violation: Violation) => {
    violations.push(violation);
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      (window as unknown as { reportViolation: (value: unknown) => void }).reportViolation({
        directive: event.effectiveDirective,
        blocked: event.blockedURI,
        page: location.pathname,
      });
    });
  });
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().includes("Content Security Policy")) {
      consoleErrors.push(message.text());
    }
  });

  return { violations, consoleErrors };
};

const visit = async (page: Page, path: string) => {
  await page.goto(path);
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  // 외부 스크립트와 글꼴, 차트가 요청되도록 네트워크가 잠잠해질 때까지 기다린다.
  // 개발 서버는 HMR·컴파일 때문에 잠잠해지지 않을 수 있어 상한을 둔다.
  await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
};

test.beforeEach(async ({ page }) => {
  await stubExternalWrites(page);
});

test("공개 페이지와 데모 화면에서 CSP 위반이 없다", async ({ page }) => {
  test.setTimeout(180_000);
  const { violations, consoleErrors } = await collectViolations(page);

  for (const path of PUBLIC_PATHS) await visit(page, path);

  await page.goto("/auth/login");
  await page.getByRole("button", { name: "데모 체험하기" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "대시보드" })).toBeVisible();
  // 로딩 애니메이션을 받는 중에 새로 이동하면 WASM 요청이 끊겨 라이브러리가 CDN 대체 주소를
  // 시도하고 차단 기록이 남는다. 클라이언트 이동은 load 상태가 바뀌지 않아 시간으로 기다린다.
  await page.waitForTimeout(3000);
  for (const path of APP_PATHS) await visit(page, path);

  expect(violations).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("허용하지 않은 출처로의 요청은 차단한다", async ({ page }) => {
  const { violations } = await collectViolations(page);
  await page.goto("/auth/login");

  const result = await page.evaluate(() =>
    fetch("https://blocked.example.com/").then(
      () => "sent",
      () => "blocked",
    ),
  );

  expect(result).toBe("blocked");
  await expect
    .poll(() => violations)
    .toContainEqual(
      expect.objectContaining({
        directive: "connect-src",
        blocked: expect.stringContaining("blocked.example.com"),
      }),
    );
});
