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

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true); setError("");
    try {
      if (join) await api("/register", form);
      const { token, user } = await api<{ token: string; user: { username: string; role: string } }>("/login", form);
      signIn({ token, ...user });
      router.push("/");
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return (
    <main className="split door">
      <Site />
      <form className="panel" onSubmit={submit}>
        <h1>{join ? "Create your account" : "WorkTrack"}</h1>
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
