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
  const res = await fetch(`/api${path}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: body && JSON.stringify(body),
  }).catch(() => null);
  if (res?.status === 401 && path !== "/login") signOut();
  const data = await res?.json().catch(() => null);
  if (!data) throw new Error("No connection to the server. Check your internet and try again.");
  if (!data.success) throw new Error(data.message);
  return data;
}
