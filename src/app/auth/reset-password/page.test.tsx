import { AuthSessionMissingError } from "@supabase/supabase-js";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  replace,
  getSession,
  updateUser,
  signOut,
  exchangeCodeForSession,
  discardAuthHash,
  disableDemoMode,
  hasPasswordRecovery,
  clearPasswordRecovery,
  mockSearchParams,
} = vi.hoisted(() => ({
  replace: vi.fn(),
  getSession: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  discardAuthHash: vi.fn(),
  disableDemoMode: vi.fn(),
  hasPasswordRecovery: vi.fn(),
  clearPasswordRecovery: vi.fn(),
  mockSearchParams: { current: new URLSearchParams("") },
}));

vi.mock("next/image", () => ({ default: () => null }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => mockSearchParams.current,
}));
vi.mock("@/lib/demo", () => ({ disableDemoMode }));
vi.mock("@/lib/supabase/auth-url", () => ({ discardAuthHash }));
vi.mock("@/lib/supabase/recovery", () => ({ hasPasswordRecovery, clearPasswordRecovery }));
vi.mock("@/lib/supabase/client", () => ({
  supabase: { auth: { getSession, updateUser, signOut, exchangeCodeForSession } },
}));

import ResetPasswordPage from "./page";

const withSession = () => {
  getSession.mockResolvedValue({ data: { session: { user: { id: "user-1" } } } });
};

const withoutSession = () => {
  getSession.mockResolvedValue({ data: { session: null } });
};

describe("ResetPasswordPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams.current = new URLSearchParams("");
    discardAuthHash.mockReturnValue(false);
    // 기본값은 복구 링크를 이 방문에서 연 상태다. 아닌 경우는 각 테스트가 덮어쓴다.
    hasPasswordRecovery.mockReturnValue(true);
    updateUser.mockResolvedValue({ error: null });
    signOut.mockResolvedValue({ error: null });
  });

  it("shows the expired notice with a retry link when no session exists", async () => {
    withoutSession();
    render(<ResetPasswordPage />);

    expect(await screen.findByText("링크가 만료되었어요")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "다시 요청하기" })).toHaveAttribute(
      "href",
      "/auth/forgot-password",
    );
  });

  it("treats a hash-token link as expired and never turns it into a session", async () => {
    // 해시 토큰은 이 브라우저가 시작한 흐름이 아니므로 세션으로 쓰지 않는다.
    discardAuthHash.mockReturnValue(true);
    withoutSession();
    render(<ResetPasswordPage />);

    expect(await screen.findByText("링크가 만료되었어요")).toBeInTheDocument();
    expect(discardAuthHash).toHaveBeenCalled();
  });

  it("shows the form when the SDK already consumed the link", async () => {
    // detectSessionInUrl이 먼저 처리하면 해시 소비는 false를 반환하지만
    // 세션은 이미 존재한다. 이 경우를 만료로 오판하면 안 된다.
    withSession();
    render(<ResetPasswordPage />);

    expect(await screen.findByLabelText("새 비밀번호")).toBeInTheDocument();
  });

  it("does not open the form for an existing session without recovery evidence", async () => {
    // 로그인된 브라우저에서 링크 없이 주소를 직접 열어도 비밀번호 폼이 열리면 안 된다.
    hasPasswordRecovery.mockReturnValue(false);
    withSession();
    render(<ResetPasswordPage />);

    expect(await screen.findByText("링크가 만료되었어요")).toBeInTheDocument();
    expect(screen.queryByLabelText("새 비밀번호")).not.toBeInTheDocument();
  });

  it("does not open the form when the code fails and only an old session remains", async () => {
    mockSearchParams.current = new URLSearchParams("code=bad");
    hasPasswordRecovery.mockReturnValue(false);
    exchangeCodeForSession.mockResolvedValue({ data: {}, error: new Error("invalid code") });
    withSession();
    render(<ResetPasswordPage />);

    expect(await screen.findByText("링크가 만료되었어요")).toBeInTheDocument();
  });

  it("opens the form when the SDK consumed the code before the page did", async () => {
    // SDK가 코드를 먼저 소비하면 직접 교환은 실패하지만 복구 신호가 기록되어 있다.
    mockSearchParams.current = new URLSearchParams("code=abc123");
    hasPasswordRecovery.mockReturnValue(true);
    exchangeCodeForSession.mockResolvedValue({ data: {}, error: new Error("already used") });
    withSession();
    render(<ResetPasswordPage />);

    expect(await screen.findByLabelText("새 비밀번호")).toBeInTheDocument();
  });

  it("opens the form when this visit's code exchange succeeds", async () => {
    mockSearchParams.current = new URLSearchParams("code=abc123");
    hasPasswordRecovery.mockReturnValue(false);
    exchangeCodeForSession.mockResolvedValue({ data: {}, error: null });
    withSession();
    render(<ResetPasswordPage />);

    expect(await screen.findByLabelText("새 비밀번호")).toBeInTheDocument();
  });

  it("exchanges the code param for a session when arriving via ?code=", async () => {
    mockSearchParams.current = new URLSearchParams("code=abc123");
    withSession();
    exchangeCodeForSession.mockResolvedValue({ data: {}, error: null });
    render(<ResetPasswordPage />);

    expect(await screen.findByLabelText("새 비밀번호")).toBeInTheDocument();
    expect(exchangeCodeForSession).toHaveBeenCalledWith("abc123");
    expect(discardAuthHash).not.toHaveBeenCalled();
  });

  it("rejects a password that breaks the rule", async () => {
    withSession();
    render(<ResetPasswordPage />);

    fireEvent.change(await screen.findByLabelText("새 비밀번호"), {
      target: { value: "abcdefgh" },
    });
    fireEvent.change(screen.getByLabelText("새 비밀번호 확인"), {
      target: { value: "abcdefgh" },
    });
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 변경" }));

    expect(
      screen.getByText("비밀번호는 8자 이상이며 영문과 숫자를 모두 포함해야 합니다."),
    ).toBeInTheDocument();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("rejects mismatched passwords", async () => {
    withSession();
    render(<ResetPasswordPage />);

    fireEvent.change(await screen.findByLabelText("새 비밀번호"), {
      target: { value: "password123" },
    });
    fireEvent.change(screen.getByLabelText("새 비밀번호 확인"), {
      target: { value: "password124" },
    });
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 변경" }));

    expect(screen.getByText("비밀번호가 일치하지 않습니다.")).toBeInTheDocument();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("updates the password and revokes other sessions", async () => {
    withSession();
    render(<ResetPasswordPage />);

    fireEvent.change(await screen.findByLabelText("새 비밀번호"), {
      target: { value: "password123" },
    });
    fireEvent.change(screen.getByLabelText("새 비밀번호 확인"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 변경" }));

    await waitFor(() => {
      expect(updateUser).toHaveBeenCalledWith({ password: "password123" });
    });
    // 유출을 의심해 재설정하는 경우 다른 기기 세션이 남으면 의미가 없다.
    expect(signOut).toHaveBeenCalledWith({ scope: "others" });
    expect(await screen.findByText("비밀번호가 변경되었습니다")).toBeInTheDocument();
  });

  it("shows a calmer notice when revoking other sessions fails after the password change", async () => {
    withSession();
    signOut.mockResolvedValue({ error: new Error("revoke failed") });
    render(<ResetPasswordPage />);

    fireEvent.change(await screen.findByLabelText("새 비밀번호"), {
      target: { value: "password123" },
    });
    fireEvent.change(screen.getByLabelText("새 비밀번호 확인"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 변경" }));

    // 비밀번호 변경은 이미 성공했으므로 실패로 보고해서는 안 된다.
    expect(await screen.findByText("비밀번호가 변경되었습니다")).toBeInTheDocument();
    expect(
      screen.getByText("다른 기기에 남아 있던 로그인이 아직 해제되지 않았을 수 있습니다."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("비밀번호를 변경하지 못했습니다. 잠시 후 다시 시도해주세요."),
    ).not.toBeInTheDocument();
  });

  it("consumes the recovery link exactly once even though the effect could rerun", async () => {
    // 이 테스트가 실제로 검증하는 것: 마운트 이펙트는 링크 진입 시 세션을
    // 딱 한 번만 확인한다(getSession 1회 호출). initialCode가 useState
    // 초기값으로 고정되어 있어 이펙트는 재실행되지 않으므로, 이 테스트는
    // setStatus의 함수형 업데이트 가드 자체를 검증하지는 못한다(그 가드가
    // 평범한 setStatus(...)로 바뀌어도 이 어서션들은 여전히 통과한다).
    // 가드에 대한 근거는 page.tsx의 주석을 참고.
    withSession();
    render(<ResetPasswordPage />);

    fireEvent.change(await screen.findByLabelText("새 비밀번호"), {
      target: { value: "password123" },
    });
    fireEvent.change(screen.getByLabelText("새 비밀번호 확인"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 변경" }));

    expect(await screen.findByText("비밀번호가 변경되었습니다")).toBeInTheDocument();

    // 세션 확인(getSession)이 정확히 한 번만 일어났는지 확인한다.
    expect(getSession).toHaveBeenCalledTimes(1);
  });

  it("disables demo mode on a successful password change", async () => {
    // 데모 체험 후 비밀번호를 재설정하면 완료 화면 다음에 데모 데이터가
    // 아닌 본인 데이터를 봐야 한다. 로그인/회원가입과 동일하게 처리한다.
    withSession();
    render(<ResetPasswordPage />);

    fireEvent.change(await screen.findByLabelText("새 비밀번호"), {
      target: { value: "password123" },
    });
    fireEvent.change(screen.getByLabelText("새 비밀번호 확인"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 변경" }));

    expect(await screen.findByText("비밀번호가 변경되었습니다")).toBeInTheDocument();
    expect(disableDemoMode).toHaveBeenCalledTimes(1);
  });

  it("shows the expired screen when updateUser fails with a missing session", async () => {
    // 폼이 열려 있는 동안 복구 세션이 만료되는 경우가 대표적인 트리거다.
    // 재시도해도 성공할 수 없으므로 다시 요청하기 링크가 있는 만료 화면으로 보낸다.
    withSession();
    updateUser.mockResolvedValue({ error: new AuthSessionMissingError() });
    render(<ResetPasswordPage />);

    fireEvent.change(await screen.findByLabelText("새 비밀번호"), {
      target: { value: "password123" },
    });
    fireEvent.change(screen.getByLabelText("새 비밀번호 확인"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 변경" }));

    expect(await screen.findByText("링크가 만료되었어요")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "다시 요청하기" })).toHaveAttribute(
      "href",
      "/auth/forgot-password",
    );
    expect(disableDemoMode).not.toHaveBeenCalled();
  });

  it("keeps a login escape link when updateUser fails for another reason", async () => {
    // 세션 만료가 아닌 다른 오류는 폼에 남지만, 로그인으로 돌아갈 길은 있어야 한다.
    withSession();
    updateUser.mockResolvedValue({ error: new Error("unexpected") });
    render(<ResetPasswordPage />);

    fireEvent.change(await screen.findByLabelText("새 비밀번호"), {
      target: { value: "password123" },
    });
    fireEvent.change(screen.getByLabelText("새 비밀번호 확인"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 변경" }));

    expect(
      await screen.findByText("비밀번호를 변경하지 못했습니다. 잠시 후 다시 시도해주세요."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "로그인" })).toHaveAttribute("href", "/auth/login");
  });
});
