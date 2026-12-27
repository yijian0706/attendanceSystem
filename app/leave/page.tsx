"use client";

import { useCallback, useEffect, useState } from "react";
import { Shell } from "../lib/parts";
import { api } from "../lib/session";
import { range, ymd } from "../lib/time";

type Mine = { id: number; type: string; reason: string; start_date: string; end_date: string; status: string; admin_remark: string | null };
const TYPES = [["MC", "Medical"], ["AL", "Annual"], ["Unpaid Leave", "Unpaid"], ["Emergency Leave", "Emergency"]];
const STATUS: Record<string, string> = { Pending: "Waiting", Approved: "Approved", Rejected: "Declined" };

function Calendar({ from, to, pick }: { from: string; to: string; pick: (d: string) => void }) {
  const [month, setMonth] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const go = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const lead = (month.getDay() + 6) % 7, days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return (
    <div className="calendar">
      <div className="month">
        <h2 aria-live="polite">{month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</h2>
        <button type="button" onClick={() => go(-1)} aria-label="Previous month"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg></button>
        <button type="button" onClick={() => go(1)} aria-label="Next month"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg></button>
      </div>
      <div className="days">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}
        {Array.from({ length: days }, (_, i) => {
          const date = new Date(month.getFullYear(), month.getMonth(), i + 1), s = ymd(date);
          const cls = [s === from && "first", s === to && "last", s > from && s < to && "mid", s === ymd(new Date()) && "today"].filter(Boolean).join(" ");
          return (
            <button type="button" key={s} className={cls} style={i ? undefined : { gridColumnStart: lead + 1 }} onClick={() => pick(s)}
              aria-pressed={!!from && s >= from && s <= (to || from)} aria-label={date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}>{i + 1}</button>
          );
        })}
      </div>
    </div>
  );
}

function TimeOff() {
  const [mine, setMine] = useState<Mine[] | null>(null);
  const [type, setType] = useState("AL");
  const [[from, to], setDays] = useState(["", ""]);
  const [reason, setReason] = useState("");
  const [state, setState] = useState<"" | "busy" | "sent">("");
  const [error, setError] = useState("");

  const load = useCallback(() => api<{ requests: Mine[] }>("/leave/my-requests").then((d) => setMine(d.requests)).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  // The first tap sets a single day, the second stretches it to a range, the third starts over.
  const pick = (d: string) => { setState(""); setDays(([a, b]) => (a && a === b && d > a ? [a, d] : [d, d])); };
  const count = from ? Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1 : 0;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("busy"); setError("");
    try {
      await api("/leave/apply", { type, start_date: from, end_date: to, reason });
      setDays(["", ""]); setReason(""); setState("sent"); load();
    } catch (err) { setError((err as Error).message); setState(""); }
  }

  return (
    <main className="off">
      <form onSubmit={send}>
        <h1>{count ? `${count} day${count > 1 ? "s" : ""}, ${range(from, to)}` : "Which days?"}</h1>
        <Calendar from={from} to={to} pick={pick} />
        <fieldset className="types">
          <legend className="sr">Type of leave</legend>
          {TYPES.map(([v, name]) => <label key={v}><input type="radio" name="type" checked={type === v} onChange={() => setType(v)} /><span>{name}</span></label>)}
        </fieldset>
        <textarea className="field" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" aria-label="Reason" />
        <button className="button wide" disabled={!count || !reason.trim() || state === "busy"}>{state === "busy" ? "Sending" : "Send request"}</button>
        <p role="status">{state === "sent" && "Sent. Your admin will answer here."}</p>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
      <section>
        <h2>Your requests</h2>
        {mine && !mine.length && <p>Nothing yet. Requests you send show up here with the answer.</p>}
        <ul className="mine">
          {mine?.map((r) => (
            <li key={r.id}>
              <b>{range(r.start_date, r.end_date)}</b><span className={`end ${r.status}`}>{STATUS[r.status]}</span>
              <span className="small">{TYPES.find(([v]) => v === r.type)?.[1] || r.type}. {r.reason}</span>
              {r.admin_remark && <span className="reply">{r.admin_remark}</span>}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

export default function Page() { return <Shell><TimeOff /></Shell>; }
