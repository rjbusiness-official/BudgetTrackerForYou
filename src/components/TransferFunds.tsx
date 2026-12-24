"use client";
import { personLabel } from "@/src/utils/household";
import AmountInput from "./AmountInput";
import { useAmountPrivacy } from "@/src/context/AmountPrivacyContext";

import { useState } from "react";
import type { FormEvent } from "react";
import { ArrowRightLeft } from "lucide-react";
import { useBudget } from "@/src/context/BudgetContext";
import type { FundTransfer, PaymentMethod } from "@/src/types/budget";
import { formatShortDate, getActiveCutoff, getWalletMethods, walletBalance } from "@/src/utils/finance";
import { Button, EmptyState, Field, PageHeader, Panel, inputClass } from "./ui";

export default function TransferFunds() {
  const { formatCurrency } = useAmountPrivacy();
  const { state, actions, sync } = useBudget();
  const transferMethods = getWalletMethods(state);
  const [person, setPerson] = useState<FundTransfer["person"]>("Ruru");
  const [toPerson, setToPerson] = useState<FundTransfer["person"]>("Ruru");
  const [from, setFrom] = useState<PaymentMethod>(() => transferMethods.includes("BDO") ? "BDO" : transferMethods[0] || "");
  const [to, setTo] = useState<PaymentMethod>(() => transferMethods.find(method => method !== from) || "");
  const savings = state.savingsGoals.filter(goal => goal.owner === person || goal.owner === "Combined");
  const destinationSavings = state.savingsGoals.filter(goal => goal.owner === toPerson || goal.owner === "Combined");
  const sourceGoal = from.startsWith("savings:") ? savings.find(item => item.id === from.slice(8)) : undefined;
  const source = sourceGoal ? sourceGoal.name + " (Savings)" : from;
  const goal = to.startsWith("savings:") ? destinationSavings.find(item => item.id === to.slice(8)) : undefined;
  const destination = goal ? goal.name + " (Savings)" : to;
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Manila",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()));
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const available = sourceGoal ? sourceGoal.currentSavings : walletBalance(state, person, from);
  const history = (state.fundTransfers || []).slice().sort((a,b) => b.date.localeCompare(a.date));
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(""); setNotice("");
    const result = actions.transferFunds({person,toPerson,fromMethod:sourceGoal?.paymentMethod || from,fromGoalId:sourceGoal?.id,toMethod:goal?.paymentMethod || to,toGoalId:goal?.id,amount:Number(amount),date,cutoffId:getActiveCutoff(state).id,notes:notes.trim()});
    if (result) { setError(result); return; }
    setNotice(formatCurrency(Number(amount)) + " transferred from " + personLabel(state, person) + "'s " + source + " to " + personLabel(state, toPerson) + "'s " + destination + ".");
    setAmount(""); setNotes("");
  };
  return <div className="mx-auto grid w-full max-w-3xl lg:max-w-none gap-5">
    <PageHeader title="Transfer Funds" description="Move money between your household’s wallets and savings accounts." />
    <Panel>{!transferMethods.length && <p className="mb-4 text-sm text-slate-600">Add an account in Settings → Banks, Wallets &amp; Cash to transfer funds.</p>}<form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="From owner"><select className={inputClass} value={person} onChange={event=>{setPerson(event.target.value as FundTransfer["person"]);if(from.startsWith("savings:"))setFrom("");setNotice("");setError("");}}><option value="Ruru">{personLabel(state, "Ruru")}</option><option value="Joselle">{personLabel(state, "Joselle")}</option></select></Field>
        <Field label="To owner"><select className={inputClass} value={toPerson} onChange={event=>{setToPerson(event.target.value as FundTransfer["person"]);if(to.startsWith("savings:"))setTo("");setNotice("");setError("");}}><option value="Ruru">{personLabel(state, "Ruru")}</option><option value="Joselle">{personLabel(state, "Joselle")}</option></select></Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="From wallet or savings"><select className={inputClass} required value={from} onChange={event=>{setFrom(event.target.value as PaymentMethod);setError("");setNotice("");}}><option value="" disabled>Select account</option>{transferMethods.map(method=><option key={method}>{method}</option>)}{savings.map(item=><option key={item.id} value={"savings:"+item.id}>{personLabel(state, item.owner)} · {item.name} (Savings · {item.paymentMethod})</option>)}</select></Field>
        <Field label="To wallet or savings"><select className={inputClass} required value={to} onChange={event=>{setTo(event.target.value as PaymentMethod);setError("");setNotice("");}}><option value="" disabled>Select account</option>{transferMethods.map(method=><option key={method} disabled={!sourceGoal && person===toPerson && method===from}>{method}</option>)}{destinationSavings.map(item=><option disabled={from === "savings:"+item.id} key={item.id} value={"savings:"+item.id}>{personLabel(state, item.owner)} · {item.name} (Savings · {item.paymentMethod})</option>)}</select></Field>
      </div>
      <div className="rounded-2xl bg-[#e7f5ff] p-4 text-sm"><p>Available in {source}: <strong>{formatCurrency(available)}</strong></p><p className="mt-1 text-slate-600">Current {destination} balance: {formatCurrency(goal ? goal.currentSavings : walletBalance(state,toPerson,to))}</p></div>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Amount"><AmountInput className={inputClass} required type="number" min="0.01" step="0.01" value={amount} onChange={event=>setAmount(event.target.value)} placeholder="0.00" /></Field><Field label="Date"><input className={inputClass} required type="date" value={date} onChange={event=>setDate(event.target.value)} /></Field></div>
      <Field label="Comment (optional)"><input className={inputClass} value={notes} onChange={event=>setNotes(event.target.value)} /></Field>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
      <Button confirm={"Transfer " + formatCurrency(Number(amount)) + " from " + personLabel(state, person) + "’s " + source + " to " + personLabel(state, toPerson) + "'s " + destination + "?"} type="submit" className="w-fit" disabled={sync.isLoading || !from || !to || (person===toPerson && from===to) || available<=0}><ArrowRightLeft size={17}/>Transfer funds</Button>
    </form></Panel>
    <Panel><h2 className="text-lg font-semibold">Transfer history</h2><div className="mt-4 grid gap-3">{history.map(transfer=><div key={transfer.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ececf1] p-4"><div><p className="font-semibold">{transfer.fromGoalId ? state.savingsGoals.find(item=>item.id===transfer.fromGoalId)?.name || transfer.fromGoalName || "Savings" : transfer.fromMethod} → {transfer.toGoalId ? state.savingsGoals.find(item=>item.id===transfer.toGoalId)?.name || "Savings" : transfer.toMethod}</p><p className="text-sm text-slate-500">{personLabel(state, transfer.person)} {" to "} {personLabel(state, transfer.toPerson || transfer.person)} · {formatShortDate(transfer.date)}</p>{transfer.notes && <p className="mt-1 text-sm text-slate-600">{transfer.notes}</p>}</div><span className="font-semibold">{formatCurrency(transfer.amount)}</span></div>)}{!history.length && <EmptyState title="No transfers yet" description="Your wallet and savings transfers will appear here." />}</div></Panel>
  </div>;
}
