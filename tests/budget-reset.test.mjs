import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import vm from "node:vm";
const source = await readFile(new URL("../src/data/demoData.ts", import.meta.url), "utf8");
const context = { exports: {} };
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, context);
const { createDemoBudgetState, resetOutdatedBudget, budgetDataRevision } = context.exports;
test("old local and cloud budgets reset all financial records", () => {
 const stale = createDemoBudgetState();
 delete stale.dataRevision;
 for (const key of ["incomes", "expenses", "bills", "debts", "debtPayments", "salaryAllocations", "salarySavingsRecords", "savingsGoals", "savingsTransactions", "wishlistItems", "vacationPlans", "familyShares", "budgetCategories", "dailyBudgets", "recurringTransactions"]) stale[key] = [{ id: "old" }];
 const reset = resetOutdatedBudget(stale);
 assert.equal(reset.dataRevision, budgetDataRevision);
 for (const [key, value] of Object.entries(reset)) if (Array.isArray(value) && !["users", "cutoffs"].includes(key)) assert.equal(value.length, 0, key);
});
test("records entered after the reset survive subsequent loads", () => {
 const fresh = createDemoBudgetState();
 fresh.incomes.push({ id: "new-income", amount: 1000 });
 assert.equal(resetOutdatedBudget(fresh), fresh);
 assert.equal(resetOutdatedBudget(fresh).incomes.length, 1);
});

const providerSource = await readFile(new URL("../src/context/BudgetContext.tsx", import.meta.url), "utf8");
const resetSource = providerSource.slice(providerSource.indexOf("  const resetDemoData = useCallback"), providerSource.indexOf("  const importData = useCallback"));
function resetAction({ userId = "owner-a", ready = true, verify = async () => {} } = {}) {
 let state = { incomes: [{ id: "saved-income" }] };
 const context = { userId, remoteReady: ready, verifyPassword: verify, createDemoBudgetState, useCallback: action => action, setState: next => { state = next; } };
 vm.runInNewContext(ts.transpileModule(resetSource + "\nglobalThis.reset = resetDemoData;", { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, context);
 return { reset: context.reset, state: () => state };
}

test("reset waits for password verification and affects only that account's budget state", async () => {
 let approve; let password;
 const ownerA = resetAction({ verify: input => { password = input; return new Promise(resolve => { approve = resolve; }); } });
 const ownerB = resetAction({ userId: "owner-b" });
 const pending = ownerA.reset("correct-password");
 assert.equal(ownerA.state().incomes.length, 1);
 assert.equal(password, "correct-password");
 approve(); await pending;
 assert.equal(ownerA.state().incomes.length, 0);
 assert.equal(ownerB.state().incomes.length, 1);
});

test("signed-out, loading and failed-password resets leave saved records unchanged", async () => {
 for (const options of [{ userId: null }, { ready: false }, { verify: async () => { throw new Error("Wrong password"); } }]) {
  const action = resetAction(options);
  await assert.rejects(action.reset("password"));
  assert.equal(action.state().incomes.length, 1);
 }
});
