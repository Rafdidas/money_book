/** TTL과 최대 크기가 있는 메모리 캐시. 가득 차면 가장 오래 저장된 값부터 버린다. */
export const createBoundedCache = <Value>({ ttlMs, maxSize }: { ttlMs: number; maxSize: number }) => {
  const entries = new Map<string, { value: Value; expiresAt: number }>();

  return {
    get size() {
      return entries.size;
    },
    get(key: string) {
      const entry = entries.get(key);
      if (!entry) return undefined;

      if (entry.expiresAt <= Date.now()) {
        entries.delete(key);
        return undefined;
      }

      return entry.value;
    },
    set(key: string, value: Value) {
      // 다시 저장한 키는 가장 최근 것으로 옮긴다.
      entries.delete(key);
      entries.set(key, { value, expiresAt: Date.now() + ttlMs });

      if (entries.size > maxSize) {
        entries.delete(entries.keys().next().value as string);
      }
    },
  };
};
