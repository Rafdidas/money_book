import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { replace, refresh, signUp, resend, disableDemoMode, alert } = vi.hoisted(() => ({
  resend: vi.fn(),
  disableDemoMode: vi.fn(),
  alert: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  signUp: vi.fn(),
}));

vi.mock("next/image", () => ({ default: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));
vi.mock("@/lib/demo", () => ({ disableDemoMode }));
vi.mock("@/lib/supabase/auth-url", () => ({ getAuthCallbackUrl: () => "http://localhost/auth/callback" }));
vi.mock("@/lib/supabase/client", () => ({ supabase: { auth: { signUp, resend } } }));

import {
  CURRENT_PRIVACY_VERSION,
  CURRENT_TERMS_VERSION,
} from "@/lib/legal/legalDocuments";
import SignupPage from "./page";

describe("SignupPage legal consent validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the Korean consent error and focuses the first unchecked checkbox", () => {
    render(<SignupPage />);

    fireEvent.change(screen.getByLabelText("이름"), { target: { value: "홍길동" } });
    fireEvent.change(screen.getByLabelText("이메일"), { target: { value: "hong@example.com" } });
    fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: "password123" } });
    fireEvent.change(screen.getByLabelText("비밀번호 확인"), { target: { value: "password123" } });
    fireEvent.click(screen.getByRole("button", { name: "회원가입" }));

    expect(screen.getByRole("alert")).toHaveTextContent("회원가입을 위해 모든 필수 약관에 동의해주세요.");
    expect(screen.getByRole("checkbox", { name: /이용약관/ })).toHaveFocus();
    expect(signUp).not.toHaveBeenCalled();
  });

  it("checks every required consent when 전체 동의 is selected", () => {
    render(<SignupPage />);

    fireEvent.click(screen.getByRole("checkbox", { name: "전체 동의" }));

    expect(screen.getByRole("checkbox", { name: /이용약관/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /개인정보 처리방침/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /만 14세/ })).toBeChecked();
  });

  it("marks 전체 동의 indeterminate while only some consents are checked", () => {
    render(<SignupPage />);

    const selectAll = screen.getByRole("checkbox", { name: "전체 동의" }) as HTMLInputElement;
    expect(selectAll.indeterminate).toBe(false);

    fireEvent.click(screen.getByRole("checkbox", { name: /이용약관/ }));

    expect(selectAll.indeterminate).toBe(true);
    expect(selectAll).not.toBeChecked();
  });

  it("clears every consent when 전체 동의 is unselected", () => {
    render(<SignupPage />);

    const selectAll = screen.getByRole("checkbox", { name: "전체 동의" });
    fireEvent.click(selectAll);
    fireEvent.click(selectAll);

    expect(screen.getByRole("checkbox", { name: /이용약관/ })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: /만 14세/ })).not.toBeChecked();
  });

  it("sends the consent flags under the keys the database trigger reads", async () => {
    signUp.mockResolvedValue({ error: null });
    render(<SignupPage />);

    fireEvent.change(screen.getByLabelText("이름"), { target: { value: "홍길동" } });
    fireEvent.change(screen.getByLabelText("이메일"), { target: { value: "hong@example.com" } });
    fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: "password123" } });
    fireEvent.change(screen.getByLabelText("비밀번호 확인"), { target: { value: "password123" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /이용약관/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /개인정보 처리방침/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /만 14세/ }));
    fireEvent.click(screen.getByRole("button", { name: "회원가입" }));

    // handle_new_user_profile 트리거가 읽는 키와 어긋나면 모든 신규 가입이 거부된다.
    expect(signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({
          data: expect.objectContaining({
            terms_agreed: true,
            privacy_agreed: true,
            age_confirmed: true,
            terms_version: CURRENT_TERMS_VERSION,
            privacy_version: CURRENT_PRIVACY_VERSION,
          }),
        }),
      }),
    );
  });

  it("blocks signup and shows the Korean rule message for a weak password", () => {
    render(<SignupPage />);

    fireEvent.change(screen.getByLabelText("이름"), { target: { value: "홍길동" } });
    fireEvent.change(screen.getByLabelText("이메일"), { target: { value: "hong@example.com" } });
    fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: "abcdefgh" } });
    fireEvent.change(screen.getByLabelText("비밀번호 확인"), { target: { value: "abcdefgh" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "전체 동의" }));
    fireEvent.click(screen.getByRole("button", { name: "회원가입" }));

    expect(
      screen.getByText("비밀번호는 8자 이상이며 영문과 숫자를 모두 포함해야 합니다."),
    ).toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();
  });

  it("reports the password rule violation before the mismatch when both apply", () => {
    render(<SignupPage />);

    fireEvent.change(screen.getByLabelText("이름"), { target: { value: "홍길동" } });
    fireEvent.change(screen.getByLabelText("이메일"), { target: { value: "hong@example.com" } });
    fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: "abcdefgh" } });
    fireEvent.change(screen.getByLabelText("비밀번호 확인"), { target: { value: "xyz12345" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "전체 동의" }));
    fireEvent.click(screen.getByRole("button", { name: "회원가입" }));

    expect(
      screen.getByText("비밀번호는 8자 이상이며 영문과 숫자를 모두 포함해야 합니다."),
    ).toBeInTheDocument();
    expect(screen.queryByText("비밀번호가 일치하지 않습니다.")).not.toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();
  });

  it("shows inline errors instead of an alert when required fields are empty", () => {
    render(<SignupPage />);

    fireEvent.click(screen.getByRole("button", { name: "회원가입" }));

    expect(screen.getByText("이름을 입력해주세요.")).toBeInTheDocument();
    expect(screen.getByText("이메일을 입력해주세요.")).toBeInTheDocument();
    expect(screen.getByText("비밀번호를 입력해주세요.")).toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();
  });
});

describe("SignupPage email confirmation", () => {
  const submit = async () => {
    fireEvent.change(screen.getByLabelText("이름"), { target: { value: "홍길동" } });
    fireEvent.change(screen.getByLabelText("이메일"), { target: { value: "hong@example.com" } });
    fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: "password123" } });
    fireEvent.change(screen.getByLabelText("비밀번호 확인"), { target: { value: "password123" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "전체 동의" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "회원가입" }));
    });
  };
  const session = { access_token: "token" };

  beforeEach(() => {
    vi.clearAllMocks();
    resend.mockResolvedValue({ error: null });
    vi.stubGlobal("alert", alert);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("enters the app when signup returns a session", async () => {
    signUp.mockResolvedValue({ data: { user: { id: "u" }, session }, error: null });
    render(<SignupPage />);
    await submit();

    expect(replace).toHaveBeenCalledWith("/app");
    expect(disableDemoMode).toHaveBeenCalled();
  });

  it.each([
    ["a new address", { id: "u", identities: [{ id: "i" }] }],
    ["an address that is already registered", { id: "u", identities: [] }],
  ])("shows the same mail notice without a session for %s", async (_name, user) => {
    signUp.mockResolvedValue({ data: { user, session: null }, error: null });
    render(<SignupPage />);
    await submit();

    const heading = screen.getByRole("heading", { name: "메일을 확인해 주세요" });
    expect(heading).toHaveFocus();
    expect(screen.getAllByRole("status")[0]).toHaveTextContent("hong@example.com");
    expect(screen.queryByText(/이미 가입된 이메일/)).not.toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
    expect(disableDemoMode).not.toHaveBeenCalled();
  });

  it("resends the confirmation mail only after the 60 second wait", async () => {
    vi.useFakeTimers();
    signUp.mockResolvedValue({ data: { user: { id: "u" }, session: null }, error: null });
    render(<SignupPage />);
    await submit();

    expect(screen.getByRole("button", { name: "인증 메일 다시 보내기 (60초)" })).toBeDisabled();
    for (let second = 0; second < 60; second += 1) {
      await act(async () => vi.advanceTimersByTime(1000));
    }
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "인증 메일 다시 보내기" }));
    });

    expect(resend).toHaveBeenCalledWith({
      type: "signup",
      email: "hong@example.com",
      options: { emailRedirectTo: "http://localhost/auth/callback" },
    });
    expect(screen.getByRole("button", { name: "인증 메일 다시 보내기 (60초)" })).toBeDisabled();
    expect(screen.getByText(/인증 메일을 다시 요청했습니다/)).toBeInTheDocument();
  });

  it.each([
    ["user_already_exists", "User already registered", "이미 가입된 이메일입니다."],
    ["unexpected_failure", "pq: relation secret does not exist", "회원가입을 완료하지 못했습니다."],
  ])("explains %s in Korean", async (code, message, expected) => {
    signUp.mockResolvedValue({ data: { user: null, session: null }, error: { code, message } });
    render(<SignupPage />);
    await submit();

    expect(alert).toHaveBeenCalledWith(expect.stringContaining(expected));
    expect(alert.mock.calls[0][0]).not.toContain(message);
  });
});
