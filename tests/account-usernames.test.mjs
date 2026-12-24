import assert from "node:assert/strict";
import test from "node:test";
import { createAccountProfileHandler } from "../supabase/functions/account-profile/handler.mjs";
import { normalizeUsername, validUsername } from "../supabase/functions/_shared/usernames.mjs";

const user = { id: "caller", email: "old_user@users.budgettracker.invalid", app_metadata: { role: "user", username: "old_user" } };
function setup({ account = user, validPassword = true, updateError = null } = {}) {
  const updates = [];
  const verified = [];
  const client = { from: () => ({ update: (data) => ({ eq: (field, id) => ({ select: () => ({ single: async () => { updates.push({ id, data }); return { error: updateError }; } }) }) }) }), auth: { getUser: async () => ({ data: { user: account }, error: null }) } };
  const handler = createAccountProfileHandler(client, async (account, password) => { verified.push({ id: account.id, password }); return validPassword; });
  return { handler, updates, verified };
}
const request = (input, token = "session") => new Request("https://example.invalid", { method: "POST", headers: { authorization: token ? `Bearer ${token}` : "", "content-type": "application/json" }, body: JSON.stringify(input) });

test("usernames normalize to a consistent login and reject email addresses or malformed names", () => {
  assert.equal(normalizeUsername(" My_User "), "my_user");
  for (const value of ["a", "ab", "1user", "name@example.com", "a.b", "a".repeat(33)]) assert.equal(validUsername(value), false);
  assert.equal(validUsername(normalizeUsername(" Normal_User ")), true);
});
test("a normal user can change only their own username after password verification", async () => {
  const h = setup();
  const response = await h.handler(request({ username: " New_User ", password: "correct", user_id: "another-user", role: "admin" }));
  assert.equal(response.status, 200);
  assert.deepEqual(h.verified, [{ id: "caller", password: "correct" }]);
  assert.deepEqual(h.updates, [{ id: "caller", data: { username: "new_user" } }]);
  assert.deepEqual(await response.json(), { username: "new_user" });
});
test("missing sessions, admin accounts and wrong passwords cannot rename accounts", async () => {
  const anonymous = setup();
  assert.equal((await anonymous.handler(request({ username: "new_user", password: "x" }, ""))).status, 401);
  const admin = setup({ account: { ...user, app_metadata: { role: "admin" } } });
  assert.equal((await admin.handler(request({ username: "new_user", password: "x" }))).status, 403);
  const wrong = setup({ validPassword: false });
  assert.equal((await wrong.handler(request({ username: "new_user", password: "wrong" }))).status, 403);
  assert.equal(wrong.updates.length, 0);
});
test("duplicate usernames produce a usable error without changing any budget records", async () => {
  const h = setup({ updateError: { code: "23505" } });
  const response = await h.handler(request({ username: "taken_user", password: "correct" }));
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /already taken/);
});
