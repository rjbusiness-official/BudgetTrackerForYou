import type {
  FundTransfer,
  Bill,
  BudgetCategory,
  BudgetState,
  Cutoff,
  DailyBudget,
  Debt,
  DebtPayment,
  Expense,
  Income,
  Transaction
} from "@/src/types/budget";

export const incomePersonForExpense = (paidBy: Expense["paidBy"]): Income["person"] =>
  ({ Ruru: "Husband", Joselle: "Wife", "Shared Money": "Shared" } as const)[paidBy];

export const expensesForSalaryPeriod = (state: BudgetState, income: Income, nextIncome: Income | undefined) =>
  state.expenses.filter((expense) => incomePersonForExpense(expense.paidBy) === income.person &&
    expense.date >= income.date && (!nextIncome || expense.date < nextIncome.date));

export const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 2
  }).format(Number.isFinite(value) ? value : 0);

export const uid = (prefix: string) => prefix + "-" + Math.random().toString(36).slice(2, 9) + "-" + Date.now().toString(36);

// Date inputs need local midnight; datetime-local expense values already include a time.
export const toDate = (value: string) =>
  new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + "T00:00:00" : value || NaN);

const formatDate = (value: string, options: Intl.DateTimeFormatOptions) => {
  const date = toDate(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en-PH", options).format(date)
    : "Invalid date";
};

export const formatShortDate = (value: string) =>
  formatDate(value, { month: "short", day: "numeric" });

export const formatLongDate = (value: string) =>
  formatDate(value, { month: "long", day: "numeric", year: "numeric" });

export const eachDay = (startDate: string, endDate: string) => {
  const dates: string[] = [];
  const current = toDate(startDate);
  const end = toDate(endDate);
  while (current <= end) {
    dates.push(current.toISOString().slice(0, 10));
    current.setDate(current.getDate() + 1);
  }
  return dates;
};

export const getActiveCutoff = (state: BudgetState) =>
  state.cutoffs.find((cutoff) => cutoff.id === state.activeCutoffId) ?? state.cutoffs[0];

export const categoriesForCutoff = (state: BudgetState, cutoffId: string) =>
  state.budgetCategories.filter((category) => category.cutoffId === cutoffId);

export const incomesForCutoff = (state: BudgetState, cutoffId: string) =>
  state.incomes.filter((income) => income.cutoffId === cutoffId);

export const expensesForCutoff = (state: BudgetState, cutoffId: string) =>
  state.expenses.filter((expense) => expense.cutoffId === cutoffId);

export const dailyPlansForCutoff = (state: BudgetState, cutoffId: string) =>
  state.dailyBudgets
    .filter((daily) => daily.cutoffId === cutoffId)
    .sort((a, b) => a.date.localeCompare(b.date));

export const totalIncome = (incomes: Income[]) => incomes.reduce((sum, item) => sum + item.amount, 0);

export const incomeByPerson = (incomes: Income[], person: "Husband" | "Wife" | "Shared") =>
  incomes.filter((income) => income.person === person).reduce((sum, item) => sum + item.amount, 0);

export const totalAllocation = (categories: BudgetCategory[]) => categories.reduce((sum, item) => sum + item.planned, 0);

export const plannedByGroup = (categories: BudgetCategory[], groups: BudgetCategory["group"][]) =>
  categories.filter((category) => groups.includes(category.group)).reduce((sum, category) => sum + category.planned, 0);

export const unallocatedMoney = (incomeTotal: number, categories: BudgetCategory[]) => incomeTotal - totalAllocation(categories);

export const reservedMoney = (categories: BudgetCategory[]) => plannedByGroup(categories, ["reserved"]);

export const protectedSavings = (categories: BudgetCategory[]) => plannedByGroup(categories, ["savings"]);

export const spendableBudget = (categories: BudgetCategory[]) => plannedByGroup(categories, ["spendable", "personal", "custom"]);

export const actualSpend = (expenses: Expense[]) => expenses.reduce((sum, item) => sum + item.amount, 0);

export const categoryActual = (expenses: Expense[], categoryName: string) =>
  expenses.filter((expense) => expense.category === categoryName).reduce((sum, expense) => sum + expense.amount, 0);

export const dailyActual = (expenses: Expense[], date: string) =>
  expenses.filter((expense) => expense.date === date).reduce((sum, expense) => sum + expense.amount, 0);

export const dailyDifference = (planned: number, actual: number) => planned - actual;

export const usagePercentage = (actual: number, planned: number) => planned <= 0 ? 0 : Math.min(999, (actual / planned) * 100);

export const categoryRemaining = (planned: number, actual: number) => planned - actual;

export const budgetHealth = (actual: number, planned: number) => {
  const usage = usagePercentage(actual, planned);
  if (actual > planned) return { label: "Over Budget", tone: "danger" as const };
  if (usage < 70) return { label: "Healthy", tone: "success" as const };
  if (usage <= 90) return { label: "Watch", tone: "warning" as const };
  return { label: "Tight", tone: "danger" as const };
};

export const dailyStatus = (planned: number, actual: number) => {
  if (planned <= 0 && actual <= 0) return { label: "No Plan", tone: "neutral" as const };
  if (planned <= 0) return { label: "Unplanned Spend", tone: "warning" as const };
  const ratio = actual / planned;
  if (ratio < 0.8) return { label: "Comfortably Under Budget", tone: "success" as const };
  if (ratio <= 1) return { label: "Within Budget", tone: "success" as const };
  if (ratio <= 1.1) return { label: "Slightly Over Budget", tone: "warning" as const };
  return { label: "Over Budget", tone: "danger" as const };
};

export const daysRemaining = (cutoff: Cutoff, today: string) => {
  const allDays = eachDay(cutoff.startDate, cutoff.endDate);
  return allDays.filter((date) => date >= today).length || 1;
};

export const futurePlanTotal = (dailyPlans: DailyBudget[], today: string) =>
  dailyPlans.filter((daily) => daily.date >= today).reduce((sum, daily) => sum + daily.planned, 0);

export const plannedUpToDate = (dailyPlans: DailyBudget[], today: string) =>
  dailyPlans.filter((daily) => daily.date <= today).reduce((sum, daily) => sum + daily.planned, 0);

export const actualUpToDate = (expenses: Expense[], today: string) =>
  expenses.filter((expense) => expense.date <= today).reduce((sum, expense) => sum + expense.amount, 0);

export const recommendedDailyBudget = (spendable: number, expenses: Expense[], cutoff: Cutoff, today: string) => {
  const actualToDate = actualUpToDate(expenses, today);
  const remaining = Math.max(0, spendable - actualToDate);
  return remaining / daysRemaining(cutoff, today);
};

export const safeToSpend = (spendable: number, dailyPlans: DailyBudget[], expenses: Expense[], today: string) => {
  const actualSoFar = actualUpToDate(expenses, today);
  const plannedRemaining = futurePlanTotal(dailyPlans, today);
  return spendable - actualSoFar - plannedRemaining;
};

export const savingsProgress = (current: number, target: number) => target <= 0 ? 0 : Math.min(100, (current / target) * 100);

export const debtProgress = (debt: Debt) => {
  const paid = Math.max(0, debt.originalAmount - debt.remainingBalance);
  return debt.originalAmount <= 0 ? 0 : Math.min(100, (paid / debt.originalAmount) * 100);
};

export const cumulativeDailySeries = (dailyPlans: DailyBudget[], expenses: Expense[]) => {
  let planned = 0;
  let actual = 0;
  return dailyPlans.map((daily) => {
    planned += daily.planned;
    actual += dailyActual(expenses, daily.date);
    return {
      date: formatShortDate(daily.date),
      planned,
      actual
    };
  });
};

export const dailyPlanSeries = (dailyPlans: DailyBudget[], expenses: Expense[]) =>
  dailyPlans.map((daily) => ({
    date: formatShortDate(daily.date),
    planned: daily.planned,
    actual: dailyActual(expenses, daily.date)
  }));

export const cutoffPerformancePercentage = (planned: number, actual: number) => planned <= 0 ? 0 : ((actual - planned) / planned) * 100;

export const billStatus = (bill: Bill, today: string) => {
  if (bill.status === "Paid") return "Paid";
  if (bill.dueDate < today) return "Overdue";
  return bill.status;
};

export const totalSavings = (state: BudgetState) => {
  const existingSavings = state.savingsGoals.reduce((total, goal) => total + goal.currentSavings, 0);
  const recordedSavings = state.savingsTransactions
    .filter((transaction) => !transaction.goalId)
    .reduce((total, transaction) => total + (transaction.type === "Contribution" ? transaction.amount : -transaction.amount), 0);
  const excessSavings = state.salarySavingsRecords.reduce((total, record) => total + record.amount, 0);
  return existingSavings + recordedSavings + excessSavings;
};

export const buildTransactions = (state: BudgetState): Transaction[] => {
  const linkedRepaymentIncomeIds = new Set((state.receivablePayments || []).map(p => p.incomeId).filter(Boolean));
  const incomeTx: Transaction[] = state.incomes.filter(income => !linkedRepaymentIncomeIds.has(income.id)).map((income) => ({
    id: "tx-" + income.id,
    date: income.date,
    description: income.source,
    type: "Income",
    category: income.type,
    person: income.person,
    amount: income.amount,
    cutoffId: income.cutoffId
  }));
  const expenseTx: Transaction[] = state.expenses.map((expense) => ({
    id: "tx-" + expense.id,
    date: expense.date.slice(0, 10),
    createdAt: expense.createdAt ?? expense.date,
    description: expense.name,
    type: expense.billId ? "Bill Payment" : "Expense",
    category: expense.category,
    person: expense.paidBy,
    amount: expense.amount,
    cutoffId: expense.cutoffId
  }));
  const debtTx: Transaction[] = state.debtPayments.map((payment) => {
    const debt = state.debts.find((item) => item.id === payment.debtId);
    return {
      id: "tx-" + payment.id,
      date: payment.date,
      description: debt ? debt.name + " payment" : "Debt payment",
      type: "Debt Payment",
      category: "Debt Payments",
      person: payment.paymentSource,
      amount: payment.amount,
      cutoffId: payment.cutoffId
    };
  });
  const savingsTransferIds = new Set((state.fundTransfers || []).filter(transfer => transfer.fromGoalId).map(transfer => transfer.id));
  const savingsTx: Transaction[] = state.savingsTransactions.filter(transaction => !savingsTransferIds.has(transaction.id)).map((transaction) => {
    const goal = state.savingsGoals.find((item) => item.id === transaction.goalId);
    return {
      id: "tx-" + transaction.id,
      date: transaction.date,
      description: goal ? goal.name : transaction.goalName || "Savings",
      type: transaction.type === "Contribution" ? "Savings Contribution" : "Savings Withdrawal",
      category: "Savings",
      person: transaction.person ? transaction.person + " · " + transaction.paymentMethod : "Shared Money",
      amount: transaction.amount,
      cutoffId: transaction.cutoffId
    };
  });
  const salarySavingsTx: Transaction[] = (state.salarySavingsRecords || []).map((record) => {
    const income = state.incomes.find((item) => item.id === record.incomeId);
    return {
      id: "tx-" + record.id,
      date: record.date,
      description: record.note,
      type: "Savings Contribution",
      category: "Savings",
      person: income?.person || "Shared",
      amount: record.amount,
      cutoffId: income?.cutoffId || state.activeCutoffId
    };
  });
  const allocationTx: Transaction[] = (state.salaryAllocations || []).filter(allocation => allocation.category !== "Savings").flatMap(allocation => {
    const income = state.incomes.find(item => item.id === allocation.incomeId);
    if (!income) return [];
    const category = allocation.category.replace(/^(bill:|wish:)/, "");
    return [{ id: "tx-" + allocation.id, date: income.date, description: category + " allocation", type: "Salary Allocation" as const, category, person: income.person === "Husband" ? "Ruru" : income.person === "Wife" ? "Joselle" : "Shared Money", amount: allocation.amount, cutoffId: income.cutoffId }];
  });
  const transferTx: Transaction[] = (state.fundTransfers || []).map(transfer => ({
    id: "tx-" + transfer.id, date: transfer.date, description: (transfer.fromGoalId ? state.savingsGoals.find(goal => goal.id === transfer.fromGoalId)?.name || transfer.fromGoalName || "Savings" : transfer.fromMethod) + " → " + (transfer.toGoalId ? state.savingsGoals.find(goal => goal.id === transfer.toGoalId)?.name || "Savings" : transfer.toMethod), type: "Fund Transfer", category: "Wallet Transfer", person: transfer.person, amount: transfer.amount, cutoffId: transfer.cutoffId
  }));
  const lendingTx: Transaction[] = (state.receivables || []).map(r => ({id:"tx-"+r.id,date:r.date,description:"Lent to " + r.borrowerName,type:"Receivable",category:"Receivables",person:r.person,amount:r.amount,cutoffId:r.cutoffId}));
  const repaymentTx: Transaction[] = (state.receivablePayments || []).map(p => ({id:"tx-"+p.id,date:p.date,description:"Repayment from " + (state.receivables?.find(r=>r.id===p.receivableId)?.borrowerName || "Borrower"),type:"Receivable Repayment",category:"Receivables",person:p.person,amount:p.amount,cutoffId:p.cutoffId}));
  return [...incomeTx, ...expenseTx, ...debtTx, ...savingsTx, ...salarySavingsTx, ...allocationTx, ...transferTx, ...lendingTx, ...repaymentTx].sort((a, b) => (b.createdAt ?? b.date).localeCompare(a.createdAt ?? a.date));
};

export const amountIsValid = (value: number) => Number.isFinite(value) && value > 0 && Math.round(value * 100) === value * 100;

export const receivableBalance = (state: BudgetState, id: string) =>
  (Math.round((state.receivables?.find(r => r.id === id)?.amount || 0) * 100) - (state.receivablePayments || []).filter(p => p.receivableId === id).reduce((n,p) => n + Math.round(p.amount * 100), 0)) / 100;

export const isLendingExpense = (category: string) => /^lends?\s+money\s+to\b/i.test(category.trim());

export const migrateLendingExpenses = (state: BudgetState): BudgetState => {
  const receivables = [...(state.receivables || [])];
  const expenses = state.expenses.filter(expense => {
    if (!isLendingExpense(expense.category)) return true;
    if (!receivables.some(r => r.legacyExpenseId === expense.id || r.id === "receivable-" + expense.id)) {
      receivables.push({id:"receivable-"+expense.id,legacyExpenseId:expense.id,borrowerName:expense.payeeName?.trim() || expense.name.trim() || "Unknown borrower",amount:expense.amount,person:expense.paidBy,paymentMethod:expense.paymentMethod,date:expense.date,cutoffId:expense.cutoffId,notes:expense.notes});
    }
    return false;
  });
  return reconcileRenzRepayment({...state,expenses,receivables,receivablePayments:state.receivablePayments || []});
};

// This historical payment was already credited through Money In. Link it rather
// than depositing it again. Only reconcile the explicitly identified borrower.
export const reconcileRenzRepayment = (state: BudgetState): BudgetState => {
  const loans = (state.receivables || []).filter(r => r.borrowerName.trim().toLowerCase() === "renz");
  if (loans.length !== 1) return state;
  const loan = loans[0];
  let next = state;
  for (const income of state.incomes) {
    if ((income.source || "").trim().toLowerCase() !== "payment of renz" ||
        (next.receivablePayments || []).some(p => p.incomeId === income.id) ||
        income.date.slice(0,10) < loan.date.slice(0,10) ||
        !Number.isFinite(income.amount) || income.amount <= 0) continue;
    const balance = receivableBalance(next,loan.id);
    // An existing repayment may already represent this deposit; don't guess.
    if (balance <= 0 || (next.receivablePayments || []).some(p => p.receivableId === loan.id && !p.incomeId)) continue;
    const amount = Math.min(Math.round(income.amount*100),Math.round(balance*100))/100;
    next = {...next,receivablePayments:[...(next.receivablePayments || []),{
      id:"repayment-income-"+income.id,incomeId:income.id,receivableId:loan.id,amount,
      person:income.person === "Wife" ? "Joselle" : "Ruru",paymentMethod:income.paymentMethod || "",
      date:income.date,cutoffId:income.cutoffId
    }]};
  }
  return next;
};

const validReceivableAmount = (amount: number) => Number.isFinite(amount) && amount > 0 && Math.abs(amount * 100 - Math.round(amount * 100)) < 0.000001;
const validReceivableDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;

export const receivableError = (state: BudgetState, record: Omit<import("@/src/types/budget").Receivable,"id">): string => {
  if (!record.borrowerName.trim()) return "Enter the borrower's name.";
  if (!validReceivableAmount(record.amount)) return "Enter a positive amount with up to two decimal places.";
  if (!validReceivableDate(record.date) || (record.dueDate !== undefined && !validReceivableDate(record.dueDate))) return "Choose a valid date.";
  if (record.goalId) {
    const goal = state.savingsGoals.find(g => g.id === record.goalId);
    if (!goal) return "Choose an existing savings account.";
    if (Math.round(record.amount * 100) > Math.round(goal.currentSavings * 100)) return "The savings account has insufficient funds.";
  } else {
    if (!["Ruru","Joselle"].includes(record.person) || !getWalletMethods(state).includes(record.paymentMethod)) return "Choose a wallet and its owner.";
    if (Math.round(record.amount * 100) > Math.round(walletBalance(state,record.person as "Ruru" | "Joselle",record.paymentMethod) * 100)) return "The wallet has insufficient funds.";
  }
  return "";
};

export const applyReceivable = (state: BudgetState, record: import("@/src/types/budget").Receivable): BudgetState => {
  if ((state.receivables || []).some(r => r.id === record.id) || receivableError(state,record)) return state;
  const goal = state.savingsGoals.find(g => g.id === record.goalId);
  return {...state,receivables:[{...record,borrowerName:record.borrowerName.trim(),goalName:goal?.name},...(state.receivables || [])],savingsGoals:state.savingsGoals.map(g => g.id === record.goalId ? {...g,currentSavings:Math.round((g.currentSavings-record.amount)*100)/100} : g)};
};

export const receivablePaymentError = (state: BudgetState, payment: Omit<import("@/src/types/budget").ReceivablePayment,"id">): string => {
  if (!state.receivables?.some(r => r.id === payment.receivableId)) return "Choose a borrower.";
  if (!validReceivableAmount(payment.amount)) return "Enter a positive amount with up to two decimal places.";
  if (Math.round(payment.amount * 100) > Math.round(receivableBalance(state,payment.receivableId) * 100)) return "Payment cannot exceed the outstanding balance.";
  if (!validReceivableDate(payment.date)) return "Choose a valid payment date.";
  if (payment.goalId) {
    if (!state.savingsGoals.some(goal => goal.id === payment.goalId)) return "Choose an existing savings account.";
  } else if (!["Ruru","Joselle"].includes(payment.person) || !getWalletMethods(state).includes(payment.paymentMethod)) return "Choose a receiving wallet and its owner.";
  return "";
};

export const applyReceivablePayment = (state: BudgetState, payment: import("@/src/types/budget").ReceivablePayment): BudgetState => {
  if ((state.receivablePayments || []).some(p => p.id === payment.id) || receivablePaymentError(state,payment)) return state;
  const goal = state.savingsGoals.find(item => item.id === payment.goalId);
  return {...state,receivablePayments:[{...payment,goalName:goal?.name},...(state.receivablePayments || [])],savingsGoals:state.savingsGoals.map(item => item.id === payment.goalId ? {...item,currentSavings:(Math.round(item.currentSavings*100)+Math.round(payment.amount*100))/100} : item)};
};

export const upcomingBills = (bills: Bill[], today: string) => {
  const todayDate = toDate(today);
  const plusSeven = new Date(todayDate);
  plusSeven.setDate(plusSeven.getDate() + 7);
  return {
    dueToday: bills.filter((bill) => bill.status !== "Paid" && bill.dueDate === today),
    dueThisWeek: bills.filter((bill) => bill.status !== "Paid" && toDate(bill.dueDate) > todayDate && toDate(bill.dueDate) <= plusSeven),
    overdue: bills.filter((bill) => bill.status !== "Paid" && bill.dueDate < today),
    upcoming: bills.filter((bill) => bill.status !== "Paid" && toDate(bill.dueDate) > plusSeven)
  };
};

export const calculateMonthlySummary = (state: BudgetState, monthPrefix: string) => {
  const cutoffIds = state.cutoffs.filter((cutoff) => cutoff.startDate.startsWith(monthPrefix)).map((cutoff) => cutoff.id);
  const incomes = state.incomes.filter((income) => cutoffIds.includes(income.cutoffId));
  const expenses = state.expenses.filter((expense) => cutoffIds.includes(expense.cutoffId));
  const categories = state.budgetCategories.filter((category) => cutoffIds.includes(category.cutoffId));
  return {
    income: totalIncome(incomes),
    planned: totalAllocation(categories),
    actual: actualSpend(expenses),
    remaining: totalIncome(incomes) - actualSpend(expenses),
    byCategory: categories.reduce<Record<string, number>>((acc, category) => {
      acc[category.name] = (acc[category.name] || 0) + category.planned;
      return acc;
    }, {})
  };
};

export const normalizeImportedState = (state: BudgetState): BudgetState => migrateLendingExpenses({
  ...state,
  activeCutoffId: state.activeCutoffId || state.cutoffs[0]?.id || "",
  profile: { ...state.profile, currency: "PHP", theme: "light" },
  vacationPlans: state.vacationPlans || [],
  salaryAllocations: state.salaryAllocations || [],
  salarySavingsRecords: state.salarySavingsRecords || []
});

// Missing account metadata stays unassigned; never guess where legacy money is held.
// Savings allocations already leave the wallet through savings transactions.
export const walletSalaryAllocations = (state: BudgetState, person: "Ruru" | "Joselle", method: string) => {
  const owner = person === "Ruru" ? "Husband" : "Wife";
  const incomeIds = new Set(state.incomes.filter(income => income.person === owner && income.paymentMethod === method).map(income => income.id));
  return (state.salaryAllocations || []).filter(allocation => incomeIds.has(allocation.incomeId) && allocation.category !== "Savings")
    .reduce((total, allocation) => total + Math.round(allocation.amount * 100), 0) / 100;
};

export const salaryAllocationSummary = (state: BudgetState, incomeId: string) => {
  const income = state.incomes.find(item => item.id === incomeId);
  const allocated = (state.salaryAllocations || []).filter(item => item.incomeId === incomeId).reduce((total, item) => total + Math.round(item.amount * 100), 0);
  const debts = (state.debtPayments || []).filter(item => item.incomeId === incomeId).reduce((total, item) => total + Math.round(item.amount * 100), 0);
  return { allocated: (allocated + debts) / 100, remaining: (Math.round((income?.amount || 0) * 100) - allocated - debts) / 100 };
};

export const walletBalance = (state: BudgetState, person: "Ruru" | "Joselle", method: string) => {
  const owner = person === "Ruru" ? "Husband" : "Wife";
  const incoming = state.incomes.filter(i => i.person === owner && i.paymentMethod === method).reduce((n, i) => n + Math.round(i.amount * 100), 0);
  const outgoing = state.expenses.filter(e => e.paidBy === person && e.paymentMethod === method).reduce((n, e) => n + Math.round(e.amount * 100), 0);
  const savings = state.savingsTransactions.filter(t => !t.recordOnly && t.person === person && t.paymentMethod === method).reduce((n, t) => n + (t.type === "Withdrawal" ? 1 : -1) * Math.round(t.amount * 100), 0);
  const debtPaid = (state.debtPayments || []).filter(payment => payment.person === person && payment.paymentMethod === method).reduce((sum, payment) => sum + Math.round(payment.amount * 100), 0);
  const transfers = (state.fundTransfers || []).reduce((total, transfer) => total + ((transfer.toPerson || transfer.person) === person && !transfer.toGoalId && transfer.toMethod === method ? Math.round(transfer.amount * 100) : 0) - (transfer.person === person && !transfer.fromGoalId && transfer.fromMethod === method ? Math.round(transfer.amount * 100) : 0), 0);
  const lent = (state.receivables || []).filter(r => !r.goalId && r.person === person && r.paymentMethod === method).reduce((n,r) => n + Math.round(r.amount * 100), 0);
  const repaid = (state.receivablePayments || []).filter(r => !r.incomeId && !r.goalId && r.person === person && r.paymentMethod === method).reduce((n,r) => n + Math.round(r.amount * 100), 0);
  return (incoming - outgoing + savings - debtPaid + transfers - lent + repaid - Math.round(walletSalaryAllocations(state, person, method) * 100)) / 100;
};

export const availableSavings = (state: BudgetState, goalId?: string) => goalId
  ? state.savingsGoals.find(goal => goal.id === goalId)?.currentSavings || 0
  : totalSavings(state) - state.savingsGoals.reduce((n, goal) => n + goal.currentSavings, 0);

export const payBill = (state: BudgetState, billId: string, date: string, createExpense = true): BudgetState => {
  const bill = state.bills.find(item => item.id === billId);
  if (!bill || bill.status === "Paid" || !bill.paidBy || !bill.paymentMethod) return state;
  const expenses: Expense[] = createExpense && !state.expenses.some(e => e.billId === billId)
    ? [{ id: uid("expense"), name: bill.name, amount: bill.amount, category: "Monthly Bills", paidBy: bill.paidBy, paymentMethod: bill.paymentMethod, date, cutoffId: bill.assignedCutoffId, billId }, ...state.expenses]
    : state.expenses;
  const bills = state.bills.map(item => item.id === billId ? { ...item, status: "Paid" as const } : item);
  if (bill.frequency === "Monthly") {
    const [year, month, day] = bill.dueDate.split("-").map(Number);
    const next = new Date(year, month, Math.min(day, new Date(year, month + 1, 0).getDate()));
    const dueDate = next.getFullYear() + "-" + String(next.getMonth() + 1).padStart(2, "0") + "-" + String(next.getDate()).padStart(2, "0");
    const cutoff = state.cutoffs.find(c => c.startDate <= dueDate && c.endDate >= dueDate);
    bills.unshift({ ...bill, id: uid("bill"), dueDate, assignedCutoffId: cutoff?.id || bill.assignedCutoffId, status: "Pending" });
  }
  return { ...state, bills, expenses };
};

export const applyDebtPayment = (state: BudgetState, payment: DebtPayment): BudgetState => {
  const debt = state.debts.find(item => item.id === payment.debtId);
  if (!debt || state.debtPayments.some(item => item.id === payment.id) || !Number.isFinite(payment.amount) || payment.amount <= 0 || payment.amount > debt.remainingBalance || !payment.date) return state;
  if (payment.person && payment.paymentMethod && payment.amount > walletBalance(state, payment.person, payment.paymentMethod)) return state;
  return { ...state,
    debtPayments: [{ ...payment, balanceAfterPayment: Math.round((debt.remainingBalance - payment.amount) * 100) / 100 }, ...state.debtPayments],
    debts: state.debts.map(item => item.id === debt.id ? { ...item, remainingBalance: Math.round((item.remainingBalance - payment.amount) * 100) / 100 } : item)
  };
};

export const defaultWalletMethods = ["Cash", "GCash", "Maya", "BDO", "GoTyme", "Bank Transfer", "Debit Card", "Credit Card", "Other"];

export const normalizeWalletMethods = (methods: string[]) => {
  const seen = new Set<string>();
  return methods.map(method => method.trim()).filter(method => {
    const key = method.toLowerCase();
    if (!method || seen.has(key)) return false;
    seen.add(key); return true;
  });
};

export const getWalletMethods = (state: BudgetState) => normalizeWalletMethods(state.walletMethods ?? defaultWalletMethods);

// Keep historical accounts visible even if they are removed from the entry list.
export const allWalletMethods = (state: BudgetState) => normalizeWalletMethods([
  ...getWalletMethods(state),
  ...state.incomes.map(item => item.paymentMethod || ""),
  ...state.expenses.map(item => item.paymentMethod || ""),
  ...(state.receivables || []).filter(item => !item.goalId).map(item => item.paymentMethod || ""),
  ...(state.receivablePayments || []).filter(item => !item.goalId).map(item => item.paymentMethod || ""),
  ...state.savingsTransactions.map(item => item.paymentMethod || ""),
  ...(state.debtPayments || []).map(item => item.paymentMethod || ""),
  ...(state.fundTransfers || []).flatMap(item => [item.fromMethod, item.toMethod])
]);

export const visibleWalletMethods = (state: BudgetState) => allWalletMethods(state).filter(method =>
  getWalletMethods(state).includes(method) || (["Ruru", "Joselle"] as const).some(person => walletBalance(state, person, method) !== 0)
);

export const walletRemovalError = (state: BudgetState, method: string) =>
  (["Ruru", "Joselle"] as const).some(person => walletBalance(state, person, method) !== 0) || state.savingsGoals.some(goal => goal.paymentMethod === method && goal.currentSavings > 0)
    ? "Transfer or clear this account's remaining balance before deleting it." : "";



export const fundTransferError = (state: BudgetState, transfer: Omit<FundTransfer, "id">): string => {
  if (transfer.toPerson !== undefined && !["Ruru", "Joselle"].includes(transfer.toPerson)) return "Choose the destination owner.";
  if (!["Ruru", "Joselle"].includes(transfer.person)) return "Choose whose funds to transfer.";
  if (!getWalletMethods(state).includes(transfer.fromMethod) || !getWalletMethods(state).includes(transfer.toMethod)) return "Choose a source and destination wallet.";
  const goal = transfer.toGoalId ? state.savingsGoals.find(item => item.id === transfer.toGoalId) : undefined;
  if (transfer.toGoalId && (!goal?.owner || goal.paymentMethod !== transfer.toMethod || (goal.owner !== "Combined" && goal.owner !== (transfer.toPerson || transfer.person)))) return "Choose your own or combined savings account.";
  const sourceGoal = transfer.fromGoalId ? state.savingsGoals.find(item => item.id === transfer.fromGoalId) : undefined;
  if (transfer.fromGoalId && (!sourceGoal?.owner || sourceGoal.paymentMethod !== transfer.fromMethod || (sourceGoal.owner !== "Combined" && sourceGoal.owner !== transfer.person))) return "Choose your own or combined savings account.";
  if (transfer.fromGoalId && transfer.fromGoalId === transfer.toGoalId) return "Choose different savings accounts.";
  if (!transfer.fromGoalId && !transfer.toGoalId && transfer.fromMethod === transfer.toMethod && transfer.person === (transfer.toPerson || transfer.person)) return "Choose different source and destination wallets.";
  if (!Number.isFinite(transfer.amount) || transfer.amount <= 0 || Math.abs(transfer.amount * 100 - Math.round(transfer.amount * 100)) > 0.000001) return "Enter a positive amount with up to two decimal places.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(transfer.date) || !Number.isFinite(Date.parse(transfer.date))) return "Choose a valid transfer date.";
  if (sourceGoal && Math.round(transfer.amount * 100) > Math.round(sourceGoal.currentSavings * 100)) return "The source savings account has insufficient available funds.";
  if (!sourceGoal && Math.round(transfer.amount * 100) > Math.round(walletBalance(state, transfer.person, transfer.fromMethod) * 100)) return "The source wallet has insufficient available funds.";
  return "";
};

export const applyFundTransfer = (state: BudgetState, transfer: FundTransfer): BudgetState => {
  if (fundTransferError(state, transfer) || (state.fundTransfers || []).some(item => item.id === transfer.id)) return state;
  if (transfer.fromGoalId && transfer.toGoalId) {
    return { ...state, fundTransfers: [transfer, ...(state.fundTransfers || [])], savingsGoals: state.savingsGoals.map(goal => goal.id === transfer.fromGoalId ? { ...goal, currentSavings: (Math.round(goal.currentSavings * 100) - Math.round(transfer.amount * 100)) / 100 } : goal.id === transfer.toGoalId ? { ...goal, currentSavings: (Math.round(goal.currentSavings * 100) + Math.round(transfer.amount * 100)) / 100, contributionThisCutoff: (Math.round(goal.contributionThisCutoff * 100) + Math.round(transfer.amount * 100)) / 100 } : goal) };
  }
  if (transfer.fromGoalId) {
    const sourceGoal = state.savingsGoals.find(goal => goal.id === transfer.fromGoalId)!;
    const transaction = { id: transfer.id, goalId: sourceGoal.id, goalName: sourceGoal.name, person: transfer.person, paymentMethod: transfer.toMethod, amount: transfer.amount, date: transfer.date, cutoffId: transfer.cutoffId, type: "Withdrawal" as const, recordOnly: true, notes: transfer.notes };
    return { ...state, fundTransfers: [{ ...transfer, fromGoalName: sourceGoal.name }, ...(state.fundTransfers || [])], savingsTransactions: [transaction, ...state.savingsTransactions], savingsGoals: state.savingsGoals.map(goal => goal.id === sourceGoal.id ? { ...goal, currentSavings: (Math.round(goal.currentSavings * 100) - Math.round(transfer.amount * 100)) / 100 } : goal) };
  }
  if (transfer.toGoalId) {
    const transaction = { id: transfer.id, goalId: transfer.toGoalId, person: transfer.person, paymentMethod: transfer.fromMethod, amount: transfer.amount, date: transfer.date, cutoffId: transfer.cutoffId, type: "Contribution" as const, recordOnly: true, notes: transfer.notes };
    return { ...state, fundTransfers: [transfer, ...(state.fundTransfers || [])], savingsTransactions: [transaction, ...state.savingsTransactions], savingsGoals: state.savingsGoals.map(goal => goal.id === transfer.toGoalId ? { ...goal, currentSavings: Math.round((goal.currentSavings + transfer.amount) * 100) / 100, contributionThisCutoff: Math.round((goal.contributionThisCutoff + transfer.amount) * 100) / 100 } : goal) };
  }
  return { ...state, fundTransfers: [transfer, ...(state.fundTransfers || [])] };
};

export const savingsForOwner = (state: BudgetState, owner: "Ruru" | "Joselle" | "Combined") => state.savingsGoals.filter(goal => goal.owner === owner);

export const namedSavingsError = (state: BudgetState, transaction: Omit<import("@/src/types/budget").SavingsTransaction, "id">): string => {
  const goal = state.savingsGoals.find(item => item.id === transaction.goalId);
  if (!goal?.owner || !goal.paymentMethod) return "Choose a savings account created in Settings.";
  if (transaction.type !== "Contribution") return "Choose a savings contribution.";
  if (!transaction.person || !["Ruru", "Joselle"].includes(transaction.person)) return "Choose who is contributing.";
  if (goal.owner !== "Combined" && goal.owner !== transaction.person) return "The contributor must match the savings owner.";
  if (transaction.paymentMethod !== goal.paymentMethod) return "Use the bank or wallet assigned to this savings account.";
  if (!getWalletMethods(state).includes(goal.paymentMethod)) return "Add this bank or wallet in Settings before contributing.";
  if (!Number.isFinite(transaction.amount) || transaction.amount <= 0 || Math.abs(transaction.amount * 100 - Math.round(transaction.amount * 100)) > 0.000001) return "Enter a positive amount with up to two decimal places.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(transaction.date) || !Number.isFinite(Date.parse(transaction.date))) return "Choose a valid date.";
  return "";
};

export const applyNamedSavings = (state: BudgetState, transaction: import("@/src/types/budget").SavingsTransaction): BudgetState => {
  if (namedSavingsError(state, transaction) || state.savingsTransactions.some(item => item.id === transaction.id)) return state;
  return { ...state, savingsTransactions: [{ ...transaction, recordOnly: true }, ...state.savingsTransactions], savingsGoals: state.savingsGoals.map(goal => goal.id === transaction.goalId ? { ...goal, currentSavings: Math.round((goal.currentSavings + transaction.amount) * 100) / 100, contributionThisCutoff: Math.round((goal.contributionThisCutoff + transaction.amount) * 100) / 100 } : goal) };
};


export const savingsDeletionError = (state: BudgetState, input: import("@/src/types/budget").SavingsDeletion): string => {
  const goal = state.savingsGoals.find(item => item.id === input.goalId);
  if (!goal) return "This savings account no longer exists.";
  if (!Number.isFinite(goal.currentSavings) || goal.currentSavings < 0) return "The savings balance must be zero or positive before deleting.";
  if (goal.currentSavings !== input.balance) return "The savings balance changed. Close this dialog and review the updated balance before deleting.";
  if (goal.currentSavings === 0) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !Number.isFinite(Date.parse(input.date))) return "Choose a valid transfer date.";
  const destination = input.destination;
  if (!destination) return "Choose where to transfer the savings balance.";
  if (destination.type === "wallet") {
    if (!["Ruru", "Joselle"].includes(destination.person) || !getWalletMethods(state).includes(destination.paymentMethod)) return "Choose a valid wallet and its owner.";
  } else if (destination.type === "savings") {
    if (destination.goalId === goal.id || !state.savingsGoals.some(item => item.id === destination.goalId && item.owner)) return "Choose a different savings account.";
  } else return "Choose a valid transfer destination.";
  return "";
};

export const applySavingsDeletion = (state: BudgetState, input: import("@/src/types/budget").SavingsDeletion, recordId: string): BudgetState => {
  if (savingsDeletionError(state, input)) return state;
  const goal = state.savingsGoals.find(item => item.id === input.goalId)!;
  const destination = input.destination;
  const balance = Math.round(goal.currentSavings * 100) / 100;
  // Retain historical wallet effects and exclude deleted-goal history from general savings totals.
  const history = state.savingsTransactions.map(transaction => transaction.goalId === goal.id ? { ...transaction, goalName: goal.name } : transaction);
  const transactions: import("@/src/types/budget").SavingsTransaction[] = [];
  if (balance > 0 && destination) {
    transactions.push({ id: recordId + "-out", goalId: goal.id, goalName: goal.name, amount: balance, date: input.date, cutoffId: input.cutoffId, type: "Withdrawal", recordOnly: destination.type !== "wallet", person: destination.type === "wallet" ? destination.person : undefined, paymentMethod: destination.type === "wallet" ? destination.paymentMethod : undefined, notes: "Balance transferred when deleting " + goal.name });
    if (destination.type === "savings") transactions.push({ id: recordId + "-in", goalId: destination.goalId, amount: balance, date: input.date, cutoffId: input.cutoffId, type: "Contribution", recordOnly: true, notes: "Transferred from deleted savings: " + goal.name });
  }
  return { ...state, savingsGoals: state.savingsGoals.filter(item => item.id !== goal.id).map(item => balance > 0 && destination?.type === "savings" && item.id === destination.goalId ? { ...item, currentSavings: Math.round((item.currentSavings + balance) * 100) / 100 } : item), savingsTransactions: [...transactions, ...history] };
};
