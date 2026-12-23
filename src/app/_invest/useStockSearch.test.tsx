import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStockSearch } from "./useStockSearch";

const item = { symbol: "005930", name: "삼성전자", market: "KOSPI" as const };
const fetchMock = vi.fn();
const signals: AbortSignal[] = [];

const tick = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const setup = () => renderHook(() => useStockSearch());
type View = ReturnType<typeof setup>;
const type = (view: View, value: string) => act(() => view.result.current.setStockQuery(value));

beforeEach(() => {
  vi.useFakeTimers();
  signals.length = 0;
  fetchMock.mockReset().mockImplementation(async (_: string, init: RequestInit) => {
    signals.push(init.signal!);
    return { ok: true, json: async () => ({ items: [item] }) };
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// 검색 결과 캐시가 모듈 전역이라 테스트마다 다른 검색어를 쓴다.
describe("useStockSearch", () => {
  it("150ms 뒤에 요청하고, 두 글자 미만이면 바로 비운다", async () => {
    const view = setup();
    type(view, "가나");
    await tick(149);
    expect(fetchMock).not.toHaveBeenCalled();
    await tick(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(view.result.current.stockSearchItems).toEqual([item]);
    expect(view.result.current.isStockSearching).toBe(false);

    type(view, "가");
    expect(view.result.current.stockSearchItems).toEqual([]);
  });

  it("캐시에 있으면 요청 없이 바로 보인다", async () => {
    const view = setup();
    type(view, "다라");
    await tick(150);
    type(view, "");
    fetchMock.mockClear();

    type(view, "다라");

    expect(view.result.current.stockSearchItems).toEqual([item]);
    await tick(150);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("조합 중이거나 선택한 종목 이름이면 비운다", async () => {
    const view = setup();
    type(view, "마바");
    await tick(150);

    act(() => view.result.current.setIsStockQueryComposing(true));
    expect(view.result.current.stockSearchItems).toEqual([]);
    act(() => view.result.current.setIsStockQueryComposing(false));
    expect(view.result.current.stockSearchItems).toEqual([item]);

    act(() => {
      view.result.current.setSelectedStock(item);
      view.result.current.setStockQuery("삼성전자 (005930)");
    });
    expect(view.result.current.stockSearchItems).toEqual([]);
    await tick(150);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("검색어가 바뀌면 중단하고, 새 요청이 끝날 때까지 검색 중을 유지한다", async () => {
    fetchMock.mockImplementation((_: string, init: RequestInit) => {
      signals.push(init.signal!);
      return new Promise(() => {});
    });
    const view = setup();
    type(view, "사아");
    await tick(150);
    expect(view.result.current.isStockSearching).toBe(true);

    type(view, "자차");
    expect(signals[0].aborted).toBe(true);
    expect(view.result.current.isStockSearching).toBe(true);
    await tick(150);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    type(view, "자");
    expect(view.result.current.isStockSearching).toBe(false);
    expect(signals[1].aborted).toBe(true);
  });

  it("밖에서 결과를 비우면 검색어가 그대로인 동안 다시 채우지 않는다", async () => {
    const view = setup();
    type(view, "카타");
    await tick(150);

    act(() => view.result.current.setStockSearchItems([]));
    view.rerender();

    expect(view.result.current.stockSearchItems).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
