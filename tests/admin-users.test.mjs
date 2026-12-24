import assert from "node:assert/strict";
import test from "node:test";
import { createAdminUsersHandler } from "../supabase/functions/admin-users/handler.mjs";

const origin = "https://rjbusiness-official.github.io";
const account = { id: "account-a", email: "admin@example.com", app_metadata: { role: "admin" }, user_metadata: { display_name: "Admin" }, created_at: "2026-12-24" };
function setup(user = account) {
  const calls = [];
  const client = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }), in: async () => ({ data: [], error: null }) }), insert: async () => ({ error: null }) }), auth: {
    getUser: async (token) => { calls.push(["verify", token]); return { data: { user }, error: user ? null : new Error("Invalid token") }; },
    admin: {
      listUsers: async (query) => { calls.push(["list", query]); return { data: { users: [account], nextPage: null }, error: null }; },
      createUser: async (input) => { calls.push(["create", input]); return { data: { user: { ...account, ...input, id: "new-account" } }, error: null }; }
    }
  } };
  return { handler: createAdminUsersHandler(client), calls, client };
}
function request(body, overrides = {}) {
  return new Request("https://example.invalid/functions/v1/admin-users", {
    method: "POST", headers: { origin, authorization: "Bearer valid-session", "Content-Type": "application/json", ...overrides }, body: JSON.stringify(body)
  });
}
const validUser = { action: "create", username: " New_User ", name: "New User", password: "a-long-test-password" };

test("anonymous callers cannot reach privileged Auth APIs", async () => {
  const { handler, calls } = setup();
  const response = await handler(request({ action: "list" }, { authorization: "" }));
  assert.equal(response.status, 401);
  assert.equal(calls.length, 0);
});
test("invalid sessions are denied", async () => {
  const { handler, calls } = setup(null);
  assert.equal((await handler(request(validUser))).status, 401);
  assert.equal(calls.filter(([name]) => name === "create").length, 0);
});
test("a normal user cannot create or list accounts, including forged user metadata", async () => {
  const { handler, calls } = setup({ ...account, app_metadata: { role: "user" }, user_metadata: { role: "admin" } });
  for (const body of [validUser, { action: "list", role: "admin" }]) assert.equal((await handler(request(body))).status, 403);
  assert.equal(calls.filter(([name]) => name !== "verify").length, 0);
});
test("admin role is rechecked for every call, so revocation is immediate", async () => {
  const { handler, client } = setup();
  assert.equal((await handler(request({ action: "list" }))).status, 200);
  client.auth.getUser = async () => ({ data: { user: { ...account, app_metadata: { role: "user" } } }, error: null });
  assert.equal((await handler(request(validUser))).status, 403);
});
test("admin creates only normal accounts and sensitive data is omitted from the response", async () => {
  const { handler, calls } = setup();
  const response = await handler(request(validUser));
  assert.equal(response.status, 201);
  const created = calls.find(([name]) => name === "create")[1];
  assert.match(created.email, /^[a-f0-9-]+@users\.budgettracker\.invalid$/);
  assert.deepEqual({ ...created, email: "internal" }, { email: "internal", password: validUser.password, email_confirm: true, user_metadata: { display_name: "New User" }, app_metadata: { role: "user" } });
  const body = await response.text();
  assert.doesNotMatch(body, /a-long-test-password|app_metadata|access_token/);
  assert.equal(response.headers.get("cache-control"), "no-store");
});
test("role escalation and invalid inputs are rejected before account creation", async () => {
  const { handler, calls } = setup();
  for (const changes of [{ role: "admin" }, { username: "invalid@name" }, { name: "" }, { password: "short" }, { password: "x".repeat(129) }]) {
    assert.equal((await handler(request({ ...validUser, ...changes }))).status, 400);
  }
  assert.equal(calls.filter(([name]) => name === "create").length, 0);
});
test("list pagination is validated and returns only account summaries", async () => {
  const { handler, calls } = setup();
  assert.equal((await handler(request({ action: "list", page: -1 }))).status, 400);
  const response = await handler(request({ action: "list", page: 2 }));
  assert.equal(response.status, 200);
  assert.deepEqual(calls.find(([name]) => name === "list")[1], { page: 2, perPage: 25 });
  assert.deepEqual(Object.keys((await response.json()).users[0]).sort(), ["createdAt", "email", "id", "name", "role", "username"]);
});
test("untrusted web origins are rejected and browser preflight is supported", async () => {
  const { handler, calls } = setup();
  assert.equal((await handler(request(validUser, { origin: "https://untrusted.invalid" }))).status, 403);
  assert.equal(calls.length, 0);
  const response = await handler(new Request("https://example.invalid", { method: "OPTIONS", headers: { origin } }));
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
});
test("malformed requests and service failures never expose internal details", async () => {
  const { handler, client } = setup();
  assert.equal((await handler(new Request("https://example.invalid", { method: "POST", headers: { authorization: "Bearer valid-session" }, body: "{" }))).status, 400);
  client.auth.admin.createUser = async () => { throw new Error("private-service-secret"); };
  const response = await handler(request(validUser));
  assert.equal(response.status, 500);
  assert.doesNotMatch(await response.text(), /private-service-secret/);
});
