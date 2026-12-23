"use client";

import { useEffect, useState } from "react";

/** 메일 재발송처럼 잠시 막아야 하는 동작의 남은 시간(초). */
export const useCooldown = (initialSeconds = 0) => {
  const [remaining, setRemaining] = useState(initialSeconds);

  useEffect(() => {
    if (remaining <= 0) {
      return;
    }

    const timer = window.setTimeout(() => setRemaining(remaining - 1), 1000);

    return () => window.clearTimeout(timer);
  }, [remaining]);

  return [remaining, setRemaining] as const;
};
