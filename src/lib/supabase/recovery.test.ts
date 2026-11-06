import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearPasswordRecovery,
  hasPasswordRecovery,
  trackPasswordRecovery,
} from "./recovery";

type AuthListener = (event: string) => void;

const createFakeClient = () => {
  let listener: AuthListener = () => {};
  const client = {
    auth: {
      onAuthStateChange: vi.fn((callback: AuthListener) => {
        listener = callback;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      }),
    },
  };

  return { client, emit: (event: string) => listener(event) };
};

describe("password recovery tracking", () => {
  beforeEach(() => {
    clearPasswordRecovery();
  });

  it("starts without recovery evidence", () => {
    expect(hasPasswordRecovery()).toBe(false);
  });

  it("records a recovery link that was consumed in this page", () => {
    const { client, emit } = createFakeClient();
    trackPasswordRecovery(client);

    emit("PASSWORD_RECOVERY");

    expect(hasPasswordRecovery()).toBe(true);
  });

  it("does not treat an ordinary sign-in as recovery", () => {
    const { client, emit } = createFakeClient();
    trackPasswordRecovery(client);

    emit("SIGNED_IN");
    emit("INITIAL_SESSION");

    expect(hasPasswordRecovery()).toBe(false);
  });

  it("forgets the evidence when the session ends", () => {
    const { client, emit } = createFakeClient();
    trackPasswordRecovery(client);
    emit("PASSWORD_RECOVERY");

    emit("SIGNED_OUT");

    expect(hasPasswordRecovery()).toBe(false);
  });

  it("tolerates a client without an auth API", () => {
    expect(() => trackPasswordRecovery({})).not.toThrow();
  });
});
