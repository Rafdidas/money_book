import { createBrowserClient } from "@supabase/ssr";

import { browserCookies } from "@/lib/supabase/browser-cookies";
import { trackPasswordRecovery } from "@/lib/supabase/recovery";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;


// 세션은 서버가 읽을 수 있는 쿠키에 둔다. 쿠키 수명은 로그인 화면의 "로그인 유지" 선택을 따른다.
export const createClient = () =>
  createBrowserClient(supabaseUrl, supabaseKey, { cookies: browserCookies });

export const supabase = createClient();

trackPasswordRecovery(supabase);
