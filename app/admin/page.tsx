"use client";

import { useCallback, useEffect, useState } from "react";
import { DayBar, Shell, Site, useNow } from "../lib/parts";
import { api } from "../lib/session";
import { clock, metres, range, type Punch } from "../lib/time";

type Person = { id: number; username: string; staff_id: string; punches: (Punch & { latitude: number; longitude: number })[] };
type Leave = { id: number; username: string; type: string; reason: string; start_date: string; end_date: string };
const NAMES: Record<string, string> = { MC: "Medical leave", AL: "Annual leave" };

function Request({ r, done }: { r: Leave; done: () => void }) {
  const [reply, setReply] = useState("");
  const [state, setState] = useState("");
  const answer = async (status: string) => {
    setState("busy");
    try { await api("/leave/approve", { request_id: r.id, status, admin_remark: reply }); done(); }
    catch (e) { setState((e as Error).message); }
  };
  return (
    <li>
      <p><b>{r.username}</b> {NAMES[r.type] || r.type}, {range(r.start_date, r.end_date)}</p>
      <p className="small">{r.reason}</p>
      <div className="answer">
        <input className="field" value={reply} maxLength={500} onChange={(e) => setReply(e.target.value)} placeholder="Reply" aria-label={`Reply to ${r.username}`} />
        <button className="button plain" disabled={state === "busy"} onClick={() => answer("Rejected")}>Decline</button>
        <button className="button" disabled={state === "busy"} onClick={() => answer("Approved")}>Approve</button>
      </div>
      {state && state !== "busy" && <p className="error" role="alert">{state}</p>}
    </li>
  );
}

function Team() {
  const now = useNow();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [leaves, setLeaves] = useState<Leave[]>([]);
  const [error, setError] = useState("");
  const [over, setOver] = useState<number | null>(null);

  const load = useCallback(() => Promise.all([
    api<{ summary: Person[] }>("/admin/attendance-summary").then((d) => setPeople(d.summary)),
    api<{ requests: Leave[] }>("/admin/pending-leaves").then((d) => setLeaves(d.requests)),
  ]).then(() => setError(""), (e) => setError(e.message)), []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);

  const rows = (people || []).map((p) => { const last = p.punches.at(-1); return { ...p, last, late: p.punches.some((x) => x.is_late), working: last?.type === "IN" }; })
    .sort((a, b) => +b.working - +a.working || +!!b.last - +!!a.last);
  const working = rows.filter((r) => r.working);

  return (
    <main className="split team">
      <Site pins={working.map((r) => ({ id: r.id, lat: r.last!.latitude, lng: r.last!.longitude, label: r.username.split(" ").slice(0, 2).map((w) => w[0]).join(""), tone: r.late ? "late" : undefined, on: over === r.id }))} />
      <div className="panel">
        <section>
          <h1>{people ? `${working.length} of ${rows.length} are in` : "Team"}</h1>
          <p>{people && `${working.filter((r) => r.last!.status === "Remote").length} remote, ${rows.filter((r) => r.late).length} late today.`}</p>
          {error && <p className="error" role="alert">{error}</p>}
        </section>
        <ul className="people">
          {rows.map((r) => (
            <li key={r.id} onMouseEnter={() => setOver(r.id)} onMouseLeave={() => setOver(null)}>
              <b>{r.username}</b>
              <span className="end">{r.working ? (r.last!.status === "On-site" ? "On-site" : `${metres(r.last!.distance)} away`) : ""}</span>
              <span className={`small ${r.late ? "late" : ""}`}>{!r.last ? "Not in yet" : r.working ? `${r.late ? "Late, in" : "In"} since ${clock(r.last.punch_time)}` : `Left at ${clock(r.last.punch_time)}`}</span>
              <DayBar punches={r.punches} now={now} />
            </li>
          ))}
        </ul>
        <section>
          <h2>Time off requests</h2>
          {leaves.length ? <ul className="requests">{leaves.map((r) => <Request key={r.id} r={r} done={load} />)}</ul> : <p>Nothing is waiting for you.</p>}
        </section>
      </div>
    </main>
  );
}

export default function Page() { return <Shell admin><Team /></Shell>; }
