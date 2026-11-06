import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEMO_MODE_COOKIE_KEY } from "@/lib/demo";
import { isSecureServerEnvironment, withSecureFlag } from "@/lib/supabase/cookie-security";
import {
  REMEMBER_LOGIN_COOKIE,
  isRememberLogin,
  withLoginLifetime,
} from "@/lib/supabase/login-lifetime";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  // 토큰을 갱신하면 세션 쿠키를 다시 쓴다. 로그인 유지를 선택하지 않았다면 이때도
  // 브라우저 세션 쿠키로 유지해야 한다. 그렇지 않으면 갱신 한 번에 400일 쿠키가 된다.
  const remember = isRememberLogin(request.cookies.get(REMEMBER_LOGIN_COOKIE)?.value);

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        supabaseResponse = NextResponse.next({
          request,
        });

        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(
            name,
            value,
            withSecureFlag(withLoginLifetime(options, remember), isSecureServerEnvironment()),
          );
        });

        Object.entries(headers).forEach(([key, value]) => {
          supabaseResponse.headers.set(key, value);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isDemoMode = request.cookies.get(DEMO_MODE_COOKIE_KEY)?.value === "true";

  if (!user && !isDemoMode) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/auth/login";
    redirectUrl.searchParams.set("next", request.nextUrl.pathname);

    return NextResponse.redirect(redirectUrl);
  }

  return supabaseResponse;
}

export const config = {
  matcher: ["/app/:path*"],
};
