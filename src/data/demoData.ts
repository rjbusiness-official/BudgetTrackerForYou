import type { BudgetState } from "@/src/types/budget";

export const budgetDataRevision = "private-user-budget-v1";

export const createDemoBudgetState = (): BudgetState => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const [year, month, day] = today.split("-").map(Number);
  const monthKey = `${year}-${String(month).padStart(2, "0")}`;
  const monthLabel = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, 1)));
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const currentCutoffId = `cutoff-${monthKey}-01`;
  const nextCutoffId = `cutoff-${monthKey}-16`;
  return {
  dataRevision: budgetDataRevision,
  users: [
    { id: "budget-owner", householdId: "my-household", name: "Husband", role: "husband" },
    { id: "budget-partner", householdId: "my-household", name: "Wife", role: "wife" }
  ],
  household: {
    id: "my-household",
    name: "My household",
    husbandUserId: "budget-owner",
    wifeUserId: "budget-partner"
  },
  profile: {
    husbandName: "Husband",
    wifeName: "Wife",
    currency: "PHP",
    cutoff1Start: 1,
    cutoff1End: 15,
    cutoff2Start: 16,
    cutoff2End: "end",
    theme: "light",
    demoToday: today
  },
  cutoffs: [
    {
      id: currentCutoffId,
      label: `${monthLabel}: 1–15`,
      startDate: `${monthKey}-01`,
      endDate: `${monthKey}-15`,
      payday: `${monthKey}-15`,
      status: day <= 15 ? "current" : "previous"
    },
    {
      id: nextCutoffId,
      label: `${monthLabel}: 16–${lastDay}`,
      startDate: `${monthKey}-16`,
      endDate: `${monthKey}-${lastDay}`,
      payday: `${monthKey}-${lastDay}`,
      status: day <= 15 ? "future" : "current"
    }
  ],
  activeCutoffId: day <= 15 ? currentCutoffId : nextCutoffId,
  fundTransfers: [],
  incomes: [],
  salaryAllocations: [],
  salarySavingsRecords: [],
  budgetCategories: [],
  dailyBudgets: [],
  expenses: [],
  bills: [],
  debts: [],
  debtPayments: [],
  savingsGoals: [],
  savingsTransactions: [],
  wishlistItems: [],
  vacationPlans: [],
  familyShares: [],
  recurringTransactions: []
  };
};

// Reset pre-release data once; later saves retain the revision and their records.
export const resetOutdatedBudget = (state: BudgetState): BudgetState =>
  state.dataRevision === budgetDataRevision ? state : createDemoBudgetState();
