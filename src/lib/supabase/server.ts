import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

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

export const createClient = async () => {
  const cookieStore = await cookies();
  const remember = isRememberLogin(cookieStore.get(REMEMBER_LOGIN_COOKIE)?.value);

  return createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(
              name,
              value,
              withSecureFlag(withLoginLifetime(options, remember), isSecureServerEnvironment()),
            );
          });
        } catch {
          // Server Components cannot write cookies; src/proxy.ts refreshes sessions.
        }
      },
    },
  });
};
