import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { signOut, alert } = vi.hoisted(() => ({ signOut: vi.fn(), alert: vi.fn() }));

vi.mock("next/image", () => ({ default: () => null }));
vi.mock("next/navigation", () => ({ usePathname: () => "/app" }));
vi.mock("@/components/app-alert/AppAlertProvider", () => ({
  useAppAlert: () => ({ alert, confirm: () => Promise.resolve(true) }),
}));
vi.mock("@/lib/api/inquiries", () => ({
  getInquiryMenuNotification: () => Promise.reject(new Error("not needed")),
}));
vi.mock("@/lib/supabase/client", () => ({ supabase: { auth: { signOut } } }));

import SideMenu from "./SideMenu";

describe("SideMenu logout", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("does not show the provider message when logout fails", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    signOut.mockResolvedValue({ error: { message: "AuthApiError: upstream detail" } });
    render(<SideMenu displayName="홍길동" />);

    await act(async () => {
      fireEvent.click(screen.getAllByRole("button", { name: /로그아웃/ })[0]);
    });

    expect(alert).toHaveBeenCalledWith("로그아웃하지 못했습니다. 잠시 후 다시 시도해주세요.");
  });
});
