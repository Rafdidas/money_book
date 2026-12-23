"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { disableDemoMode } from "@/lib/demo";
import { discardAuthHash } from "@/lib/supabase/auth-url";
import { supabase } from "@/lib/supabase/client";

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // SDK가 초기화하면서 코드를 소비하고 주소에서 지울 수 있어 처음 값을 붙잡아 둔다.
  const [code] = useState(() => searchParams.get("code"));
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let isCancelled = false;

    const hasSession = async () => {
      try {
        return Boolean((await supabase.auth.getSession()).data.session);
      } catch {
        return false;
      }
    };

    const confirmEmail = async () => {
      let failure = "이메일 인증 링크를 확인하지 못했습니다.";

      if (!code) {
        // 해시 토큰은 세션으로 쓰지 않는다. 이 브라우저가 시작한 흐름이 아니다.
        discardAuthHash();
        failure = "인증 코드가 없거나 만료된 링크입니다.";
      }

      let exchanged = false;
      if (code) {
        try {
          exchanged = !(await supabase.auth.exchangeCodeForSession(code)).error;
        } catch {
          // 아래에서 세션을 확인한다.
        }
      }

      // detectSessionInUrl이 켜져 있어 SDK가 먼저 교환하면 여기서는 실패한다.
      // 세션이 있으면 로그인은 끝난 것이다.
      const isSignedIn = exchanged || (await hasSession());

      if (isCancelled) return;

      if (!isSignedIn) {
        setErrorMessage(failure);
        return;
      }

      disableDemoMode();
      router.replace("/app");
    };

    confirmEmail();

    return () => {
      isCancelled = true;
    };
  }, [code, router]);

  return (
    <div className="auth-page">
      <main className="signup-stage">
        <section className="signup-wrap">
          <div className="auth-brand-block">
            <h1 className="auth-brand auth-brand-sm headline--sm">MONEY BOOK</h1>
            <p className="auth-lead">이메일 인증을 확인하고 있습니다</p>
          </div>

          <section className="signup-card">
            <div className="auth-message">
              <div className="auth-brand-block">
                <h1 className="auth-brand auth-brand-sm headline--sm">
                  {errorMessage ? "인증 실패" : "인증 중"}
                </h1>
                <p className="auth-lead">
                  {errorMessage
                    ? "메일 링크를 다시 확인해주세요."
                    : "잠시만 기다려주세요."}
                </p>
              </div>

              {errorMessage ? (
                <>
                  <div role="alert">
                    <p className="error-text label--md">{errorMessage}</p>
                    <p className="auth-lead">
                      가입할 때 사용한 브라우저에서 링크를 열어야 할 수 있습니다. 이메일 인증은 이미
                      완료되었을 수 있으니 로그인해 보세요.
                    </p>
                  </div>
                  <Link
                    href="/auth/login"
                    className="button button--primary button--lg button--full"
                  >
                    로그인 페이지로 이동
                  </Link>
                </>
              ) : (
                <div className="auth-spinner" aria-label="인증 처리 중" />
              )}
            </div>
          </section>
        </section>
      </main>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<AuthCallbackFallback />}>
      <AuthCallbackContent />
    </Suspense>
  );
}

function AuthCallbackFallback() {
  return (
    <div className="auth-page">
      <main className="signup-stage">
        <section className="signup-wrap">
          <div className="auth-brand-block">
            <h1 className="auth-brand auth-brand-sm headline--sm">MONEY BOOK</h1>
            <p className="auth-lead">이메일 인증을 확인하고 있습니다</p>
          </div>

          <section className="signup-card">
            <div className="auth-message">
              <div className="auth-brand-block">
                <h1 className="auth-brand auth-brand-sm headline--sm">인증 중</h1>
                <p className="auth-lead">잠시만 기다려주세요.</p>
              </div>
              <div className="auth-spinner" aria-label="인증 처리 중" />
            </div>
          </section>
        </section>
      </main>
    </div>
  );
}
