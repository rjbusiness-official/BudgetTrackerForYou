import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/components/AccountSecurity.tsx", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
function harness({ updateError, admin = false } = {}) {
  const values = []; let cursor = 0; const calls = [];
  const user = { id: "normal-user", email: "old_user@users.budgettracker.invalid", app_metadata: { role: "user", username: "old_user" }, user_metadata: { display_name: "Original Name" } };
  const exports = {};
  vm.runInNewContext(compiled, { exports, Error, Response,
    FormData: class { constructor(form) { this.fields = form.fields; } get(key) { return this.fields[key] ?? null; } },
    require(name) {
      if (name === "react") return { useState(initial) { const index = cursor++; if (!(index in values)) values[index] = initial; return [values[index], (next) => { values[index] = next; }]; } };
      if (name === "react/jsx-runtime") return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
      if (name.includes("AuthContext")) return { useAuth: () => ({ user, isAdmin: admin, accountUsername: "old_user", refreshAccount: async () => {}, verifyPassword: async () => {} }) };
      if (name.includes("lib/account")) return { accountName: (account) => account.user_metadata.display_name };
      if (name.includes("usernames.mjs")) return { normalizeUsername: (value) => value.trim().toLowerCase(), validUsername: (value) => /^[a-z][a-z0-9_]{2,31}$/.test(value) };
      if (name.includes("lib/supabase")) return { supabase: { auth: {
        updateUser: async (attributes) => { calls.push(JSON.parse(JSON.stringify(attributes))); return { data: { user }, error: updateError ? { message: updateError } : null }; },
        refreshSession: async () => ({ data: { user }, error: null })
      }, functions: { invoke: async (name, options) => { calls.push({ name, body: JSON.parse(JSON.stringify(options.body)) }); return { data: { username: options.body.username }, error: null }; } } } };
      return { Button: "Button", Field: "Field", Panel: "Panel", PageHeader: "PageHeader" };
    }
  });
  const nodes = (tree) => !tree || typeof tree !== "object" ? [] : [tree, ...[tree.props?.children].flat(Infinity).flatMap(nodes)];
  const render = () => { cursor = 0; return exports.default(); };
  async function submit(name, fields) {
    const form = nodes(render()).find((node) => node.type === "form" && nodes(node).some((child) => child.props?.name === name));
    await form.props.onSubmit({ preventDefault() {}, currentTarget: { fields, reset() {} } });
    return JSON.stringify(render());
  }
  return { render, nodes, calls, submit };
}

test("normal users can save their display name without changing roles", async () => {
  const h = harness(); assert.match(await h.submit("displayName", { displayName: "  Updated Name  " }), /Your name has been updated/);
  assert.deepEqual(h.calls[0], { data: { display_name: "Updated Name" } });
});
test("empty names are rejected and failed updates show an error", async () => {
  const h = harness(); assert.match(await h.submit("displayName", { displayName: "  " }), /Enter a name/); assert.equal(h.calls.length, 0);
  const failed = harness({ updateError: "Network unavailable" }); assert.match(await failed.submit("displayName", { displayName: "Updated" }), /Network unavailable/);
});
test("normal users change usernames through the password-verified server endpoint", async () => {
  const h = harness(); const html = await h.submit("username", { username: " NEW_User ", usernamePassword: "current-password" });
  assert.deepEqual(h.calls[0], { name: "account-profile", body: { username: "new_user", password: "current-password" } });
  assert.match(html, /Your username is now new_user/);
});
test("unchanged usernames are rejected and admin accounts do not show username editing", async () => {
  const h = harness(); assert.match(await h.submit("username", { username: "old_user", usernamePassword: "x" }), /different username/); assert.equal(h.calls.length, 0);
  const a = harness({ admin: true }); assert.equal(a.nodes(a.render()).some((node) => node.props?.name === "username"), false);
});
