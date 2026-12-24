"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "@/src/context/AuthContext";
import { supabase } from "@/src/lib/supabase";
import { Button, Field, PageHeader, Panel, inputClass } from "./ui";
import { accountName } from "@/src/lib/account";
import { normalizeUsername, validUsername } from "@/supabase/functions/_shared/usernames.mjs";

export default function AccountSecurity() {
  const { user, verifyPassword, isAdmin, accountUsername, refreshAccount } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileNotice, setProfileNotice] = useState("");
  const [usernameBusy, setUsernameBusy] = useState(false);
  const [usernameError, setUsernameError] = useState("");
  const [usernameNotice, setUsernameNotice] = useState("");

  async function changeName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (profileBusy || !supabase) return;
    const name = String(new FormData(event.currentTarget).get("displayName") || "").trim();
    setProfileError("");
    setProfileNotice("");
    if (!name || name.length > 80) { setProfileError("Enter a name of 1-80 characters."); return; }
    setProfileBusy(true);
    try {
      const result = await supabase.auth.updateUser({ data: { display_name: name } });
      if (result.error) throw new Error(result.error.message);
      setProfileNotice("Your name has been updated.");
    } catch (cause) { setProfileError(cause instanceof Error ? cause.message : "Unable to update your name."); }
    finally { setProfileBusy(false); }
  }

  async function changeUsername(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (usernameBusy || !supabase) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const username = normalizeUsername(fields.get("username"));
    setUsernameError("");
    setUsernameNotice("");
    if (!validUsername(username)) { setUsernameError("Use 3-32 letters, numbers or underscores, starting with a letter."); return; }
    if (username === accountUsername) { setUsernameError("Enter a different username."); return; }
    setUsernameBusy(true);
    try {
      const result = await supabase.functions.invoke("account-profile", { body: { username, password: String(fields.get("usernamePassword") || "") } });
      if (result.error) {
        const body = result.error.context instanceof Response ? await result.error.context.json().catch(() => null) : null;
        throw new Error(body?.error || "Unable to change your username. Please retry.");
      }
      try { await refreshAccount(); } catch { setUsernameNotice(`Username changed to ${username}. Reload the page to refresh your account details.`); return; }
      form.reset();
      setUsernameNotice(`Your username is now ${username}. Use it the next time you sign in.`);
    } catch (cause) { setUsernameError(cause instanceof Error ? cause.message : "Unable to change your username."); }
    finally { setUsernameBusy(false); }
  }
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
    <PageHeader title="Account" description={isAdmin ? user?.email : accountUsername} />
    <Panel><h2 className="text-lg font-semibold">Your name</h2>
      <form className="mt-4 grid max-w-lg gap-4" onSubmit={changeName}>
        <Field label="Name"><input key={user?.id} className={inputClass} name="displayName" defaultValue={accountName(user)} maxLength={80} autoComplete="name" required /></Field>
        <Button type="submit" disabled={profileBusy} confirm={false}>{profileBusy ? "Saving name..." : "Save name"}</Button>
      </form>
      {profileError ? <p role="alert" className="mt-4 text-sm text-rose-700">{profileError}</p> : null}
      {profileNotice ? <p role="status" className="mt-4 text-sm text-emerald-700">{profileNotice}</p> : null}
    </Panel>
    {!isAdmin ? <Panel><h2 className="text-lg font-semibold">Change username</h2>
      <p className="mt-2 text-sm text-slate-500">Current username: {accountUsername}. Your budget stays with your account when your username changes.</p>
      <form className="mt-4 grid max-w-lg gap-4" onSubmit={changeUsername}>
        <Field label="New username"><input className={inputClass} name="username" minLength={3} maxLength={32} pattern="[a-zA-Z][a-zA-Z0-9_]{2,31}" autoCapitalize="none" spellCheck={false} autoComplete="username" required /></Field>
        <Field label="Current password"><input className={inputClass} name="usernamePassword" type="password" autoComplete="current-password" required /></Field>
        <Button type="submit" disabled={usernameBusy} confirm={false}>{usernameBusy ? "Updating username..." : "Change username"}</Button>
      </form>
      {usernameError ? <p role="alert" className="mt-4 text-sm text-rose-700">{usernameError}</p> : null}
      {usernameNotice ? <p role="status" className="mt-4 text-sm text-emerald-700">{usernameNotice}</p> : null}
    </Panel> : null}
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
