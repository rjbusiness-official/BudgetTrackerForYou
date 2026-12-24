"use client";
import { personLabel } from "@/src/utils/household";
import { useAmountPrivacy } from "@/src/context/AmountPrivacyContext";

import { useState } from "react";
import { useCurrentBudgetMonth } from "@/src/utils/dashboardMonth";
import { Bar, BarChart, CartesianGrid, Cell, Label, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { BudgetState } from "@/src/types/budget";

import { expenseBreakdown, orderedExpenseSegments } from "@/src/utils/expenseBreakdown";
import { incomeBreakdown } from "@/src/utils/incomeBreakdown";
import { Field, Panel, inputClass } from "./ui";

const colors = ["#249fff", "#c28afb"];
const incomeColors = ["#249fff", "#c28afb", "#43b99b"];
const monthLabel = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1).toLocaleDateString("en-PH", { month: "long", year: "numeric" });

export default function DashboardCharts({ state }: { state: BudgetState }) {
  const { formatCurrency, hidden } = useAmountPrivacy();
  const currentMonth = useCurrentBudgetMonth();
  const months = Array.from(new Set([currentMonth, ...state.incomes.map(item => item.date.slice(0, 7)), ...state.expenses.map(item => item.date.slice(0, 7)), ...(state.receivablePayments || []).map(item => item.date.slice(0, 7))])).sort().reverse();
  const [selectedMonth, setSelectedMonth] = useState("");
  const month = months.includes(selectedMonth) ? selectedMonth : currentMonth;
  const income = state.incomes.filter(item => item.date.startsWith(month)).reduce((total, item) => total + item.amount, 0);
  const expenses = state.expenses.filter(item => item.date.startsWith(month)).reduce((total, item) => total + item.amount, 0);
  const total = income + expenses;
  const shares = [{ name: "Income", value: income }, { name: "Expenses", value: expenses }].map(item => ({ ...item, percentage: total > 0 ? item.value / total * 100 : 0 }));
  const sources = incomeBreakdown(state, month);
  const categories = expenseBreakdown(state.expenses.filter(item => item.date.startsWith(month))).map(item => {
    const segments = orderedExpenseSegments(item);
    return { ...item, segments, segment0: segments[0].amount, segment1: segments[1].amount, segment2: segments[2].amount };
  });
  const hasShared = categories.some(item => item.shared > 0);
  const spending = categories.reduce((sum, item) => sum + item.value, 0);
  return <div className="grid min-w-0 gap-4 md:grid-cols-2">
    <Panel>
      <h2 className="text-lg font-semibold">Income and expenses by month</h2>
      <div className="mt-3"><Field label="Month"><select className={inputClass} value={month} disabled={!months.length} onChange={event => setSelectedMonth(event.target.value)}>{months.length ? months.map(value => <option key={value} value={value}>{monthLabel(value)}</option>) : <option value="">No records yet</option>}</select></Field></div>
      <div className="mt-4 grid min-w-0 gap-6 xl:grid-cols-2">
      <section className="min-w-0" aria-label="Income sources">
      <h3 className="text-sm font-semibold">Where income came from</h3>
      {sources.total > 0 ? <>
        <ResponsiveContainer width="100%" height={240}><PieChart accessibilityLayer><Pie data={sources.shares} dataKey="value" nameKey="name" innerRadius="52%" outerRadius="78%" paddingAngle={2} labelLine={false} label={({ percent }) => Number(percent) > 0.04 ? (Number(percent) * 100).toFixed(1) + "%" : ""}>{sources.shares.map((item, index) => <Cell key={item.name} fill={incomeColors[index]} />)}<Label value="100%" position="center" fill="#1e1e29" fontSize={24} fontWeight={600} /></Pie><Tooltip formatter={value => formatCurrency(Number(value)) + " · " + (Number(value) / sources.total * 100).toFixed(1) + "%"} /></PieChart></ResponsiveContainer>
        <ul className="grid gap-3">{sources.shares.map((item, index) => <li key={item.name} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ backgroundColor: incomeColors[index] }} />{item.name}</span><span className="font-semibold">{item.percentage.toFixed(1)}% <span className="font-normal text-slate-500">· {formatCurrency(item.value)}</span></span></li>)}</ul>
      </> : <p className="py-12 text-center text-sm text-slate-500">Record income or a receivable repayment to see income sources.</p>}
      </section>
      <section className="min-w-0" aria-label="Income and expense shares">
      <h3 className="text-sm font-semibold">Income and Expenses Comparison</h3>
      {total > 0 ? <>
        <ResponsiveContainer width="100%" height={240}><PieChart accessibilityLayer><Pie data={shares} dataKey="value" nameKey="name" innerRadius="52%" outerRadius="78%" paddingAngle={2} labelLine={false} label={({ percent }) => Number(percent) > 0.04 ? (Number(percent) * 100).toFixed(1) + "%" : ""}>{shares.map((item, index) => <Cell key={item.name} fill={colors[index]} />)}<Label value="100%" position="center" fill="#1e1e29" fontSize={24} fontWeight={600} /></Pie><Tooltip formatter={value => { const amount = Number(value); return formatCurrency(amount) + " · " + (amount / total * 100).toFixed(1) + "%"; }} /></PieChart></ResponsiveContainer>
        <ul className="grid gap-3">{shares.map((item, index) => <li key={item.name} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ backgroundColor: colors[index] }} />{item.name}</span><span className="font-semibold">{item.percentage.toFixed(1)}% <span className="font-normal text-slate-500">· {formatCurrency(item.value)}</span></span></li>)}</ul>
      </> : <p className="py-12 text-center text-sm text-slate-500">Record income or expenses to see the percentage breakdown.</p>}
      </section>
      </div>
    </Panel>
    <Panel>
      <h2 className="text-lg font-semibold">Spending by expense type</h2>
      <p className="mt-2 text-xs text-slate-500">Spending for {monthLabel(month)} per expense type, with the smallest amount first.</p>
      <ul className="mt-3 flex flex-wrap gap-4 text-sm"><li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-[#249fff]" />{personLabel(state, "Ruru")}</li><li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-[#c28afb]" />{personLabel(state, "Joselle")}</li>{hasShared && <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-[#94a3b8]" />Shared Money</li>}</ul>
      {categories.length ? <>
        <div className="mt-4 max-h-[420px] overflow-y-auto"><ResponsiveContainer width="100%" height={Math.max(240, categories.length * 48 + 35)}><BarChart accessibilityLayer layout="vertical" data={categories} margin={{ top: 5, right: 18, bottom: 5, left: 0 }}><CartesianGrid strokeDasharray="4 6" horizontal={false} stroke="#e8e8f0" /><XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} tickFormatter={value => hidden ? formatCurrency(Number(value)) : "₱" + new Intl.NumberFormat("en-PH", { notation: "compact", maximumFractionDigits: 1 }).format(Number(value))} /><YAxis type="category" dataKey="name" axisLine={false} tickLine={false} width={110} tick={{ fontSize: 11 }} interval={0} /><Tooltip cursor={{ fill: "#f2f0fa" }} formatter={(value, name, item) => { const index = Number(String(item.dataKey).replace("segment", "")); return [formatCurrency(Number(value)), personLabel(state, String(item.payload?.segments?.[index]?.owner || name || ""))]; }} labelFormatter={(label, payload) => String(label) + " · Total " + formatCurrency(Number(payload[0]?.payload?.value) || 0)} />{[0, 1, 2].map(index => <Bar key={index} dataKey={"segment" + index} stackId="spending" maxBarSize={26}>{categories.map(category => <Cell key={category.name} fill={category.segments[index].color} />)}</Bar>)}</BarChart></ResponsiveContainer></div>
        <p className="mt-3 text-sm text-slate-500">Total spending: <span className="font-semibold text-slate-900">{formatCurrency(spending)}</span></p>
      </> : <p className="py-12 text-center text-sm text-slate-500">Record expenses to see the breakdown.</p>}
    </Panel>
  </div>;
}
