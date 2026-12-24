"use client";

import { useState, type FormEvent } from "react";
import { useBudget } from "@/src/context/BudgetContext";
import { householdNamesError } from "@/src/utils/household";
import { Button, Field, Panel, inputClass } from "./ui";

export default function HouseholdSettings() {
  const { state, actions, sync } = useBudget();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const husbandName = String(form.get("husbandName") || "").trim();
    const wifeName = String(form.get("wifeName") || "").trim();
    const validation = householdNamesError(husbandName, wifeName);
    setError(validation); setNotice("");
    if (validation) return;
    actions.updateProfile({ husbandName, wifeName });
    setNotice("Household names updated.");
  };
  return <Panel>
    <h2 className="text-lg font-semibold">Husband and wife names</h2>
    <p className="mt-1 text-sm text-slate-500">Set the names shown across your budget, wallets, and transactions.</p>
    <form key={JSON.stringify([state.profile.husbandName, state.profile.wifeName])} onSubmit={submit} onChange={() => { setNotice(""); setError(""); }} className="mt-4 grid gap-4 sm:grid-cols-2">
      <Field label="Husband's name"><input className={inputClass} name="husbandName" required maxLength={80} defaultValue={state.profile.husbandName} /></Field>
      <Field label="Wife's name"><input className={inputClass} name="wifeName" required maxLength={80} defaultValue={state.profile.wifeName} /></Field>
      {error && <p role="alert" className="text-sm text-rose-700 sm:col-span-2">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-700 sm:col-span-2">{notice}</p>}
      <Button type="submit" className="w-fit" disabled={sync.isLoading}>Save household names</Button>
    </form>
  </Panel>;
}
