"use client";
import { personLabel } from "@/src/utils/household";
import AmountInput from "./AmountInput";
import { useAmountPrivacy } from "@/src/context/AmountPrivacyContext";
import { useState } from "react";
import type { FormEvent } from "react";
import { NavLink } from "react-router-dom";
import { useBudget } from "@/src/context/BudgetContext";
import type { Expense, Income, PaymentMethod } from "@/src/types/budget";
import { expenseTypes } from "@/src/utils/expenseTypes";
import { monthlyBillCategories } from "@/src/utils/monthlyBills";
import { walletBalance, getWalletMethods, getActiveCutoff } from "@/src/utils/finance";
import DebtAmortization from "./DebtAmortization";
import { ReceivableRepaymentForm } from "./Receivables";
import { Button, Field, Panel, PageHeader, inputClass } from "./ui";

const today = () => new Date().toLocaleDateString("en-CA");
const money = (v: string) => Math.round(Number(v || 0) * 100) / 100;
function Amount({label, value, onChange}: {label:string; value:string; onChange:(value:string)=>void}) {
 return <Field label={label}><AmountInput className={inputClass} aria-label={label} type="number" min="0" step="0.01" value={value} onChange={e=>onChange(e.target.value)} placeholder="0.00" /></Field>;
}
export function TodayExpenses() {
  const { formatCurrency } = useAmountPrivacy();
 const { state, actions } = useBudget();
 const methods = getWalletMethods(state);
 const types = expenseTypes(state);
 const blank = () => ({id:crypto.randomUUID(), vendor:"", category:types[0] || "", date:today(), amount:"", comment:""});
 const [rows,setRows] = useState([blank()]);
 const [notice,setNotice] = useState("");
 const [date,setDate] = useState(today());
 const [person,setPerson] = useState<Expense["paidBy"]>("Ruru");
 const [method,setMethod] = useState<PaymentMethod>(() => methods.includes("Cash") ? "Cash" : methods[0] || "");
 const availableBalance = person === "Shared Money" || !method ? null : walletBalance(state, person, method);
 const expenseTotal = rows.reduce((total, row) => total + (Number.isFinite(money(row.amount)) ? money(row.amount) : 0), 0);
 const balanceAfterExpenses = availableBalance === null ? null : Math.round((availableBalance - expenseTotal) * 100) / 100;
 const submit = (e:FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  rows.forEach(row=>actions.addExpense({name:row.vendor.trim(),category:row.category,date:row.date,amount:money(row.amount),paidBy:person,paymentMethod:method,cutoffId:getActiveCutoff(state).id,formDate:date,notes:row.comment.trim()}));
  setRows([blank()]); setNotice("Expenses recorded.");
 };
 return <div className="mx-auto grid w-full max-w-5xl lg:max-w-none gap-4"><PageHeader title="Todays Expense" actions={<NavLink className="text-sm font-semibold text-[#1676ba]" to="/expense-history">Expense history</NavLink>}/><Panel><form onSubmit={submit} className="grid gap-5"><div className="grid gap-3 sm:grid-cols-2"><Field label="Date"><input className={inputClass} required type="date" value={date} onChange={e=>setDate(e.target.value)} /></Field><Field label="Paid by"><select className={inputClass} value={person} onChange={e=>setPerson(e.target.value as Expense["paidBy"])}><option value="Ruru">{personLabel(state, "Ruru")}</option><option value="Joselle">{personLabel(state, "Joselle")}</option><option>Shared Money</option></select></Field><Field label="Payment method"><select className={inputClass} required value={method} onChange={e=>setMethod(e.target.value as PaymentMethod)}><option value="" disabled>Select account</option>{methods.map(m=><option key={m}>{m}</option>)}</select></Field></div><div className="rounded-[22px] border border-[#c8e7ff] bg-[#e7f5ff] p-4" role="status" aria-live="polite"><p className="text-sm text-slate-600">Available balance{method ? " · " + personLabel(state, person) + " · " + method : ""}</p><p className="mt-1 text-2xl font-semibold">{availableBalance === null ? person === "Shared Money" ? "Shared balance is not tracked" : "Select an account" : formatCurrency(availableBalance)}</p>{balanceAfterExpenses !== null && <p className={"mt-2 text-sm " + (balanceAfterExpenses < 0 ? "text-rose-700" : "text-slate-600")}>After these expenses: {formatCurrency(balanceAfterExpenses)}</p>}</div>{!types.length && <NavLink to="/settings" className="text-sm font-semibold text-[#1676ba]">Add an expense type in Settings to continue.</NavLink>}<div className="grid min-w-0 gap-4">{rows.map((row,index)=><fieldset key={row.id} className="min-w-0 rounded-[22px] border border-[#ececf1] bg-[#fafafd] p-4 sm:p-5"><legend className="px-2 text-sm font-semibold text-slate-700">Expense {index+1}</legend><div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{(["vendor","category","date","amount","comment"] as const).map(key=><div className="min-w-0" key={key}><Field label={key==="vendor"?"Vendor":key==="category"?"Type of Expense":key==="date"?"Date":key==="comment"?"Comment":"Amount"}>{key==="category"?<select className={inputClass} required aria-label="Type of Expense" value={row.category} onChange={e=>setRows(rows.map(r=>r.id===row.id?{...r,category:e.target.value}:r))}><option value="" disabled>Select expense type</option>{types.map(c=><option key={c}>{c}</option>)}</select>:<AmountInput className={inputClass+" min-w-0 max-w-full"} aria-label={key==="vendor"?"Vendor":key==="date"?"Expense date":key==="comment"?"Comment":"Amount"} required={key!=="comment"} type={key==="date"?"date":key==="amount"?"number":"text"} min={key==="amount"?"0.01":undefined} step={key==="amount"?"0.01":undefined} value={row[key]} onChange={e=>setRows(rows.map(r=>r.id===row.id?{...r,[key]:e.target.value}:r))}/>}</Field></div>)}<div className="flex items-end"><Button confirm="Remove this expense row? Any details in this row will be lost." variant="danger" className="w-full border border-rose-700 bg-rose-700! text-white shadow-sm hover:bg-rose-800! sm:w-auto" disabled={rows.length===1} onClick={()=>setRows(rows.filter(r=>r.id!==row.id))}>Delete</Button></div></div></fieldset>)}</div><div className="flex flex-wrap items-center justify-between gap-3"><Button className="border border-[#c28afb] bg-[#c28afb]! text-white shadow-sm hover:bg-[#973bf5]!" onClick={()=>setRows([...rows,blank()])}>Add row</Button><p className="font-semibold">Total: {formatCurrency(expenseTotal)}</p><Button type="submit" confirm={"Record these expenses totaling " + formatCurrency(expenseTotal) + "?"}>Save expenses</Button></div>{notice&&<p role="status" className="text-emerald-700">{notice}</p>}</form></Panel></div>;
}

export function MoneyInWorkflow() {
  const { formatCurrency } = useAmountPrivacy();
 const {state,actions} = useBudget();
 const methods = getWalletMethods(state);
 const [kind,setKind]=useState("Record Salary");
 const [step,setStep]=useState(0);
 const [person,setPerson]=useState<Income["person"]>("Husband");
 const [amount,setAmount]=useState("");
 const [date,setDate]=useState(today());
 const [method,setMethod]=useState<PaymentMethod>(() => methods.includes("Cash") ? "Cash" : methods[0] || "");
 const [source,setSource]=useState("");
 const [values,setValues]=useState<Record<string,string>>({});
 const [notice,setNotice]=useState("");
 const [expanded,setExpanded]=useState<string[]>([]);
 const [saved,setSaved]=useState(false);
 const bills = monthlyBillCategories(state);
 const debts=state.debts.filter(d=>d.remainingBalance>0);
 const wishes=state.wishlistItems.filter(w=>w.status!=="Purchased"&&w.status!=="Cancelled");
 const val=(key:string)=>values[key]||"";
 const set=(key:string,value:string)=>setValues(v=>({...v,[key]:value}));
 const total=Object.values(values).reduce((n,v)=>n+Math.round(money(v)*100),0)/100;
 const remaining=Math.round((money(amount)-total)*100)/100;
 const titles=["Money In","Whose Salary","Allocation for Monthly bills","Debt payments","Family Share","Allocation for Wishlist","Pocket Money and Savings"];
 const save=()=>{
  if(remaining<0){setNotice("Allocations cannot exceed the salary amount.");return;}
  if(debts.some(d=>money(val("debt:"+d.id))>d.remainingBalance)){setNotice("A debt payment exceeds its remaining balance. Return to Debt payments to adjust it.");return;}
  actions.recordSalaryWorkflow({income:{source:kind==="Record Salary"?"Salary":source.trim()||"Extra Money",person,amount:money(amount),date,paymentMethod:method,type:kind==="Record Salary"?"Salary":"Other",cutoffId:getActiveCutoff(state).id},allocations:kind==="Record Salary"?Object.entries(values).filter(([key])=>!key.startsWith("debt:")).map(([category,value])=>({category,amount:money(value)})):[],debtPayments:kind==="Record Salary"?debts.map(d=>({debtId:d.id,amount:money(val("debt:"+d.id))})).filter(p=>p.amount>0):[]});
  setSaved(true);setNotice("Money in recorded. Allocations, remaining balance, debt payments, and savings are updated on the Dashboard.");
 };
 const submit=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();setNotice("");if(step===0){setStep(1);return;}if(step===1&&kind!=="Record Salary"){save();return;}if(remaining<0){setNotice("Allocations cannot exceed the salary amount.");return;}if(step===6)save();else { if(step===2) setValues(v=>({...Object.fromEntries(debts.map(d=>["debt:"+d.id,String(Math.min(d.remainingBalance,d.plannedPayment||d.minimumPayment))])),...v})); setStep(step+1); }};
 const fields=(keys:string[],prefix="")=><div className="grid gap-4 sm:grid-cols-2">{keys.map(k=><Amount key={k} label={k} value={val(prefix+k)} onChange={v=>set(prefix+k,v)}/>)}</div>;
 if(kind === "Receivable" && step > 0) return <ReceivableRepaymentForm onBack={()=>setStep(0)}/>;
 if(saved)return <div className="mx-auto grid w-full max-w-3xl lg:max-w-none gap-4"><PageHeader title="Money In saved" description={notice}/><Panel><p>{"Your allocations have been deducted from the available balance and recorded on the Dashboard. Bills and wishlist funds are set aside for their selected purpose."}</p><div className="mt-4 flex gap-3"><Button onClick={()=>{setStep(0);setValues({});setAmount("");setNotice("");setSaved(false);}}>Record another</Button><NavLink className="p-2 font-semibold text-[#1676ba]" to="/dashboard">View Dashboard</NavLink></div>{state.debts.filter(d=>expanded.includes(d.id)).map(d=><DebtAmortization key={d.id} debt={d} payments={state.debtPayments}/>)}</Panel></div>;
 return <div className="mx-auto grid w-full max-w-3xl lg:max-w-none gap-4"><PageHeader title={titles[step]} description={step?kind==="Record Salary"?"Step "+step+" of 6":"Record extra money received.":"Choose the money you want to record."}/>{step>0&&kind==="Record Salary"&&<div className="sticky top-3 z-10 rounded-[22px] border border-[#d9cfee] bg-[#e3dcf6] p-4 shadow-sm" role="status"><p className="text-sm">Remaining salary balance</p><p className={"text-2xl font-semibold "+(remaining<0?"text-rose-700":"text-[#51436d]")}>{formatCurrency(remaining)}</p><p className="text-xs text-slate-600">Salary {formatCurrency(money(amount))} · Allocated {formatCurrency(total)}</p></div>}<Panel><form onSubmit={submit} className="grid gap-5">{step===0?<Field label="Income type"><select className={inputClass} value={kind} onChange={e=>{setKind(e.target.value);setValues({});setNotice("");}}><option>Record Salary</option><option>Extra Money</option><option>Receivable</option></select></Field>:step===1?<div className="grid gap-4 sm:grid-cols-2"><Field label={kind==="Record Salary"?"Whose Salary":"Whose money"}><select className={inputClass} value={person} onChange={e=>setPerson(e.target.value as Income["person"])}><option value="Husband">{personLabel(state, "Husband")}</option><option value="Wife">{personLabel(state, "Wife")}</option></select></Field><Field label="Amount received"><AmountInput className={inputClass} type="number" min="0.01" step="0.01" required value={amount} onChange={e=>setAmount(e.target.value)}/></Field><Field label="Date received"><input className={inputClass} type="date" required value={date} onChange={e=>setDate(e.target.value)}/></Field><Field label="Receive into"><select className={inputClass} required value={method} onChange={e=>setMethod(e.target.value as PaymentMethod)}><option value="" disabled>Select account</option>{methods.map(m=><option key={m}>{m}</option>)}</select></Field>{kind!=="Record Salary"&&<Field label="Source"><input className={inputClass} required value={source} onChange={e=>setSource(e.target.value)}/></Field>}</div>:step===2?<>{fields(bills,"bill:")}<NavLink to="/settings" className="text-sm text-[#1676ba]">Manage monthly bills in Settings</NavLink></>:step===3?<>{!debts.length&&<p>No outstanding debts. Add debts in Settings or continue.</p>}{debts.map(d=><div className="rounded-[22px] border border-[#ececf1] bg-[#fafafd] p-5" key={d.id}><div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold">{d.name}</h2><p className="text-sm text-slate-500">Balance {formatCurrency(d.remainingBalance)} · Suggested {formatCurrency(Math.min(d.remainingBalance,d.plannedPayment||d.minimumPayment))}</p></div><Button variant="secondary" onClick={()=>setExpanded(expanded.includes(d.id)?expanded.filter(id=>id!==d.id):[...expanded,d.id])}>{expanded.includes(d.id)?"Collapse":"Expand"}</Button></div><div className="mt-3"><Amount label={d.name+" payment"} value={val("debt:"+d.id)} onChange={v=>set("debt:"+d.id,v)}/></div>{expanded.includes(d.id)&&<DebtAmortization debt={d} payments={state.debtPayments}/>}</div>)}</>:step===4?fields(["Family Share"]):step===5?<>{!wishes.length&&<p>No wishlist items yet. Add goals such as Trip to Vietnam or New Phone in Settings.</p>}{fields(wishes.map(w=>w.name),"wish:")}</>:<>{fields(["Pocket Money","Savings"])}<p className="text-sm text-slate-500">Unallocated balance stays in your wallet. Savings is transferred to savings when you save.</p><div className="rounded-[22px] bg-slate-50 p-4 text-sm"><h2 className="font-semibold">Review allocations</h2>{Object.entries(values).filter(([,v])=>money(v)>0).map(([key,v])=><div className="flex justify-between gap-3 py-1" key={key}><span>{key.startsWith("debt:")?state.debts.find(d=>d.id===key.slice(5))?.name:key.replace(/^(bill:|wish:)/,"")}</span><span>{formatCurrency(money(v))}</span></div>)}</div></>}{notice&&<p role="alert" className="text-rose-700">{notice}</p>}<div className="flex justify-between gap-3">{step>0?<Button variant="secondary" onClick={()=>{setNotice("");setStep(step-1);}}>Back</Button>:<span/>}<Button type="submit" confirm={step===6 || (step===1 && kind!=="Record Salary") ? "Record " + formatCurrency(money(amount)) + " received by " + personLabel(state, person) + " into " + method + " with the allocations shown?" : false}>{step===6||(step===1&&kind!=="Record Salary")?"Save Money In":"Next"}</Button></div></form></Panel></div>;
}
