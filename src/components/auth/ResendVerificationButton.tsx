"use client";

import { useState } from "react";

import { useCooldown } from "@/lib/hooks/useCooldown";
import { getAuthCallbackUrl } from "@/lib/supabase/auth-url";
import { supabase } from "@/lib/supabase/client";

const RESEND_COOLDOWN_SECONDS = 60;

export default function ResendVerificationButton({
  email,
  initialCooldown = 0,
}: {
  email: string;
  initialCooldown?: number;
}) {
  const [cooldown, setCooldown] = useCooldown(initialCooldown);
  const [isSending, setIsSending] = useState(false);
  const [result, setResult] = useState<"idle" | "requested" | "unreachable">("idle");

  const handleResend = async () => {
    setIsSending(true);
    setResult("idle");

    let isUnreachable = false;
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: getAuthCallbackUrl() },
      });
      // 서버가 답한 오류는 구분해 알리지 않는다. 가입 여부가 드러난다.
      isUnreachable = error?.name === "AuthRetryableFetchError";
    } catch {
      isUnreachable = true;
    }

    setResult(isUnreachable ? "unreachable" : "requested");
    if (!isUnreachable) setCooldown(RESEND_COOLDOWN_SECONDS);
    setIsSending(false);
  };

  return (
    <>
      <button
        type="button"
        className="auth-demo-button"
        disabled={cooldown > 0 || isSending}
        onClick={handleResend}
      >
        {cooldown > 0 ? `인증 메일 다시 보내기 (${cooldown}초)` : "인증 메일 다시 보내기"}
      </button>
      <p className="auth-login-status" role="status">
        {result === "requested"
          ? "인증 메일을 다시 요청했습니다. 도착하지 않으면 스팸함을 확인해주세요."
          : ""}
      </p>
      {result === "unreachable" ? (
        <p className="auth-error-text" role="alert">
          인증 메일을 보내지 못했습니다. 연결 상태를 확인한 뒤 다시 시도해주세요.
        </p>
      ) : null}
    </>
  );
}
