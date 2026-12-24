import { normalizeUsername, validUsername } from "../_shared/usernames.mjs";

export function createAccountProfileHandler(client, verifyPassword) {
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
      const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") || "")?.[1];
      if (!token) return reply(401, { error: "Sign in again to continue." });
      const result = await client.auth.getUser(token);
      const user = result.data?.user;
      if (result.error || !user) return reply(401, { error: "Sign in again to continue." });
      if (user.app_metadata?.role !== "user") return reply(403, { error: "Administrators use their email to sign in." });
      const text = await request.text();
      if (text.length > 2048) return reply(413, { error: "Request is too large." });
      let input;
      try { input = JSON.parse(text); } catch { return reply(400, { error: "Invalid request." }); }
      const username = normalizeUsername(input?.username);
      if (!validUsername(username)) return reply(400, { error: "Use 3-32 letters, numbers or underscores, starting with a letter." });
      if (typeof input.password !== "string" || !input.password || input.password.length > 128) return reply(400, { error: "Enter your current password." });
      if (!await verifyPassword(user, input.password)) return reply(403, { error: "Password verification failed." });
      // Only the private login directory changes; email, password and budget ownership stay unchanged.
      const updated = await client.from("account_usernames").update({ username }).eq("user_id", user.id).select("username").single();
      if (updated.error) {
        if (updated.error.code === "23505") return reply(409, { error: "That username is already taken." });
        return reply(400, { error: "Unable to change your username. Please try a different username." });
      }
      return reply(200, { username });
    } catch { return reply(500, { error: "Unable to update your account. Please retry." }); }
  };
}
