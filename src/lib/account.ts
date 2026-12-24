import type { User } from "@supabase/supabase-js";

export const isAdminUser = (user: User | null) => user?.app_metadata?.role === "admin";

export const accountName = (user: User | null) =>
  String(user?.user_metadata?.display_name || user?.email?.split("@")[0] || "My budget");
