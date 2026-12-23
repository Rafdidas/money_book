import { AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  discardAuthHash,
  getUser,
  getSession,
  getCurrentUserLegalConsent,
  isDemoModeEnabled,
  replace,
} = vi.hoisted(() => ({
  discardAuthHash: vi.fn(),
  getUser: vi.fn(),
  getSession: vi.fn(),
  getCurrentUserLegalConsent: vi.fn(),
  isDemoModeEnabled: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("@/lib/demo", () => ({ isDemoModeEnabled }));
vi.mock("@/lib/supabase/client", () => ({ supabase: { auth: { getUser, getSession } } }));
vi.mock("@/lib/api/legalConsent", () => ({ getCurrentUserLegalConsent }));
vi.mock("@/lib/supabase/auth-url", () => ({ discardAuthHash }));
vi.mock("@lottiefiles/dotlottie-react", () => ({ setWasmUrl: vi.fn() }));
vi.mock("@/components/app-alert/AppAlertProvider", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/components/common/ThemeProvider", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
const router = { replace };
vi.mock("next/navigation", () => ({
  usePathname: () => "/app",
  useRouter: () => router,
}));

import Providers, { getAuthenticatedDestination, useAppData } from "./providers";
import { useToast } from "@/components/ui/ToastProvider";

const legacyProfile = {
  terms_version: "2026-01-01",
  terms_agreed_at: "2026-01-01T00:00:00.000Z",
  privacy_version: "2026-01-01",
  privacy_agreed_at: "2026-01-01T00:00:00.000Z",
  age_confirmed_at: "2026-01-01T00:00:00.000Z",
};

const currentProfile = {
  ...legacyProfile,
  terms_version: "2026-08-04",
  privacy_version: "2026-08-04",
};

const authenticatedUser = { id: "user-1", email: "user@example.com", user_metadata: {} };

function GlobalToastTrigger() {
  const { toast } = useToast();
  return <button type="button" onClick={() => toast("공통 알림", { tone: "info" })}>공통 알림 표시</button>;
}

describe("getAuthenticatedDestination", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    discardAuthHash.mockReturnValue(false);
    isDemoModeEnabled.mockReturnValue(false);
    getUser.mockResolvedValue({ data: { user: null } });
    process.env.NEXT_PUBLIC_LEGAL_CONSENT_GATE = "true";
  });

  afterEach(() => {
    delete process.env.NEXT_PUBLIC_LEGAL_CONSENT_GATE;
  });

  const mockLegalProfile = (profile: typeof legacyProfile) => {
    getUser.mockResolvedValue({ data: { user: authenticatedUser } });
    getCurrentUserLegalConsent.mockResolvedValue(profile);
  };

  it("routes a signed-out user to login", async () => {
    await expect(getAuthenticatedDestination()).resolves.toBe("/auth/login");
  });

  it("reuses a freshly authenticated user while still checking consent", async () => {
    getCurrentUserLegalConsent.mockResolvedValue(legacyProfile);
    await expect(getAuthenticatedDestination(authenticatedUser)).resolves.toBe("/auth/consent");
    expect(getUser).not.toHaveBeenCalled();
  });

  it("resolves the app identity with one user request", async () => {
    delete process.env.NEXT_PUBLIC_LEGAL_CONSENT_GATE;
    getUser.mockResolvedValue({ data: { user: authenticatedUser } });
    function Identity() {
      const { isAuthResolved, displayEmail } = useAppData();
      return <span>{isAuthResolved ? displayEmail : "loading"}</span>;
    }
    render(<Providers><Identity /></Providers>);
    expect(await screen.findByText(authenticatedUser.email)).toBeInTheDocument();
    expect(getUser).toHaveBeenCalledTimes(1);
  });

  it("routes a user with legacy consent to consent", async () => {
    mockLegalProfile(legacyProfile);

    await expect(getAuthenticatedDestination()).resolves.toBe("/auth/consent");
  });

  it("routes a user with current consent to the app", async () => {
    mockLegalProfile(currentProfile);

    await expect(getAuthenticatedDestination()).resolves.toBe("/app");
  });

  it("skips the consent lookup entirely when the gate is disabled", async () => {
    delete process.env.NEXT_PUBLIC_LEGAL_CONSENT_GATE;
    mockLegalProfile(legacyProfile);

    await expect(getAuthenticatedDestination()).resolves.toBe("/app");
    expect(getCurrentUserLegalConsent).not.toHaveBeenCalled();
  });

  it("lets an authenticated user through when the consent lookup fails", async () => {
    getUser.mockResolvedValue({ data: { user: authenticatedUser } });
    getCurrentUserLegalConsent.mockRejectedValue(new Error("profile unavailable"));

    await expect(getAuthenticatedDestination()).resolves.toBe("/app");
  });

  it("narrows the consent lookup to the authenticated user id", async () => {
    mockLegalProfile(currentProfile);

    await getAuthenticatedDestination();

    expect(getCurrentUserLegalConsent).toHaveBeenCalledWith(authenticatedUser.id);
  });

  it("does not navigate after the app consent lookup resolves following unmount", async () => {
    getUser.mockResolvedValue({ data: { user: authenticatedUser } });
    let resolveConsent!: (profile: typeof legacyProfile) => void;
    getCurrentUserLegalConsent.mockReturnValue(
      new Promise((resolve) => {
        resolveConsent = resolve;
      }),
    );

    const { unmount } = render(<Providers>protected content</Providers>);
    await waitFor(() => expect(getCurrentUserLegalConsent).toHaveBeenCalled());
    unmount();
    resolveConsent(legacyProfile);

    await Promise.resolve();
    await Promise.resolve();
    expect(replace).not.toHaveBeenCalled();
  });

  it("keeps a stored session on the app when the user check fails on the network", async () => {
    delete process.env.NEXT_PUBLIC_LEGAL_CONSENT_GATE;
    getUser.mockResolvedValue({
      data: { user: null },
      error: new AuthRetryableFetchError("Failed to fetch", 0),
    });
    getSession.mockResolvedValue({ data: { session: { user: authenticatedUser } } });
    function Identity() {
      const { isAuthResolved, displayEmail } = useAppData();
      return <span>{isAuthResolved ? displayEmail : "loading"}</span>;
    }

    render(<Providers><Identity /></Providers>);

    expect(await screen.findByText(authenticatedUser.email)).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("still sends a rejected session to login", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: new AuthSessionMissingError() });

    render(<Providers>protected content</Providers>);

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/auth/login"));
    expect(getSession).not.toHaveBeenCalled();
  });

  it("provides non-blocking toast feedback throughout the app tree", () => {
    render(<Providers><GlobalToastTrigger /></Providers>);

    fireEvent.click(screen.getByRole("button", { name: "공통 알림 표시" }));

    expect(screen.getByRole("status")).toHaveTextContent("공통 알림");
  });
});
