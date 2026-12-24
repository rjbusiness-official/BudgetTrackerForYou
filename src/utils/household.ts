import type { BudgetState } from "@/src/types/budget";

// Persisted owner values stay stable when a household changes its display names.
export function personLabel(state: BudgetState, person?: string): string {
  if (person === "Ruru" || person === "Husband") return state.profile.husbandName?.trim() || "Husband";
  if (person === "Joselle" || person === "Wife") return state.profile.wifeName?.trim() || "Wife";
  if (person === "Shared") return "Shared Money";
  return person || "Combined";
}

export function householdNamesError(husbandName: string, wifeName: string): string {
  if (!husbandName.trim() || !wifeName.trim()) return "Enter a name for both husband and wife.";
  if (husbandName.trim().length > 80 || wifeName.trim().length > 80) return "Use 80 characters or fewer for each name.";
  return "";
}
