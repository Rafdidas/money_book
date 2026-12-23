// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vitest";

import { searchKisStocks } from "./client";

describe("searchKisStocks", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("종목 파일 요청에 타임아웃 신호를 넣는다", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new DOMException("t", "TimeoutError"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(searchKisStocks("삼성")).rejects.toThrow();

    expect(fetchMock).toHaveBeenCalled();
    for (const [, options] of fetchMock.mock.calls) {
      expect(options.signal).toBeInstanceOf(AbortSignal);
    }
  });
});
