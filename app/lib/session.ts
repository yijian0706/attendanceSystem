import { useSyncExternalStore } from "react";

export type Session = { token: string; username: string; role: string };
const KEY = "worktrack";
const subscribe = (cb: () => void) => { addEventListener("storage", cb); return () => removeEventListener("storage", cb); };

export const signIn = (s: Session) => localStorage.setItem(KEY, JSON.stringify(s));
export const signOut = () => { localStorage.removeItem(KEY); location.assign("/login"); };

export function useSession(): Session | null {
  const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(KEY), () => null);
  return raw ? JSON.parse(raw) : null;
}

// Resolves to the body, or throws an Error whose message can be shown as it is.
export async function api<T = unknown>(path: string, body?: object): Promise<T> {
  const token = JSON.parse(localStorage.getItem(KEY) || "{}").token;
  const demo = process.env.NEXT_PUBLIC_DEMO; // online demo: this browser keeps the whole office, see visit() in demo.js
  const method = body ? "POST" : "GET";
  const send = demo ? { path, method, body, saved: JSON.parse(localStorage.getItem("worktrack-demo") || "null") } : body;
  const res = await fetch(demo ? "/api/demo" : `/api${path}`, {
    method: demo ? "POST" : method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: send && JSON.stringify(send),
  }).catch(() => null);
  if (res?.status === 401 && path !== "/login") signOut();
  let data = await res?.json().catch(() => null);
  if (demo && data) {
    if (data.saved) localStorage.setItem("worktrack-demo", JSON.stringify(data.saved));
    data = data.data;
  }
  if (!data) throw new Error("No connection to the server. Check your internet and try again.");
  if (!data.success) throw new Error(data.message);
  return data;
}
