"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "@/src/context/AuthContext";
import { supabase } from "@/src/lib/supabase";
import { Button, Field, PageHeader, Panel, inputClass } from "./ui";

export default function AccountSecurity() {
  const { user, verifyPassword } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !supabase) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = String(fields.get("password") || "");
    setError("");
    setNotice("");
    if (password !== fields.get("confirmPassword")) { setError("The new passwords do not match."); return; }
    if (password.length < 12 || password.length > 128) { setError("Use a password of 12–128 characters."); return; }
    setBusy(true);
    try {
      await verifyPassword(String(fields.get("currentPassword") || ""));
      const result = await supabase.auth.updateUser({ password });
      if (result.error) throw new Error(result.error.message);
      form.reset();
      setNotice("Your password has been updated.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update your password."); }
    finally { setBusy(false); }
  }
  return <div className="grid gap-5">
    <PageHeader title="Account" description={user?.email} />
    <Panel><h2 className="text-lg font-semibold">Change password</h2>
      <form className="mt-4 grid max-w-lg gap-4" onSubmit={changePassword}>
        <Field label="Current password"><input className={inputClass} name="currentPassword" type="password" autoComplete="current-password" required /></Field>
        <Field label="New password"><input className={inputClass} name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /></Field>
        <Field label="Confirm new password"><input className={inputClass} name="confirmPassword" type="password" minLength={12} maxLength={128} autoComplete="new-password" required /></Field>
        <Button type="submit" disabled={busy} confirm={false}>{busy ? "Updating password…" : "Update password"}</Button>
      </form>
      {error ? <p role="alert" className="mt-4 text-sm text-rose-700">{error}</p> : null}
      {notice ? <p role="status" className="mt-4 text-sm text-emerald-700">{notice}</p> : null}
    </Panel>
  </div>;
}
