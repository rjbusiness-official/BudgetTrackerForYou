import { normalizeUsername, validUsername } from "../_shared/usernames.mjs";

export function createUsernameLoginHandler(client, signIn) {
  return async (request) => {
    const origin = request.headers.get("origin");
    const allowed = ["https://rjbusiness-official.github.io", "http://localhost:5173", "http://localhost:4173"];
    const headers = { "Content-Type": "application/json", "Cache-Control": "no-store", Vary: "Origin", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info" };
    if (allowed.includes(origin)) headers["Access-Control-Allow-Origin"] = origin;
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers });
    if (origin && !allowed.includes(origin)) return reply(403, { error: "Origin not allowed." });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST") return reply(405, { error: "Method not allowed." });
    try {
      const text = await request.text();
      if (text.length > 2048) return reply(413, { error: "Request too large." });
      let input;
      try { input = JSON.parse(text); } catch { return reply(400, { error: "Invalid request." }); }
      const username = normalizeUsername(input?.username);
      const denied = () => reply(401, { error: "Login failed. Please check your username and password." });
      if (!validUsername(username) || typeof input?.password !== "string" || !input.password || input.password.length > 128) return denied();
      const directory = await client.from("account_usernames").select("user_id").eq("username", username).maybeSingle();
      if (directory.error || !directory.data) return denied();
      const account = await client.auth.admin.getUserById(directory.data.user_id);
      if (account.error || account.data.user?.app_metadata?.role !== "user") return denied();
      const result = await signIn(account.data.user.email, input.password);
      if (result.error || result.data.user?.id !== directory.data.user_id || !result.data.session) return denied();
      const { access_token, refresh_token } = result.data.session;
      return reply(200, { session: { access_token, refresh_token } });
    } catch { return reply(500, { error: "Unable to sign in. Please retry." }); }
  };
}
