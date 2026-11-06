import { createBrowserClient } from "@supabase/ssr";

import { trackPasswordRecovery } from "@/lib/supabase/recovery";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;


export const createClient = () =>
  createBrowserClient(supabaseUrl, supabaseKey);

export const supabase = createClient();

trackPasswordRecovery(supabase);
