import { createBoundedCache } from "@/lib/boundedCache";

/** 창마다 저장 개수를 제한하고, 같은 창 길이 안의 중복을 버린다. */
export const createReportLimiter = ({
  maxPerWindow,
  windowMs,
  maxTracked,
}: {
  maxPerWindow: number;
  windowMs: number;
  maxTracked: number;
}) => {
  const seen = createBoundedCache<true>({ ttlMs: windowMs, maxSize: maxTracked });
  let windowStartedAt = 0;
  let count = 0;

  return {
    take(key: string) {
      if (seen.get(key)) return false;

      const now = Date.now();
      if (now - windowStartedAt >= windowMs) {
        windowStartedAt = now;
        count = 0;
      }

      if (count >= maxPerWindow) return false;

      count += 1;
      seen.set(key, true);
      return true;
    },
  };
};
