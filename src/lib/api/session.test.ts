import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getUser, isDemoModeEnabled } = vi.hoisted(() => ({
  getUser: vi.fn(),
  isDemoModeEnabled: vi.fn(),
}));

vi.mock("@/lib/supabase/client", () => ({ supabase: { auth: { getUser } } }));
vi.mock("@/lib/demo", () => ({ isDemoModeEnabled }));

let session: typeof import("./session");
const replace = vi.fn();
const visit = (pathname: string) => vi.stubGlobal("location", { pathname, replace });
const noUser = (error: unknown) => getUser.mockResolvedValue({ data: { user: null }, error });
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("requireUser", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    isDemoModeEnabled.mockReturnValue(false);
    visit("/app/invest");
    // 이동 여부는 모듈 상태라 테스트마다 새로 불러온다.
    vi.resetModules();
    session = await import("./session");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("사용자가 있으면 돌려준다", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });

    await expect(session.requireUser()).resolves.toEqual({ id: "user-1" });
    expect(replace).not.toHaveBeenCalled();
  });

  it.each([
    ["세션 없음", new AuthSessionMissingError()],
    ["거절된 토큰", new AuthApiError("invalid JWT", 403, "bad_jwt")],
    ["폐기된 갱신 토큰", new AuthApiError("Invalid Refresh Token", 400, "refresh_token_not_found")],
  ])("%s이면 동시에 실패해도 로그인 화면으로 한 번만 이동한다", async (_name, error) => {
    noUser(error);

    const results = await Promise.allSettled([session.requireUser(), session.requireUser()]);

    expect(results.map((result) => result.status)).toEqual(["rejected", "rejected"]);
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith("/auth/login");
  });

  it.each([
    ["네트워크 오류", new AuthRetryableFetchError("Failed to fetch", 0)],
    ["게이트웨이 오류", new AuthRetryableFetchError("Bad gateway", 502)],
    ["서버 오류", new AuthApiError("boom", 500, "unexpected_failure")],
    ["요청 제한", new AuthApiError("slow down", 429, "over_request_rate_limit")],
  ])("%s는 만료로 취급하지 않는다", async (_name, error) => {
    noUser(error);

    await expect(session.requireUser()).rejects.not.toThrow(error.message);
    expect(replace).not.toHaveBeenCalled();
  });

  it.each(["/auth/login", "/auth/signup", "/auth/reset-password", "/", "/apple"])(
    "%s에서는 이동하지 않는다",
    async (pathname) => {
      visit(pathname);
      noUser(new AuthSessionMissingError());

      await expect(session.requireUser()).rejects.toThrow("로그인이 필요합니다.");
      expect(replace).not.toHaveBeenCalled();
    },
  );

  it("데모 모드에서는 이동하지 않는다", async () => {
    isDemoModeEnabled.mockReturnValue(true);
    noUser(new AuthSessionMissingError());

    await expect(session.requireUser()).rejects.toThrow();
    expect(replace).not.toHaveBeenCalled();
  });

  it("toDataError는 원문 대신 안전한 문구를 쓰고 code를 보존한다", () => {
    const cause = { message: 'new row violates row-level security policy for table "expenses"', code: "42501" };

    expect(session.toDataError(cause)).toMatchObject({
      message: "접근 권한이 없습니다.",
      code: "42501",
      cause,
    });
    expect(getUser).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it.each([
    [{ message: "duplicate key value violates unique constraint", code: "23505" }, "이미 등록된 항목입니다."],
    [{ message: "TypeError: Failed to fetch", code: "" }, "네트워크 연결을 확인한 뒤 다시 시도해주세요."],
    [{ message: "custom_category_favorite_limit", code: "P0001" }, "자주 쓰는 카테고리는 유형별로 5개까지 지정할 수 있습니다."],
    [{ message: "column secret_column does not exist", code: "42703" }, "요청을 처리하지 못했습니다. 잠시 후 다시 시도해주세요."],
    [{ message: "user_row_limit_exceeded", code: "P0001" }, "저장할 수 있는 항목 수를 넘었습니다. 필요 없는 항목을 삭제한 뒤 다시 시도해주세요."],
    [{ message: "inquiry_daily_limit_exceeded", code: "P0001" }, "문의는 24시간 동안 10건까지 등록할 수 있습니다. 나중에 다시 시도해주세요."],
    [{ message: 'new row for relation "expenses" violates check constraint "expenses_memo_length_check"', code: "23514" }, "입력한 값이 허용 범위를 벗어났습니다. 글자 수와 입력한 값을 확인해주세요."],
  ])("%o는 %s", (cause, message) => {
    expect(session.toDataError(cause).message).toBe(message);
  });

  it("JWT 거절 응답은 세션을 다시 확인해 거절된 경우에만 이동한다", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    session.toDataError({ message: "JWT expired", code: "PGRST303" });
    await settle();
    expect(replace).not.toHaveBeenCalled();

    noUser(new AuthRetryableFetchError("Failed to fetch", 0));
    session.toDataError({ message: "JWT expired", code: "PGRST303" });
    await settle();
    expect(replace).not.toHaveBeenCalled();

    noUser(new AuthSessionMissingError());
    session.toDataError({ message: "JWT expired", code: "PGRST303" });
    await settle();
    expect(replace).toHaveBeenCalledWith("/auth/login");
  });
});
