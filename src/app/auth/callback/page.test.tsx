import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { replace, exchangeCodeForSession, setSession, discardAuthHash, mockSearchParams } =
  vi.hoisted(() => ({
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
  supabase: { auth: { exchangeCodeForSession, setSession } },
}));

import AuthCallbackPage from "./page";

describe("AuthCallbackPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams.current = new URLSearchParams("");
    exchangeCodeForSession.mockResolvedValue({ error: null });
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
});
