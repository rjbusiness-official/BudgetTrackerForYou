export const USERNAME_DOMAIN = "users.budgettracker.invalid";

export const normalizeUsername = (value) => typeof value === "string" ? value.trim().toLowerCase() : "";
export const validUsername = (value) => /^[a-z][a-z0-9_]{2,31}$/.test(value);
