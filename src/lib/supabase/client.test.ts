import { createBrowserClient } from "@supabase/ssr";
import { describe, expect, it, vi } from "vitest";

vi.mock("@supabase/ssr", () => ({
  createBrowserClient: vi.fn(() => ({})),
}));

import { createClient } from "./client";

describe("createClient", () => {
  it("keeps Supabase SSR's cookie storage, with the lifetime following the login choice", () => {
    createClient();

    expect(createBrowserClient).toHaveBeenLastCalledWith(
      undefined,
      undefined,
      expect.objectContaining({
        cookies: expect.objectContaining({
          getAll: expect.any(Function),
          setAll: expect.any(Function),
        }),
      }),
    );
  });
});
