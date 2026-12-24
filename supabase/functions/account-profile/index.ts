import { createClient } from "npm:@supabase/supabase-js@2.116.0";
import { createAccountProfileHandler } from "./handler.mjs";

const url = Deno.env.get("SUPABASE_URL")!;
const options = { auth: { autoRefreshToken: false, persistSession: false } };
const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, options);

Deno.serve(createAccountProfileHandler(admin, async (user, password) => {
  const verifier = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, options);
  const result = await verifier.auth.signInWithPassword({ email: user.email, password });
  const valid = !result.error && result.data.user?.id === user.id;
  if (result.data.session) await verifier.auth.signOut({ scope: "local" });
  return valid;
}));
