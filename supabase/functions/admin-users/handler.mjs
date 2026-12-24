import { normalizeUsername, validUsername, USERNAME_DOMAIN } from "../_shared/usernames.mjs";
const allowedOrigins = new Set([
  "https://rjbusiness-official.github.io",
  "http://localhost:5173",
  "http://localhost:4173"
]);

const publicUser = (user) => ({
  id: user.id,
  email: user.email,
  username: user.app_metadata?.username || "",
  name: String(user.user_metadata?.display_name || ""),
  role: user.app_metadata?.role === "admin" ? "admin" : "user",
  createdAt: user.created_at
});

// The client is privileged and must only be constructed inside the Edge Function.
export function createAdminUsersHandler(client) {
  return async (request) => {
    const origin = request.headers.get("origin");
    const headers = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Vary": "Origin",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info"
    };
    if (origin && allowedOrigins.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers });
    if (origin && !allowedOrigins.has(origin)) return reply(403, { error: "Origin not allowed." });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST") return reply(405, { error: "Method not allowed." });

    try {
      const match = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") || "");
      if (!match) return reply(401, { error: "Sign in to continue." });
      // Fetch the user from Auth on every call. Do not trust client input or editable user_metadata.
      const { data, error } = await client.auth.getUser(match[1]);
      if (error || !data?.user) return reply(401, { error: "Your session has expired. Sign in again." });
      if (data.user.app_metadata?.role !== "admin") return reply(403, { error: "Administrator access required." });

      const text = await request.text();
      if (text.length > 4096) return reply(413, { error: "Request is too large." });
      let input;
      try { input = JSON.parse(text); } catch { return reply(400, { error: "Invalid request." }); }
      if (!input || typeof input !== "object" || Array.isArray(input)) return reply(400, { error: "Invalid request." });

      if (input.action === "list") {
        const page = input.page ?? 1;
        if (!Number.isSafeInteger(page) || page < 1 || page > 10000) return reply(400, { error: "Invalid page." });
        const result = await client.auth.admin.listUsers({ page, perPage: 25 });
        if (result.error) return reply(502, { error: "Unable to load users. Please retry." });
        const directory = await client.from("account_usernames").select("user_id,username").in("user_id", result.data.users.map((user) => user.id));
        if (directory.error) return reply(502, { error: "Unable to load usernames. Please retry." });
        const usernames = new Map(directory.data.map((row) => [row.user_id, row.username]));
        return reply(200, { users: result.data.users.map((user) => ({ ...publicUser(user), username: usernames.get(user.id) || "" })), hasMore: Boolean(result.data.nextPage) });
      }
      if (input.action !== "create") return reply(400, { error: "Unknown action." });
      const username = normalizeUsername(input.username);
      const email = `${crypto.randomUUID()}@${USERNAME_DOMAIN}`;
      const name = typeof input.name === "string" ? input.name.trim() : "";
      const password = typeof input.password === "string" ? input.password : "";
      if (!validUsername(username)) return reply(400, { error: "Use 3-32 letters, numbers or underscores, starting with a letter." });
      if (!name || name.length > 80) return reply(400, { error: "Enter a name of 1–80 characters." });
      if (password.length < 12 || password.length > 128) return reply(400, { error: "Use a password of 12–128 characters." });
      if (input.role && input.role !== "user") return reply(400, { error: "This screen creates normal users only." });
      const existing = await client.from("account_usernames").select("user_id").eq("username", username).maybeSingle();
      if (existing.error) return reply(503, { error: "Unable to check username availability." });
      if (existing.data) return reply(409, { error: "That username is already taken." });
      const result = await client.auth.admin.createUser({
        email, password, email_confirm: true,
        user_metadata: { display_name: name },
        app_metadata: { role: "user" }
      });
      if (result.error) {
        if (result.error.code === "email_exists" || result.error.code === "user_already_exists") return reply(409, { error: "That username is already taken." });
        return reply(400, { error: "Unable to create the account. Check the details and password requirements." });
      }
      const registered = await client.from("account_usernames").insert({ user_id: result.data.user.id, username });
      if (registered.error) {
        await client.auth.admin.deleteUser(result.data.user.id);
        return reply(registered.error.code === "23505" ? 409 : 503, { error: "Unable to reserve that username. Please try another." });
      }
      return reply(201, { user: { ...publicUser(result.data.user), username } });
    } catch {
      // Never log requests, passwords, tokens, or privileged client configuration.
      return reply(500, { error: "Unable to complete the request. Please retry." });
    }
  };
}
