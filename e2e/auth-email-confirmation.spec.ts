import { expect, test, type Page } from "@playwright/test";

// Supabase 응답을 모두 가로채므로 실제 프로젝트를 호출하지 않는다.
const mockSupabase = async (page: Page) => {
  const resends: string[] = [];

  await page.route("**/{auth,rest}/v1/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };

    if (route.request().method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers });
    }
    if (pathname.endsWith("/signup")) {
      return route.fulfill({
        headers,
        json: { id: "user-1", email: "hong@example.com", identities: [] },
      });
    }
    if (pathname.endsWith("/token")) {
      return route.fulfill({
        status: 400,
        headers,
        json: { code: 400, error_code: "email_not_confirmed", msg: "Email not confirmed" },
      });
    }
    if (pathname.endsWith("/resend")) {
      resends.push(route.request().postData() ?? "");
      return route.fulfill({ headers, json: {} });
    }
    return route.fulfill({ status: 401, headers, json: {} });
  });

  return resends;
};

const expectNoHorizontalOverflow = async (page: Page) => {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
};

test("session 없는 가입은 메일 확인 안내를 보여준다", async ({ page }, testInfo) => {
  await mockSupabase(page);
  await page.goto("/auth/signup");
  await page.waitForLoadState("networkidle");

  await page.getByLabel("이름").fill("홍길동");
  await page.getByLabel("이메일").fill("hong@example.com");
  await page.getByLabel("비밀번호", { exact: true }).fill("password123");
  await page.getByLabel("비밀번호 확인").fill("password123");
  await page.getByText("전체 동의").click();
  await page.getByRole("button", { name: "회원가입" }).click();

  const heading = page.getByRole("heading", { name: "메일을 확인해 주세요" });
  await expect(heading).toBeFocused();
  await expect(page.getByRole("button", { name: /인증 메일 다시 보내기 \(\d+초\)/ })).toBeDisabled();
  await expect(page.getByRole("link", { name: "로그인으로 이동" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath("signup-notice.png"), fullPage: true });
});

test("미인증 로그인은 안내와 재발송을 보여준다", async ({ page }, testInfo) => {
  const resends = await mockSupabase(page);
  await page.goto("/auth/login");
  await page.waitForLoadState("networkidle");

  await page.getByLabel("이메일").fill("hong@example.com");
  await page.getByLabel("비밀번호").fill("password123");
  await page.getByRole("button", { name: "로그인", exact: true }).click();

  await expect(page.locator(".auth-error-text")).toContainText("이메일 인증이 필요합니다.");
  await page.getByRole("button", { name: "인증 메일 다시 보내기" }).click();

  await expect(page.getByText(/인증 메일을 다시 요청했습니다/)).toBeVisible();
  await expect(page.getByRole("button", { name: /인증 메일 다시 보내기 \(\d+초\)/ })).toBeDisabled();
  expect(resends).toHaveLength(1);
  expect(JSON.parse(resends[0])).toMatchObject({ type: "signup", email: "hong@example.com" });
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath("login-unconfirmed.png"), fullPage: true });
});
