import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const load = async (path) => {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  return import("data:text/javascript;base64," + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText).toString("base64"));
};
const household = await load("../src/utils/household.ts");
const { walletBalance } = await load("../src/utils/finance.ts");
const source = await readFile(new URL("../src/components/HouseholdSettings.tsx", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;

test("renaming owners updates their labels without moving existing money, even with matching names", () => {
  const state = { profile: { husbandName: "Alex", wifeName: "Sam" }, incomes: [{ person: "Husband", paymentMethod: "Cash", amount: 500 }], expenses: [{ paidBy: "Ruru", paymentMethod: "Cash", amount: 100 }], savingsTransactions: [], debtPayments: [] };
  assert.equal(household.personLabel(state, "Ruru"), "Alex");
  assert.equal(household.personLabel(state, "Wife"), "Sam");
  const renamed = JSON.parse(JSON.stringify({ ...state, profile: { husbandName: "Taylor", wifeName: "Taylor" } }));
  assert.equal(household.personLabel(renamed, "Ruru"), "Taylor");
  assert.equal(walletBalance(renamed, "Ruru", "Cash"), 400);
  assert.equal(walletBalance(renamed, "Joselle", "Cash"), 0);
  assert.equal(state.profile.husbandName, "Alex");
});

test("household form saves only trimmed names and rejects blank or excessive names", () => {
  const exports = {}; const changes = []; const values = []; let cursor = 0;
  vm.runInNewContext(compiled, { exports,
    FormData: class { constructor(form) { this.fields = form.fields; } get(key) { return this.fields[key]; } },
    require(name) {
      if (name === "react") return { useState(initial) { const index = cursor++; if (!(index in values)) values[index] = initial; return [values[index], (value) => { values[index] = value; }]; } };
      if (name === "react/jsx-runtime") return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
      if (name.includes("household")) return household;
      if (name.includes("BudgetContext")) return { useBudget: () => ({ state: { profile: { husbandName: "Husband", wifeName: "Wife" } }, sync: {}, actions: { updateProfile: (value) => changes.push(JSON.parse(JSON.stringify(value))) } }) };
      return { Panel: "Panel", Field: "Field", Button: "Button" };
    }
  });
  const nodes = (tree) => !tree || typeof tree !== "object" ? [] : [tree, ...[tree.props?.children].flat(Infinity).flatMap(nodes)];
  const render = () => { cursor = 0; return exports.default(); };
  const submit = (fields) => nodes(render()).find(node => node.type === "form").props.onSubmit({ preventDefault() {}, currentTarget: { fields } });
  submit({ husbandName: " Alex ", wifeName: " Sam " });
  assert.deepEqual(changes, [{ husbandName: "Alex", wifeName: "Sam" }]);
  assert.match(JSON.stringify(render()), /Household names updated/);
  submit({ husbandName: " ", wifeName: "Sam" });
  assert.match(JSON.stringify(render()), /Enter a name for both/);
  submit({ husbandName: "A".repeat(81), wifeName: "Sam" });
  assert.match(JSON.stringify(render()), /80 characters/);
  assert.equal(changes.length, 1);
});

test("custom names keep savings and transfer selectors bound to stable owner values", async () => {
  for (const [file, components] of [["Savings.tsx", ["SavingsSettings", "SavingsPage"]], ["TransferFunds.tsx", ["default"]]]) {
    const source = await readFile(new URL("../src/components/" + file, import.meta.url), "utf8");
    const exports = {};
    const state = { profile: { husbandName: "Alex", wifeName: "Sam" }, savingsGoals: [], savingsTransactions: [] };
    vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, { exports,
      require(name) {
        if (name === "react") return { useState: (initial) => [typeof initial === "function" ? initial() : initial, () => {}] };
        if (name === "react/jsx-runtime") return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
        if (name.includes("household")) return household;
        if (name.includes("BudgetContext")) return { useBudget: () => ({ state, sync: {}, actions: {} }) };
        if (name.includes("AmountPrivacyContext")) return { useAmountPrivacy: () => ({ formatCurrency: String }) };
        if (name.includes("finance")) return { getWalletMethods: () => ["Cash"], savingsForOwner: () => [], walletBalance: () => 0 };
        return {};
      }
    });
    const nodes = (tree) => !tree || typeof tree !== "object" ? [] : [tree, ...[tree.props?.children].flat(Infinity).flatMap(nodes)];
    for (const component of components) {
      const selects = nodes(exports[component]()).filter(node => node.type === "select" && ["Ruru", "Joselle", "Combined"].includes(node.props.value));
      assert.ok(selects.length);
      for (const select of selects) {
        const options = nodes(select).filter(node => node.type === "option");
        assert.ok(options.some(option => option.props.value === select.props.value));
        assert.equal(options.find(option => option.props.value === "Ruru").props.children, "Alex");
        assert.equal(options.find(option => option.props.value === "Joselle").props.children, "Sam");
      }
    }
  }
});
