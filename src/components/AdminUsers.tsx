"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/src/context/AuthContext";
import { supabase } from "@/src/lib/supabase";
import { Button, Field, PageHeader, Panel, inputClass } from "./ui";

interface Account { id: string; email: string; username: string; name: string; role: string; createdAt: string }
interface AdminResult { users?: Account[]; user?: Account; hasMore?: boolean; error?: string }

async function adminRequest(input: Record<string, unknown>): Promise<AdminResult> {
  if (!supabase) throw new Error("Sign in again to continue.");
  const { data, error } = await supabase.functions.invoke<AdminResult>("admin-users", { body: input });
  if (error) {
    let message = "Unable to reach account management. Please retry or contact your administrator.";
    if (error.context instanceof Response) {
      const body = await error.context.json().catch(() => null);
      if (typeof body?.error === "string") message = body.error;
    }
    throw new Error(message);
  }
  if (!data || data.error) throw new Error(data?.error || "Unable to complete the request.");
  return data;
}

export default function AdminUsers() {
  const { isAdmin } = useAuth();
  const [users, setUsers] = useState<Account[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(isAdmin);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const locked = useRef(false);
  const load = useCallback(async (requestedPage: number) => {
    try {
      const result = await adminRequest({ action: "list", page: requestedPage });
      setUsers(result.users || []);
      setHasMore(Boolean(result.hasMore));
      setPage(requestedPage);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load users."); }
    finally { setLoading(false); }
  }, []);
  const refresh = (requestedPage: number) => {
    setLoading(true);
    setError("");
    return load(requestedPage);
  };

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    adminRequest({ action: "list", page: 1 }).then((result) => {
      if (!active) return;
      setUsers(result.users || []);
      setHasMore(Boolean(result.hasMore));
      setPage(1);
    }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : "Unable to load users.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isAdmin]);
  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    locked.current = true;
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const result = await adminRequest({ action: "create", name: fields.get("name"), username: fields.get("username"), password: fields.get("password") });
      form.reset();
      setNotice(`Account created for ${result.user?.username}. They can sign in with their username and password.`);
      await refresh(1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create user."); }
    finally { locked.current = false; setSubmitting(false); }
  }

  return <div className="grid gap-5">
    <PageHeader title="Manage users" description="Create accounts with their own private budget workspace." />
    <Panel>
      <h2 className="text-lg font-semibold">Create user</h2>
      <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={createUser}>
        <Field label="Name"><input className={inputClass} name="name" maxLength={80} autoComplete="off" required /></Field>
        <Field label="Username"><input className={inputClass} name="username" minLength={3} maxLength={32} pattern="[a-zA-Z][a-zA-Z0-9_]{2,31}" autoCapitalize="none" spellCheck={false} autoComplete="off" required /><span className="text-xs text-slate-500">3-32 letters, numbers or underscores. Start with a letter.</span></Field>
        <Field label="Password"><input className={inputClass} name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /><span className="text-xs text-slate-500">At least 12 characters. Share it privately with the user.</span></Field>
        <div className="flex items-end"><Button type="submit" disabled={submitting} confirm={false}>{submitting ? "Creating account…" : "Create user"}</Button></div>
      </form>
      {error ? <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
      {notice ? <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}
    </Panel>
    <Panel>
      <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">Accounts</h2><Button variant="secondary" disabled={loading} onClick={() => refresh(page)}>Refresh</Button></div>
      <p className="mt-2 text-sm text-slate-500">This list shows account details. Financial records stay private to each account.</p>
      <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr className="border-b text-slate-500"><th className="p-3">Name</th><th className="p-3">Login</th><th className="p-3">Role</th></tr></thead>
        <tbody>{users.map((account) => <tr key={account.id} className="border-b border-slate-100"><td className="p-3">{account.name || "—"}</td><td className="p-3">{account.role === "admin" ? account.email : account.username}</td><td className="p-3 capitalize">{account.role}</td></tr>)}</tbody>
      </table></div>
      {loading ? <p role="status" className="mt-3 text-sm">Loading accounts…</p> : !users.length ? <p className="mt-3 text-sm text-slate-500">No accounts to display.</p> : null}
      <div className="mt-4 flex items-center gap-3"><Button variant="secondary" disabled={loading || page === 1} onClick={() => refresh(page - 1)}>Previous</Button><span className="text-sm">Page {page}</span><Button variant="secondary" disabled={loading || !hasMore} onClick={() => refresh(page + 1)}>Next</Button></div>
    </Panel>
  </div>;
}
