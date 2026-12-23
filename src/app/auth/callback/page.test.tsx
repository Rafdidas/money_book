import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSession, replace, exchangeCodeForSession, setSession, discardAuthHash, mockSearchParams } =
  vi.hoisted(() => ({
    getSession: vi.fn(),
    replace: vi.fn(),
    exchangeCodeForSession: vi.fn(),
    setSession: vi.fn(),
    discardAuthHash: vi.fn(),
    mockSearchParams: { current: new URLSearchParams("") },
  }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => mockSearchParams.current,
}));
vi.mock("@/lib/supabase/auth-url", () => ({ discardAuthHash }));
vi.mock("@/lib/supabase/client", () => ({
  supabase: { auth: { exchangeCodeForSession, setSession, getSession } },
}));

import AuthCallbackPage from "./page";

describe("AuthCallbackPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams.current = new URLSearchParams("");
    exchangeCodeForSession.mockResolvedValue({ error: null });
    getSession.mockResolvedValue({ data: { session: null } });
  });

  it("rejects a link that carries session tokens in the hash instead of a code", async () => {
    render(<AuthCallbackPage />);

    expect(await screen.findByText("인증 코드가 없거나 만료된 링크입니다.")).toBeInTheDocument();
    expect(discardAuthHash).toHaveBeenCalled();
    expect(setSession).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("exchanges the code and enters the app", async () => {
    mockSearchParams.current = new URLSearchParams("code=abc123");
    render(<AuthCallbackPage />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/app"));
    expect(exchangeCodeForSession).toHaveBeenCalledWith("abc123");
  });

  it("explains a failed link without showing the provider message", async () => {
    mockSearchParams.current = new URLSearchParams("code=abc123");
    exchangeCodeForSession.mockResolvedValue({
      error: new Error("PKCE code verifier not found in storage."),
    });
    render(<AuthCallbackPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("가입할 때 사용한 브라우저");
    expect(alert).toHaveTextContent("로그인해 보세요");
    expect(screen.queryByText(/PKCE/)).not.toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("enters the app when the SDK already consumed the code", async () => {
    mockSearchParams.current = new URLSearchParams("code=abc123");
    exchangeCodeForSession.mockResolvedValue({ error: new Error("already used") });
    getSession.mockResolvedValue({ data: { session: { user: { id: "u" } } } });
    render(<AuthCallbackPage />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/app"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
