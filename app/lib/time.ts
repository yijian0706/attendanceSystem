export type Punch = { type: "IN" | "OUT"; status: string; distance: number; punch_time: string; is_late: number };

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const clock = (t: string | Date) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const metres = (m: number) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);
export const duration = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${pad(m % 60)} min`; };
export const range = (a: string, b: string) => {
  const f = (s: string) => new Date(`${s.slice(0, 10)}T00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" }).replace(" ", "\u00a0");
  return a.slice(0, 10) === b.slice(0, 10) ? f(a) : `${f(a)} to ${f(b)}`;
};

// Pairs each IN with the next OUT. An IN with no OUT is still running today, and unknown on earlier days.
export function shifts(punches: Punch[], now: Date) {
  const out: { from: Date; to: Date | null; late: boolean }[] = [];
  for (const p of [...punches].sort((a, b) => +new Date(a.punch_time) - +new Date(b.punch_time))) {
    const t = new Date(p.punch_time), last = out.at(-1);
    if (p.type === "IN") out.push({ from: t, to: ymd(t) === ymd(now) ? now : null, late: !!p.is_late });
    else if (last) last.to = t;
  }
  return { list: out, total: out.reduce((s, x) => s + (x.to ? +x.to - +x.from : 0), 0) };
}
