import { createClient } from "npm:@supabase/supabase-js@2.116.0";
import { createAdminUsersHandler } from "./handler.mjs";

const client = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

Deno.serve(createAdminUsersHandler(client));
