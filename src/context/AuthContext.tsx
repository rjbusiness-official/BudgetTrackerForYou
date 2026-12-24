"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { createClient } from "@supabase/supabase-js";
import { verifyResetPassword } from "@/src/utils/verifyResetPassword";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import { AmountPrivacyProvider } from "./AmountPrivacyContext";
import { Heart, PhilippinePeso } from "lucide-react";
import { Button, Field, cn, inputClass } from "@/src/components/ui";
import { isSupabaseConfigured, supabase, supabaseUrl, supabasePublishableKey } from "@/src/lib/supabase";
import { accountName, isAdminUser } from "@/src/lib/account";
import { normalizeUsername, validUsername } from "@/supabase/functions/_shared/usernames.mjs";

type AuthStatus = "checking" | "signed-out" | "signed-in";

interface AuthContextValue {
  user: SupabaseUser | null;
  username: string;
  isAdmin: boolean;
  accountUsername: string;
  refreshAccount: () => Promise<void>;
  signOut: () => Promise<void>;
  verifyPassword: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [accountUsername, setAccountUsername] = useState("");
  const [status, setStatus] = useState<AuthStatus>(isSupabaseConfigured ? "checking" : "signed-out");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;

    const authClient = supabase;
    authClient.auth.getSession().then(async ({ data, error: sessionError }) => {
      const verified = data.session ? await authClient.auth.getUser() : null;
      if (!alive) return;
      if (sessionError) setError("Your session could not be restored. Please sign in again.");
      setUser(verified?.data.user || null);
      setStatus(verified?.data.user ? "signed-in" : "signed-out");
    }).catch(() => {
      if (!alive) return;
      setError("Unable to restore your session. Please sign in again.");
      setStatus("signed-out");
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (_event === "INITIAL_SESSION") return;
      setUser(session?.user || null);
      setStatus(session?.user ? "signed-in" : "signed-out");
    });

    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error("Unable to sign out. Please try again.");
  }, []);

  const signIn = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setError("");
    setSubmitting(true);
    const form = new FormData(event.currentTarget);
    const login = String(form.get("login") || "").trim();
    const isEmailLogin = login.includes("@");
    const username = normalizeUsername(login);
    if (!isEmailLogin && !validUsername(username)) {
      setError("Enter your username, or use your email if you are the admin.");
      setSubmitting(false);
      return;
    }
    const email = login.toLowerCase();
    const password = String(form.get("password") || "");
    try {
      if (!isEmailLogin) {
        const result = await supabase.functions.invoke("username-login", { body: { username, password } });
        if (result.error || !result.data?.session) { setError("Login failed. Please check your username and password."); return; }
        const session = await supabase.auth.setSession(result.data.session);
        if (session.error) setError("Unable to start your session. Please retry.");
        return;
      }
      const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) setError("Login failed. Please check your login and password.");
      else if (isEmailLogin && !isAdminUser(data.user)) {
        await supabase.auth.signOut({ scope: "local" });
        setError("Please use your username to sign in.");
      }
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }, []);

  const verifyPassword = useCallback(async (password: string) => {
    // Verify separately so a failed attempt cannot replace the current session.
    const verificationClient = createClient(supabaseUrl, supabasePublishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
    await verifyResetPassword(verificationClient.auth, user, password);
  }, [user]);

  const refreshAccount = useCallback(async () => {
    if (!supabase || !user) return;
    const result = await supabase.from("account_usernames").select("username").eq("user_id", user.id).maybeSingle();
    if (result.error) throw new Error("Unable to load your username. Please retry.");
    setAccountUsername(result.data?.username || "");
  }, [user]);
  useEffect(() => {
    if (!supabase || !user) return;
    let active = true;
    supabase.from("account_usernames").select("username").eq("user_id", user.id).maybeSingle().then(({ data }) => {
      if (active) setAccountUsername(data?.username || "");
    });
    return () => { active = false; };
  }, [user]);
  const value = useMemo<AuthContextValue>(() => ({ user, username: accountName(user), isAdmin: isAdminUser(user), accountUsername, refreshAccount, signOut, verifyPassword }), [signOut, user, verifyPassword, accountUsername, refreshAccount]);

  if (!isSupabaseConfigured) {
    return <AuthShell title="Supabase setup needed" message="Add your Supabase URL and publishable key before logging in." />;
  }

  if (status === "checking") {
    return <AuthShell title="Budget Tracker" message="Checking your login session." />;
  }

  if (!user) {
    return (
      <AuthContext.Provider value={value}>
        <main className="flex min-h-screen items-center justify-center bg-[#ded8ff] p-4 text-slate-900">
          <section className="w-full max-w-md rounded-[2rem] border border-white/80 bg-white/95 p-6 shadow-[0_32px_90px_rgba(103,93,198,0.22)]">
            <div className="flex items-center gap-3">
              <span className="relative flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#6c63f6] to-[#8d85ff] text-white shadow-[0_12px_28px_rgba(103,93,198,0.28)]">
                <Heart size={25} fill="currentColor" strokeWidth={1.5} />
                <PhilippinePeso className="absolute -bottom-1 -right-1 rounded-full bg-white p-0.5 text-[#6c63f6] shadow-sm" size={18} />
              </span>
              <div>
                <p className="text-sm font-semibold text-[#6c63f6]">Budget Tracker</p>
                <h1 className="text-2xl font-semibold text-slate-950">Sign in</h1>
              </div>
            </div>
            <form className="mt-6 grid gap-4" onSubmit={signIn}>
              <Field label="Username or admin email">
                <input className={inputClass} name="login" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
              </Field>
              <Field label="Password">
                <input className={inputClass} name="password" type="password" autoComplete="current-password" required />
              </Field>
              {error ? <p className="rounded-lg border border-[#fac1cf] bg-[#fff1f4] px-3 py-2 text-sm font-semibold text-[#c43d5c]">{error}</p> : null}
              <Button type="submit" disabled={submitting} confirm={false} className="w-full">
                {submitting ? "Signing in..." : "Sign in"}
              </Button>
            </form>
            <p className="mt-4 text-sm text-slate-500">Use your username and password. Administrators sign in with their email address.</p>
          </section>
        </main>
      </AuthContext.Provider>
    );
  }

  return <AuthContext.Provider value={value}><AmountPrivacyProvider key={user.id} verifyPassword={verifyPassword}>{children}</AmountPrivacyProvider></AuthContext.Provider>;
}

function AuthShell({ title, message }: { title: string; message: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#ded8ff] p-4 text-slate-900">
      <section className="w-full max-w-md rounded-[2rem] border border-white/80 bg-white/95 p-6 text-center shadow-[0_32px_90px_rgba(103,93,198,0.22)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#6c63f6] text-white">
          <Heart size={24} fill="currentColor" strokeWidth={1.5} />
        </div>
        <h1 className="mt-4 text-2xl font-semibold text-slate-950">{title}</h1>
        <p className={cn("mt-2 text-sm leading-6 text-slate-600")}>{message}</p>
      </section>
    </main>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
