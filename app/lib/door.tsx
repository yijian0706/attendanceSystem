"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Site } from "./parts";
import { api, signIn } from "./session";

export function Door({ join }: { join?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function enter(form: Record<string, string>, to = "/") {
    setBusy(true); setError("");
    try {
      if (join && form.username) await api("/register", form);
      const { token, user } = await api<{ token: string; user: { username: string; role: string } }>("/login", form);
      signIn({ token, ...user });
      router.push(to);
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  const submit = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); enter(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>); };

  return (
    <main className="split door">
      <Site />
      <form className="panel" onSubmit={submit}>
        <h1>{join ? "Create your account" : "WorkTrack"}</h1>
        {process.env.NEXT_PUBLIC_DEMO && <div className="demo">
          <p>This is a demo with sample staff. What you do, your location included, is kept only in this browser and starts over each day.</p>
          <button type="button" className="button plain" disabled={busy} onClick={() => enter({ staff_id: "S002", password: "demo-only" })}>Enter as staff</button>
          <button type="button" className="button plain" disabled={busy} onClick={() => enter({ staff_id: "S001", password: "demo-only" }, "/admin")}>Enter as the admin</button>
        </div>}
        {join && <label>Your name<input className="field" name="username" autoComplete="name" required maxLength={80} /></label>}
        <label>Staff ID<input className="field" name="staff_id" autoComplete="username" autoCapitalize="characters" required maxLength={20} /></label>
        <label>Password<input className="field" name="password" type="password" autoComplete={join ? "new-password" : "current-password"} minLength={join ? 8 : undefined} required /></label>
        <button className="button wide" disabled={busy}>{busy ? "One moment" : join ? "Create account" : "Sign in"}</button>
        {error && <p className="error" role="alert">{error}</p>}
        <p>{join ? "Already have one?" : "New here?"} <Link href={join ? "/login" : "/register"}>{join ? "Sign in" : "Create an account"}</Link></p>
      </form>
    </main>
  );
}
