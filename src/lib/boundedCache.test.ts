import { afterEach, describe, expect, it, vi } from "vitest";

import { createBoundedCache } from "./boundedCache";

describe("createBoundedCache", () => {
  afterEach(() => vi.useRealTimers());

  it("TTL이 지난 값은 돌려주지 않는다", () => {
    vi.useFakeTimers();
    const cache = createBoundedCache<number>({ ttlMs: 1000, maxSize: 10 });
    cache.set("a", 1);

    vi.advanceTimersByTime(999);
    expect(cache.get("a")).toBe(1);
    vi.advanceTimersByTime(1);
    expect(cache.get("a")).toBeUndefined();
  });

  it("최대 크기를 넘으면 가장 오래 저장된 값부터 버린다", () => {
    const cache = createBoundedCache<number>({ ttlMs: 1000, maxSize: 2 });
    cache.set("a", 1);
    cache.set("b", 2);
    cache.set("a", 3);
    cache.set("c", 4);

    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe(3);
    expect(cache.get("c")).toBe(4);
    expect(cache.size).toBe(2);
  });
});
