import { createClient } from "@supabase/supabase-js";
import { config } from "../config";

/** service role 클라이언트 — RLS를 우회하므로 워커 프로세스 밖으로 내보내지 않는다. */
export const supabaseAdmin = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
