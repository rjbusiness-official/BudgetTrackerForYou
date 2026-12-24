import { createClient } from "npm:@supabase/supabase-js@2.116.0";
import { createUsernameLoginHandler } from "./handler.mjs";

const url = Deno.env.get("SUPABASE_URL")!;
const options = { auth: { autoRefreshToken: false, persistSession: false } };
const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, options);
Deno.serve(createUsernameLoginHandler(admin, (email, password) => {
  const auth = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, options);
  return auth.auth.signInWithPassword({ email, password });
}));
