import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const budgetSource = await readFile(new URL("../src/data/demoData.ts", import.meta.url), "utf8");
const { createDemoBudgetState } = await import("data:text/javascript;base64," + Buffer.from(ts.transpileModule(budgetSource, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText).toString("base64"));

const projectRef = "ntvaylvjqeculcgdsanw";
const url = `https://${projectRef}.supabase.co`;
const keyResult = spawnSync("cmd.exe", ["/d", "/s", "/c", `npx.cmd --yes supabase projects api-keys --remote=${projectRef} --reveal --output json`], { encoding: "utf8", windowsHide: true });
if (keyResult.status !== 0) throw new Error("Unable to load verification credentials. No keys were printed.");
let keys;
try { keys = JSON.parse(keyResult.stdout); } catch { throw new Error("Unable to parse verification credentials."); }
const serverKey = keys.find((key) => key.name === "service_role")?.api_key;
const publicKey = keys.find((key) => key.type === "publishable")?.api_key;
if (!serverKey || !publicKey) throw new Error("Required project credentials are unavailable.");
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const privileged = createClient(url, serverKey, options);
const admin = createClient(url, publicKey, options);
const accounts = [];
const clients = [];
let testAdminId;
const adminEmail = `verification_admin_${Date.now()}@example.invalid`;
const password = `Bt!${randomBytes(24).toString("base64url")}9aZ`;

try {
  const temporaryAdmin = await privileged.auth.admin.createUser({ email: adminEmail, password, email_confirm: true, app_metadata: { role: "admin" }, user_metadata: { display_name: "Disposable verification admin" } });
  if (temporaryAdmin.error) throw new Error("Unable to create the disposable verification admin.");
  testAdminId = temporaryAdmin.data.user.id;
  const signIn = await admin.auth.signInWithPassword({ email: adminEmail, password });
  if (signIn.error) throw new Error("Admin verification sign-in failed.");
  assert.equal(signIn.data.user.app_metadata.role, "admin");
  const list = await admin.functions.invoke("admin-users", { body: { action: "list" } });
  if (list.error) throw new Error("The deployed admin function rejected the admin account.");
  assert.ok(list.data.users.some((user) => user.id === signIn.data.user.id));

  for (const suffix of ["a", "b"]) {
    const username = `verify_${Date.now()}_${suffix}`;

    const testPassword = `Bt!${randomBytes(24).toString("base64url")}9aZ`;
    const created = await admin.functions.invoke("admin-users", { body: { action: "create", name: "Disposable verification account", username, password: testPassword } });
    if (created.error) throw new Error("The deployed admin function could not create a normal account.");
    accounts.push(created.data.user.id);
    const client = createClient(url, publicKey, options);
    clients.push(client);
    const usernameLogin = await client.functions.invoke("username-login", { body: { username, password: testPassword } });
    if (usernameLogin.error) throw new Error("Username login failed.");
    const session = await client.auth.setSession(usernameLogin.data.session);
    if (session.error) throw new Error("A created normal account could not sign in.");
    assert.equal(session.data.user.app_metadata.role, "user");
    const initialEmail = session.data.user.email;
    const loginDirectory = await client.from("account_usernames").select("username").single();
    assert.equal(loginDirectory.data.username, username);
    const updatedName = await client.auth.updateUser({ data: { display_name: "Updated test name" } });
    assert.equal(updatedName.error, null);
    assert.equal(updatedName.data.user.user_metadata.display_name, "Updated test name");
    const renamed = `${username}_new`;
    const rename = await client.functions.invoke("account-profile", { body: { username: renamed, password: testPassword } });
    assert.equal(rename.error, null);
    const refreshed = await client.auth.refreshSession();
    assert.equal(refreshed.data.user.id, created.data.user.id);
    assert.equal(refreshed.data.user.email, initialEmail);
    const renamedDirectory = await client.from("account_usernames").select("username").single();
    assert.equal(renamedDirectory.data.username, renamed);
    const relogin = createClient(url, publicKey, options);
    const renamedLogin = await relogin.functions.invoke("username-login", { body: { username: renamed, password: testPassword } });
    assert.equal(renamedLogin.error, null);
    const newSession = await relogin.auth.setSession(renamedLogin.data.session);
    assert.equal(newSession.error, null);
    assert.equal(newSession.data.user.id, created.data.user.id);
    await relogin.auth.signOut({ scope: "local" });
  }
  const [ownerA, ownerB] = accounts;
  const [clientA, clientB] = clients;
  const householdA = { verification: "private-to-a", profile: { husbandName: "Alex", wifeName: "Sam" }, walletMethods: ["Cash", "Custom Family Wallet"] };
  const ownSave = await clientA.from("user_budgets").upsert({ owner_id: ownerA, budget_state: householdA });
  assert.equal(ownSave.error, null);
  const ownRead = await clientA.from("user_budgets").select("owner_id,budget_state");
  assert.equal(ownRead.error, null);
  assert.equal(ownRead.data.length, 1);
  assert.equal(ownRead.data[0].owner_id, ownerA);
  assert.deepEqual(ownRead.data[0].budget_state, householdA);
  const otherRead = await clientB.from("user_budgets").select("owner_id,budget_state").eq("owner_id", ownerA);
  assert.equal(otherRead.error, null);
  assert.equal(otherRead.data.length, 0);
  const foreignWrite = await clientB.from("user_budgets").upsert({ owner_id: ownerA, budget_state: {} });
  assert.ok(foreignWrite.error);
  const otherDelete = await clientB.from("user_budgets").delete().eq("owner_id", ownerA).select("owner_id");
  assert.equal(otherDelete.data.length, 0);
  const adminRead = await admin.from("user_budgets").select("owner_id").eq("owner_id", ownerA);
  assert.equal(adminRead.error, null);
  assert.equal(adminRead.data.length, 0);
  const householdB = { verification: "private-to-b", profile: { husbandName: "Jamie", wifeName: "Taylor" }, walletMethods: ["Bank"] };
  const saveB = await clientB.from("user_budgets").upsert({ owner_id: ownerB, budget_state: householdB });
  assert.equal(saveB.error, null);
  const readB = await clientB.from("user_budgets").select("budget_state").single();
  assert.deepEqual(readB.data.budget_state, householdB);
  const removedWalletA = { ...householdA, walletMethods: ["Cash"] };
  assert.equal((await clientA.from("user_budgets").upsert({ owner_id: ownerA, budget_state: removedWalletA })).error, null);
  assert.deepEqual((await clientA.from("user_budgets").select("budget_state").single()).data.budget_state, removedWalletA);
  assert.deepEqual((await clientB.from("user_budgets").select("budget_state").single()).data.budget_state, householdB);
  // Reset the same private row used by the app, with its actual empty-budget factory.
  const resetBudgetA = createDemoBudgetState();
  const resetA = await clientA.from("user_budgets").upsert({ owner_id: ownerA, budget_state: resetBudgetA }, { onConflict: "owner_id" });
  assert.equal(resetA.error, null);
  assert.deepEqual((await clientA.from("user_budgets").select("budget_state").single()).data.budget_state, resetBudgetA);
  assert.deepEqual((await clientB.from("user_budgets").select("budget_state").single()).data.budget_state, householdB);
  const accountAfterReset = await clientA.auth.getUser();
  assert.equal(accountAfterReset.data.user.id, ownerA);
  assert.ok((await clientA.from("account_usernames").select("username").single()).data.username);
  await clientB.auth.updateUser({ data: { role: "admin" } });
  const denied = await clientB.functions.invoke("admin-users", { body: { action: "list" } });
  assert.ok(denied.error);
  assert.equal(denied.error.context?.status, 403);
  const anonymous = createClient(url, publicKey, options);
  const signup = await anonymous.auth.signUp({ email: `unapproved-${Date.now()}@example.invalid`, password: "This-is-only-a-disabled-signup-test!" });
  assert.ok(signup.error);
  console.log("PASS: admin email login, username account creation, normal username login, name/username changes with unchanged identity, private household settings, reset affects only its owner and preserves login, cross-account denial, admin budget isolation, metadata forgery denial, and disabled public signup.");
} finally {
  const failures = [];
  for (const client of clients) {
    const result = await client.auth.signOut();
    if (result.error) failures.push("test session sign-out");
  }
  for (const id of accounts) {
    const result = await privileged.auth.admin.deleteUser(id);
    if (result.error) failures.push("test account removal");
  }
  await admin.auth.signOut();
  if (testAdminId) {
    const removed = await privileged.auth.admin.deleteUser(testAdminId);
    if (removed.error) failures.push("test admin removal");
  }
  if (failures.length) throw new Error(`Verification cleanup needs attention: ${failures.join(", ")}`);
  console.log("Cleanup complete: disposable test accounts and their budget rows removed.");
}
