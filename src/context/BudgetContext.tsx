"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { budgetDataRevision, createDemoBudgetState, resetOutdatedBudget } from "@/src/data/demoData";
import { useAuth } from "@/src/context/AuthContext";
import { supabase } from "@/src/lib/supabase";
import type {
  Bill,
  BudgetCategory,
  BudgetState,
  CoupleProfile,
  DailyBudget,
  Debt,
  DebtPayment,
  DebtPlanSettings,
  Expense,
  FamilyShare,
  FundTransfer,
  Income,
  SalarySavingsRecord,
  SavingsGoal,
  SavingsDeletion,
  SavingsTransaction,
  VacationPlan,
  WishlistItem
} from "@/src/types/budget";
import { applySavingsDeletion, savingsDeletionError, applyNamedSavings, namedSavingsError, normalizeWalletMethods, applyFundTransfer, fundTransferError, applyDebtPayment, payBill, availableSavings, walletBalance, eachDay, expensesForSalaryPeriod, getActiveCutoff, normalizeImportedState, uid } from "@/src/utils/finance";

import { normalizeExpenseTypes } from "@/src/utils/expenseTypes";
import { normalizeBillCategories } from "@/src/utils/monthlyBills";
import { applyReceivable, applyReceivablePayment, receivableError, receivablePaymentError, migrateLendingExpenses } from "@/src/utils/finance";
import type { Receivable, ReceivablePayment } from "@/src/types/budget";

interface SalaryWorkflowInput {
 income: Omit<Income, "id">;
 allocations: { category: string; amount: number }[];
 debtPayments: { debtId: string; amount: number }[];
}

interface BudgetActions {
  lendMoney: (record: Omit<Receivable, "id">) => string;
  receiveReceivable: (payment: Omit<ReceivablePayment, "id">) => string;
  contributeToSavings: (transaction: Omit<SavingsTransaction, "id">) => string;
  setWalletMethods: (methods: string[]) => void;
  transferFunds: (transfer: Omit<FundTransfer, "id">) => string;
  setExpenseTypes: (types: string[]) => void;
  setMonthlyBillCategories: (categories: string[]) => void;
 recordSalaryWorkflow: (input: SalaryWorkflowInput) => void;
  updateDebtPlan: (plan: DebtPlanSettings) => void;
  upsertVacationPlan: (plan: VacationPlan | Omit<VacationPlan, "id">) => void;
  deleteVacationPlan: (id: string) => void;
  setActiveCutoff: (cutoffId: string) => void;
  updateProfile: (profile: Partial<CoupleProfile>) => void;
  resetDemoData: (password: string) => Promise<void>;
  importData: (state: BudgetState) => void;
  addIncome: (income: Omit<Income, "id">) => string;
  updateIncome: (income: Income) => void;
  deleteIncome: (id: string) => void;
  setSalaryAllocation: (incomeId: string, category: string, amount: number) => void;
  addExpense: (expense: Omit<Expense, "id">) => void;
  updateExpense: (expense: Expense) => void;
  deleteExpense: (id: string) => void;
  updateCategory: (category: BudgetCategory) => void;
  addCategory: (category: Omit<BudgetCategory, "id">) => void;
  deleteCategory: (id: string) => void;
  copyPreviousBudget: () => void;
  setDailyPlan: (date: string, planned: number) => void;
  generateEqualDailyPlan: () => void;
  carryForwardUnused: (date: string) => void;
  upsertBill: (bill: Bill | Omit<Bill, "id">) => void;
  deleteBill: (id: string) => void;
  markBillPaid: (billId: string, createExpense: boolean) => void;
  upsertDebt: (debt: Debt | Omit<Debt, "id">) => void;
  deleteDebt: (id: string) => void;
  recordDebtPayment: (payment: Omit<DebtPayment, "id">) => void;
  upsertSavingsGoal: (goal: SavingsGoal | Omit<SavingsGoal, "id">) => void;
  deleteSavingsGoal: (input: SavingsDeletion) => string;
  addSavingsTransaction: (transaction: Omit<SavingsTransaction, "id">) => void;
  upsertWishlistItem: (item: WishlistItem | Omit<WishlistItem, "id">) => void;
  deleteWishlistItem: (id: string) => void;
  markWishlistPurchased: (itemId: string, actualCost: number) => void;
  upsertFamilyShare: (item: FamilyShare | Omit<FamilyShare, "id">) => void;
  deleteFamilyShare: (id: string) => void;
}

interface BudgetSyncStatus {
  isLoading: boolean;
  isSaving: boolean;
  error: string;
  lastSavedAt: string | null;
  source: "local" | "supabase";
}

interface BudgetContextValue {
  state: BudgetState;
  actions: BudgetActions;
  sync: BudgetSyncStatus;
  retrySave: () => void;
}

const BudgetContext = createContext<BudgetContextValue | null>(null);

const hasId = <T extends object>(value: T): value is T & { id: string } => "id" in value && typeof value.id === "string" && Boolean(value.id);

const demoRecordIds = new Set([
  "inc-ruru-salary",
  "inc-joselle-salary",
  "inc-side",
  "inc-prev-ruru",
  "inc-prev-joselle",
  "cat-debt",
  "cat-bills",
  "cat-food",
  "prev-debt",
  "prev-bills",
  "prev-food",
  "exp-1",
  "exp-2",
  "exp-prev-1",
  "bill-electricity",
  "bill-internet",
  "debt-card",
  "debt-phone",
  "save-emergency",
  "save-travel",
  "wish-fridge",
  "wish-vacation",
  "family-parents",
  "family-inlaws",
  "rec-internet",
  "rec-family",
  "rec-savings"
]);

const demoArrayKeys = [
  "incomes",
  "salaryAllocations",
  "salarySavingsRecords",
  "budgetCategories",
  "dailyBudgets",
  "expenses",
  "bills",
  "debts",
  "debtPayments",
  "savingsGoals",
  "savingsTransactions",
  "wishlistItems",
  "familyShares",
  "recurringTransactions"
] as const;

const containsOldDemoData = (state: BudgetState) =>
  state.household?.id === "household-ruru-joselle" ||
  state.profile?.demoToday === "2026-09-20" ||
  demoArrayKeys.some((key) => state[key].some((item) => demoRecordIds.has(item.id)));

const isSalaryIncome = (income: Income) => income.type === "Salary" || income.source === "Salary";

const salaryIncomeRecords = (state: BudgetState) =>
  state.incomes.filter(isSalaryIncome).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

const salaryAllocationsFor = (state: BudgetState, incomeId: string) =>
  state.salaryAllocations.filter((allocation) => allocation.incomeId === incomeId);

const recalculateSalarySavingsRecords = (state: BudgetState): BudgetState => {
  const salaries = salaryIncomeRecords(state);
  const salaryIds = new Set(salaries.map((income) => income.id));
  const records: SalarySavingsRecord[] = [];

  salaries.forEach((salary, index) => {
    if (salary.paymentMethod) return;
    const nextSalary = salaries.slice(index + 1).find((income) => income.person === salary.person);
    if (!nextSalary) return;
    const allocated = salaryAllocationsFor(state, salary.id).reduce((sum, allocation) => sum + allocation.amount, 0);
    const lent = (state.receivables || []).filter(r => !r.goalId && (r.person === "Ruru" ? "Husband" : r.person === "Joselle" ? "Wife" : "Shared") === salary.person && r.date >= salary.date && r.date < nextSalary.date).reduce((n,r)=>n+r.amount,0);
    const spent = expensesForSalaryPeriod(state, salary, nextSalary).reduce((sum, expense) => sum + expense.amount, 0) + lent;
    const excess = Math.round(Math.max(0, salary.amount - allocated - spent) * 100) / 100;
    if (excess <= 0) return;
    records.push({
      id: "salary-saving-" + salary.id,
      incomeId: salary.id,
      nextIncomeId: nextSalary.id,
      amount: excess,
      date: nextSalary.date,
      note: "Excess money from previous salary"
    });
  });

  return {
    ...state,
    salaryAllocations: state.salaryAllocations.filter((allocation) => salaryIds.has(allocation.incomeId)),
    salarySavingsRecords: records
  };
};

const cleanIncomingState = (state: BudgetState) => {
  const normalized = normalizeImportedState(resetOutdatedBudget(state));
  return recalculateSalarySavingsRecords(containsOldDemoData(normalized) ? createDemoBudgetState() : normalized);
};
export function BudgetProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return <AccountBudgetProvider key={user?.id || "signed-out"}>{children}</AccountBudgetProvider>;
}

function AccountBudgetProvider({ children }: { children: React.ReactNode }) {
  const { user, verifyPassword, signOut } = useAuth();
  const userId = user?.id;
  const [state, setState] = useState<BudgetState>(createDemoBudgetState);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saveAttempt, setSaveAttempt] = useState(0);
  const [remoteReady, setRemoteReady] = useState(!supabase);
  const [sync, setSync] = useState<BudgetSyncStatus>({
    isLoading: Boolean(supabase),
    isSaving: false,
    error: "",
    lastSavedAt: null,
    source: supabase ? "supabase" : "local"
  });

  useEffect(() => {
    // Never hydrate a signed-in account from another account's browser cache.
    try { window.localStorage.removeItem("budget-tracker-for-you-v1-empty"); } catch { /* Storage can be disabled; cloud loading still works. */ }
    if (!supabase || !userId) return;

    let alive = true;
    supabase
      .from("user_budgets")
      .select("budget_state, updated_at")
      .eq("owner_id", userId)
      .limit(1)
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) {
          setSync((current) => ({ ...current, isLoading: false, error: error.message }));
          return;
        }

        const remote = data?.[0] as { budget_state?: BudgetState; updated_at?: string } | undefined;
        if (remote?.budget_state) setState(cleanIncomingState(remote.budget_state));
        setSync((current) => ({ ...current, isLoading: false, error: "", lastSavedAt: remote?.updated_at || current.lastSavedAt }));
        setRemoteReady(true);
      });

    return () => {
      alive = false;
    };
  }, [userId, loadAttempt]);

  useEffect(() => {
    document.documentElement.classList.remove("dark");

    if (!supabase || !user || !remoteReady) return;

    const saveClient = supabase;
    const timeout = window.setTimeout(() => {
      setSync((current) => ({ ...current, isSaving: true, error: "" }));
      saveClient
        .from("user_budgets")
        .upsert({
          owner_id: user.id,
          budget_state: state,
          updated_at: new Date().toISOString()
        }, { onConflict: "owner_id" })
        .then(({ error }) => {
          setSync((current) => ({
            ...current,
            isSaving: false,
            error: error?.message || "",
            lastSavedAt: error ? current.lastSavedAt : new Date().toISOString(),
            source: "supabase"
          }));
        });
    }, 700);

    return () => window.clearTimeout(timeout);
  }, [remoteReady, state, user, saveAttempt]);

  const setActiveCutoff = useCallback((cutoffId: string) => {
    setState((current) => ({ ...current, activeCutoffId: cutoffId }));
  }, []);

  const updateProfile = useCallback((profile: Partial<CoupleProfile>) => {
    setState((current) => ({
      ...current,
      profile: { ...current.profile, ...profile, currency: "PHP", theme: "light" },
      users: current.users.map(person => ({ ...person, name: (person.role === "husband" ? profile.husbandName : profile.wifeName) ?? person.name }))
    }));
  }, []);

  const resetDemoData = useCallback(async (password: string) => {
    if (!userId) throw new Error("Sign in again before resetting your budget.");
    if (!remoteReady) throw new Error("Wait for your budget to finish loading before resetting.");
    await verifyPassword(password);
    setState(createDemoBudgetState());
  }, [userId, remoteReady, verifyPassword]);

  const importData = useCallback((nextState: BudgetState) => setState(cleanIncomingState({ ...nextState, dataRevision: budgetDataRevision })), []);

  const addIncome = useCallback((income: Omit<Income, "id">) => {
    const id = uid("income");
    setState((current) => recalculateSalarySavingsRecords({ ...current, incomes: [{ ...income, id }, ...current.incomes] }));
    return id;
  }, []);

  const updateIncome = useCallback((income: Income) => {
    setState((current) => recalculateSalarySavingsRecords(migrateLendingExpenses({ ...current, receivablePayments: (current.receivablePayments || []).filter(p => p.incomeId !== income.id), incomes: current.incomes.map((item) => item.id === income.id ? income : item) })));
  }, []);

  const deleteIncome = useCallback((id: string) => {
    setState((current) => recalculateSalarySavingsRecords({ ...current, receivablePayments: (current.receivablePayments || []).filter(p => p.incomeId !== id), incomes: current.incomes.filter((item) => item.id !== id), salaryAllocations: current.salaryAllocations.filter((allocation) => allocation.incomeId !== id) }));
  }, []);

  const setSalaryAllocation = useCallback((incomeId: string, category: string, amount: number) => {
    setState((current) => {
      const trimmedCategory = category.trim();
      if (!trimmedCategory) return current;
      const existing = current.salaryAllocations.find((allocation) => allocation.incomeId === incomeId && allocation.category === trimmedCategory);
      const salaryAllocations = amount <= 0
        ? current.salaryAllocations.filter((allocation) => !(allocation.incomeId === incomeId && allocation.category === trimmedCategory))
        : existing
          ? current.salaryAllocations.map((allocation) => allocation.id === existing.id ? { ...allocation, amount } : allocation)
          : [{ id: uid("salaryalloc"), incomeId, category: trimmedCategory, amount }, ...current.salaryAllocations];
      return recalculateSalarySavingsRecords({ ...current, salaryAllocations });
    });
  }, []);

  const addExpense = useCallback((expense: Omit<Expense, "id">) => {
    const createdAt = new Date().toISOString();
    setState((current) => recalculateSalarySavingsRecords(migrateLendingExpenses({ ...current, expenses: [{ ...expense, date: expense.date.slice(0, 10), createdAt, id: uid("expense") }, ...current.expenses] })));
  }, []);

  const updateExpense = useCallback((expense: Expense) => {
    setState((current) => recalculateSalarySavingsRecords(migrateLendingExpenses({ ...current, expenses: current.expenses.map((item) => item.id === expense.id ? expense : item) })));
  }, []);

  const deleteExpense = useCallback((id: string) => {
    setState((current) => recalculateSalarySavingsRecords({ ...current, expenses: current.expenses.filter((item) => item.id !== id) }));
  }, []);

  const updateCategory = useCallback((category: BudgetCategory) => {
    setState((current) => ({ ...current, budgetCategories: current.budgetCategories.map((item) => item.id === category.id ? category : item) }));
  }, []);

  const addCategory = useCallback((category: Omit<BudgetCategory, "id">) => {
    setState((current) => ({ ...current, budgetCategories: [...current.budgetCategories, { ...category, id: uid("category") }] }));
  }, []);

  const deleteCategory = useCallback((id: string) => {
    setState((current) => ({ ...current, budgetCategories: current.budgetCategories.filter((item) => item.id !== id) }));
  }, []);

  const copyPreviousBudget = useCallback(() => {
    setState((current) => {
      const activeIndex = current.cutoffs.findIndex((cutoff) => cutoff.id === current.activeCutoffId);
      const previous = current.cutoffs[Math.max(0, activeIndex - 1)];
      if (!previous || previous.id === current.activeCutoffId) return current;
      const previousCategories = current.budgetCategories.filter((category) => category.cutoffId === previous.id);
      const activeCategories = current.budgetCategories.filter((category) => category.cutoffId === current.activeCutoffId);
      const copied = [...current.budgetCategories];
      previousCategories.forEach((previousCategory) => {
        const existing = activeCategories.find((category) => category.name === previousCategory.name);
        if (existing) {
          const index = copied.findIndex((category) => category.id === existing.id);
          copied[index] = { ...existing, planned: previousCategory.planned, group: previousCategory.group };
        } else {
          copied.push({ ...previousCategory, id: uid("category"), cutoffId: current.activeCutoffId });
        }
      });
      return { ...current, budgetCategories: copied };
    });
  }, []);

  const setDailyPlan = useCallback((date: string, planned: number) => {
    setState((current) => ({
      ...current,
      dailyBudgets: current.dailyBudgets.map((daily) => daily.cutoffId === current.activeCutoffId && daily.date === date ? { ...daily, planned } : daily)
    }));
  }, []);

  const generateEqualDailyPlan = useCallback(() => {
    setState((current) => {
      const cutoff = getActiveCutoff(current);
      const categories = current.budgetCategories.filter((category) => category.cutoffId === cutoff.id);
      const spendable = categories
        .filter((category) => category.group === "spendable" || category.group === "personal" || category.group === "custom")
        .reduce((sum, category) => sum + category.planned, 0);
      const days = eachDay(cutoff.startDate, cutoff.endDate);
      const equal = Math.round((spendable / days.length) * 100) / 100;
      const existing = current.dailyBudgets.filter((daily) => daily.cutoffId !== cutoff.id);
      const generated: DailyBudget[] = days.map((date) => ({
        id: uid("daily"),
        date,
        cutoffId: cutoff.id,
        planned: equal,
        categoryPlans: []
      }));
      return { ...current, dailyBudgets: [...existing, ...generated] };
    });
  }, []);

  const carryForwardUnused = useCallback((date: string) => {
    setState((current) => {
      const expenses = current.expenses.filter((expense) => expense.cutoffId === current.activeCutoffId);
      const daily = current.dailyBudgets.find((item) => item.cutoffId === current.activeCutoffId && item.date === date);
      if (!daily) return current;
      const actual = expenses.filter((expense) => expense.date === date).reduce((sum, expense) => sum + expense.amount, 0);
      const unused = Math.max(0, daily.planned - actual);
      const futureDays = current.dailyBudgets.filter((item) => item.cutoffId === current.activeCutoffId && item.date > date);
      if (unused <= 0 || futureDays.length === 0) return current;
      const addPerDay = Math.round((unused / futureDays.length) * 100) / 100;
      return {
        ...current,
        dailyBudgets: current.dailyBudgets.map((item) => {
          if (item.id === daily.id) return { ...item, carriedForward: (item.carriedForward || 0) + unused };
          if (item.cutoffId === current.activeCutoffId && item.date > date) return { ...item, planned: item.planned + addPerDay };
          return item;
        })
      };
    });
  }, []);

  const upsertBill = useCallback((bill: Bill | Omit<Bill, "id">) => {
    setState((current) => {
      if (hasId(bill)) {
        return { ...current, bills: current.bills.map((item) => item.id === bill.id ? bill : item) };
      }
      return { ...current, bills: [{ ...bill, id: uid("bill") }, ...current.bills] };
    });
  }, []);

  const deleteBill = useCallback((id: string) => {
    setState((current) => ({ ...current, bills: current.bills.filter((bill) => bill.id !== id) }));
  }, []);

  const markBillPaid = useCallback((billId: string, createExpense: boolean) => {
    setState(current => payBill(current, billId, new Date().toLocaleDateString("en-CA"), createExpense));
  }, []);

  const upsertDebt = useCallback((debt: Debt | Omit<Debt, "id">) => {
    setState((current) => {
      if (hasId(debt)) return { ...current, debts: current.debts.map((item) => item.id === debt.id ? debt : item) };
      return { ...current, debts: [{ ...debt, id: uid("debt") }, ...current.debts] };
    });
  }, []);

  const deleteDebt = useCallback((id: string) => {
    setState((current) => ({ ...current, debts: current.debts.filter((debt) => debt.id !== id), debtPayments: current.debtPayments.filter((payment) => payment.debtId !== id) }));
  }, []);

  const recordDebtPayment = useCallback((payment: Omit<DebtPayment, "id">) => {
    setState(current => applyDebtPayment(current, { ...payment, id: uid("debtpay") }));
  }, []);

  const upsertSavingsGoal = useCallback((goal: SavingsGoal | Omit<SavingsGoal, "id">) => {
    setState((current) => {
      if (hasId(goal)) return { ...current, savingsGoals: current.savingsGoals.map((item) => item.id === goal.id ? goal : item) };
      return { ...current, savingsGoals: [{ ...goal, id: uid("goal") }, ...current.savingsGoals] };
    });
  }, []);

  const deleteSavingsGoal = useCallback((input: SavingsDeletion) => {
    const error = savingsDeletionError(state, input);
    if (error) return error;
    const recordId = uid("savings-close");
    setState(current => applySavingsDeletion(current, input, recordId));
    return "";
  }, [state]);

  const addSavingsTransaction = useCallback((transaction: Omit<SavingsTransaction, "id">) => {
    setState((current) => {
      if (!Number.isFinite(transaction.amount) || transaction.amount <= 0) return current;
      if (transaction.type === "Withdrawal" && transaction.amount > availableSavings(current, transaction.goalId)) return current;
      if (transaction.type === "Contribution" && transaction.person && transaction.paymentMethod && transaction.amount > walletBalance(current, transaction.person, transaction.paymentMethod)) return current;
      return ({
      ...current,
      savingsTransactions: [{ ...transaction, id: uid("savingtx") }, ...current.savingsTransactions],
      savingsGoals: current.savingsGoals.map((goal) => {
        if (goal.id !== transaction.goalId) return goal;
        const delta = transaction.type === "Contribution" ? transaction.amount : -transaction.amount;
        return { ...goal, currentSavings: Math.max(0, goal.currentSavings + delta), contributionThisCutoff: transaction.type === "Contribution" ? goal.contributionThisCutoff + transaction.amount : goal.contributionThisCutoff };
      })
    }); });
  }, []);

  const upsertWishlistItem = useCallback((item: WishlistItem | Omit<WishlistItem, "id">) => {
    setState((current) => {
      if (hasId(item)) return { ...current, wishlistItems: current.wishlistItems.map((wishlistItem) => wishlistItem.id === item.id ? item : wishlistItem) };
      return { ...current, wishlistItems: [{ ...item, id: uid("wish") }, ...current.wishlistItems] };
    });
  }, []);

  const deleteWishlistItem = useCallback((id: string) => {
    setState((current) => ({ ...current, wishlistItems: current.wishlistItems.filter((item) => item.id !== id) }));
  }, []);

  const markWishlistPurchased = useCallback((itemId: string, actualCost: number) => {
    setState((current) => {
      const item = current.wishlistItems.find((wishlistItem) => wishlistItem.id === itemId);
      if (!item) return current;
      const today = current.profile.demoToday;
      return {
        ...current,
        wishlistItems: current.wishlistItems.map((wishlistItem) => wishlistItem.id === itemId ? { ...wishlistItem, status: "Purchased", actualCost } : wishlistItem),
        expenses: [{ id: uid("expense"), name: item.name, amount: actualCost, category: "Planned Purchases", paidBy: "Shared Money", date: today, paymentMethod: "Bank Transfer", cutoffId: current.activeCutoffId, wishlistItemId: itemId }, ...current.expenses]
      };
    });
  }, []);

  const upsertFamilyShare = useCallback((item: FamilyShare | Omit<FamilyShare, "id">) => {
    setState((current) => {
      if (hasId(item)) return { ...current, familyShares: current.familyShares.map((share) => share.id === item.id ? item : share) };
      return { ...current, familyShares: [{ ...item, id: uid("family") }, ...current.familyShares] };
    });
  }, []);

  const deleteFamilyShare = useCallback((id: string) => {
    setState((current) => ({ ...current, familyShares: current.familyShares.filter((item) => item.id !== id) }));
  }, []);

  const upsertVacationPlan = useCallback((plan: VacationPlan | Omit<VacationPlan, "id">) => {
    setState(current => ({ ...current, vacationPlans: "id" in plan
      ? current.vacationPlans.map(item => item.id === plan.id ? plan : item)
      : [{ ...plan, id: uid("vacation") }, ...current.vacationPlans] }));
  }, []);

  const deleteVacationPlan = useCallback((id: string) => {
    setState(current => ({ ...current, vacationPlans: current.vacationPlans.filter(plan => plan.id !== id) }));
  }, []);

  const updateDebtPlan = useCallback((debtPlan: DebtPlanSettings) => {
    if (!Number.isFinite(debtPlan.monthlyBudget) || debtPlan.monthlyBudget < 0) return;
    setState(current => ({ ...current, debtPlan }));
  }, []);

  const recordSalaryWorkflow = useCallback((input: SalaryWorkflowInput) => {
    setState(current => {
      const { income, allocations, debtPayments } = input;
      const allAmounts = [...allocations, ...debtPayments];
      if (!Number.isFinite(income.amount) || income.amount <= 0 || allAmounts.some(a => !Number.isFinite(a.amount) || a.amount < 0) || Math.round(allAmounts.reduce((n,a)=>n+a.amount,0)*100) > Math.round(income.amount*100)) return current;
      if (debtPayments.some(p => !current.debts.some(d => d.id === p.debtId && d.remainingBalance >= p.amount))) return current;
      const id = uid("income");
      const person = income.person === "Husband" ? "Ruru" as const : "Joselle" as const;
      let next: BudgetState = { ...current, incomes: [{ ...income, id }, ...current.incomes], salaryAllocations: [...current.salaryAllocations, ...allocations.filter(a=>a.amount>0).map(a=>({ ...a, id:uid("salaryalloc"), incomeId:id }))] };
      for (const payment of debtPayments) next = applyDebtPayment(next, { ...payment, incomeId:id, id:uid("debtpay"), person, paymentMethod:income.paymentMethod, date:income.date, cutoffId:income.cutoffId, paymentSource:"Salary - " + person });
      const savings = allocations.find(a=>a.category === "Savings")?.amount || 0;
      if (savings > 0) next = { ...next, savingsTransactions: [{ id:uid("savingtx"), amount:savings, date:income.date, cutoffId:income.cutoffId, type:"Contribution", person, paymentMethod:income.paymentMethod, notes:income.type === "Salary" ? "Salary savings" : "Direct to savings" }, ...next.savingsTransactions] };
      return recalculateSalarySavingsRecords(next);
    });
  }, []);

  const setMonthlyBillCategories = useCallback((categories: string[]) => {
    setState(current => ({ ...current, monthlyBillCategories: normalizeBillCategories(categories) }));
  }, []);

  const setExpenseTypes = useCallback((types: string[]) => {
    setState(current => ({ ...current, expenseTypes: normalizeExpenseTypes(types) }));
  }, []);

  const transferFunds = useCallback((transfer: Omit<FundTransfer, "id">) => {
    const error = fundTransferError(state, transfer);
    if (error) return error;
    const record = { ...transfer, id: uid("transfer") };
    setState(current => applyFundTransfer(current, record));
    return "";
  }, [state]);

  const setWalletMethods = useCallback((methods: string[]) => {
    setState(current => ({ ...current, walletMethods: normalizeWalletMethods(methods) }));
  }, []);

  const contributeToSavings = useCallback((transaction: Omit<SavingsTransaction, "id">) => {
    const error = namedSavingsError(state, transaction);
    if (error) return error;
    const record = { ...transaction, id: uid("savingtx") };
    setState(current => applyNamedSavings(current, record));
    return "";
  }, [state]);

  const lendMoney = useCallback((record: Omit<Receivable, "id">) => {
    const error = receivableError(state, record);
    if (error) return error;
    const next = {...record, id:uid("receivable")};
    setState(current => recalculateSalarySavingsRecords(applyReceivable(current,next)));
    return "";
  }, [state]);

  const receiveReceivable = useCallback((payment: Omit<ReceivablePayment, "id">) => {
    const error = receivablePaymentError(state,payment);
    if (error) return error;
    const next = {...payment,id:uid("repayment")};
    setState(current => applyReceivablePayment(current,next));
    return "";
  }, [state]);

  const actions = useMemo<BudgetActions>(() => ({
    lendMoney,
    receiveReceivable,
    contributeToSavings,
    setWalletMethods,
    transferFunds,
    setExpenseTypes,
    setMonthlyBillCategories,
    recordSalaryWorkflow,
    upsertVacationPlan,
    deleteVacationPlan,
    updateDebtPlan,
    setActiveCutoff,
    updateProfile,
    resetDemoData,
    importData,
    addIncome,
    updateIncome,
    deleteIncome,
    setSalaryAllocation,
    addExpense,
    updateExpense,
    deleteExpense,
    updateCategory,
    addCategory,
    deleteCategory,
    copyPreviousBudget,
    setDailyPlan,
    generateEqualDailyPlan,
    carryForwardUnused,
    upsertBill,
    deleteBill,
    markBillPaid,
    upsertDebt,
    deleteDebt,
    recordDebtPayment,
    upsertSavingsGoal,
    deleteSavingsGoal,
    addSavingsTransaction,
    upsertWishlistItem,
    deleteWishlistItem,
    markWishlistPurchased,
    upsertFamilyShare,
    deleteFamilyShare
  }), [
    lendMoney,
    receiveReceivable,
    contributeToSavings,
    setWalletMethods,
    transferFunds,
    setExpenseTypes,
    setMonthlyBillCategories,
    recordSalaryWorkflow,
    updateDebtPlan,
    upsertVacationPlan,
    deleteVacationPlan,
    setActiveCutoff,
    updateProfile,
    resetDemoData,
    importData,
    addIncome,
    updateIncome,
    deleteIncome,
    setSalaryAllocation,
    addExpense,
    updateExpense,
    deleteExpense,
    updateCategory,
    addCategory,
    deleteCategory,
    copyPreviousBudget,
    setDailyPlan,
    generateEqualDailyPlan,
    carryForwardUnused,
    upsertBill,
    deleteBill,
    markBillPaid,
    upsertDebt,
    deleteDebt,
    recordDebtPayment,
    upsertSavingsGoal,
    deleteSavingsGoal,
    addSavingsTransaction,
    upsertWishlistItem,
    deleteWishlistItem,
    markWishlistPurchased,
    upsertFamilyShare,
    deleteFamilyShare
  ]);

  if (!remoteReady) {
    return <main className="flex min-h-screen items-center justify-center bg-[#ded8ff] p-6">
      <section className="w-full max-w-md rounded-3xl bg-white p-6 text-center">
        <h1 className="text-xl font-semibold">{sync.error ? "Unable to load your budget" : "Loading your budget"}</h1>
        <p className="mt-3 text-sm text-slate-600">{sync.error ? "Your saved data has not been changed. Please retry or contact your administrator." : "Opening your private workspace."}</p>
        {sync.error ? <button className="mt-4 rounded-xl bg-slate-900 px-4 py-3 text-white" onClick={() => { setSync((current) => ({ ...current, isLoading: true, error: "" })); setLoadAttempt((attempt) => attempt + 1); }}>Retry</button> : null}
        {sync.error ? <button className="ml-3 mt-4 rounded-xl border px-4 py-3" onClick={() => void signOut()}>Sign out</button> : null}
      </section>
    </main>;
  }
  return <BudgetContext.Provider value={{ state, actions, sync, retrySave: () => setSaveAttempt((attempt) => attempt + 1) }}>{children}</BudgetContext.Provider>;
}

export const useBudget = () => {
  const value = useContext(BudgetContext);
  if (!value) throw new Error("useBudget must be used inside BudgetProvider");
  return value;
};

export const useBudgetSync = () => useContext(BudgetContext)?.sync;
