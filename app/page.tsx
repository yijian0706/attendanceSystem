"use client";

import { useCallback, useEffect, useState } from "react";
import { getDistance } from "geolib";
import { DayBar, OFFICE, Shell, Site, useNow } from "./lib/parts";
import { api } from "./lib/session";
import { clock, duration, metres, shifts, ymd, type Punch } from "./lib/time";

type Here = { lat: number; lng: number };

function Slide({ label, busy, disabled, onDone }: { label: string; busy: boolean; disabled: boolean; onDone: () => void }) {
  const [v, set] = useState(0);
  const finish = () => { if (v >= 90) onDone(); set(0); };
  return (
    <div className="slide" style={{ "--v": v } as React.CSSProperties} data-off={disabled || undefined}>
      <span aria-hidden="true">{busy ? "Saving" : label}</span>
      <input
        type="range" min={0} max={100} value={v} disabled={disabled || busy} aria-label={`${label}. Press Enter to confirm.`}
        onChange={(e) => set(+e.target.value)}
        onPointerDown={(e) => {
          // Only the handle starts a slide, so a stray tap on the track cannot clock anyone in.
          if (e.clientX - e.currentTarget.getBoundingClientRect().left > e.currentTarget.clientHeight * 1.25) e.preventDefault();
        }}
        onPointerUp={finish} onPointerCancel={() => set(0)}
        onKeyDown={(e) => { if (e.key === "Enter") { onDone(); set(0); } }}
      />
    </div>
  );
}

function Today() {
  const now = useNow();
  const [logs, setLogs] = useState<Punch[] | null>(null);
  const [stats, setStats] = useState({ total_days: 0, onsite_count: 0 });
  const [here, setHere] = useState<Here | null>(null);
  const [noGps, setNoGps] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pulse, setPulse] = useState(0);

  const load = useCallback(() => Promise.all([
    api<{ logs: Punch[] }>("/history").then((d) => setLogs(d.logs)),
    api<{ stats: typeof stats }>("/stats").then((d) => setStats(d.stats)),
  ]).catch((e) => setError(e.message)), []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const id = navigator.geolocation.watchPosition(
      (p) => { setHere({ lat: p.coords.latitude, lng: p.coords.longitude }); setNoGps(false); },
      () => setNoGps(true), { enableHighAccuracy: true });
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  const today = (logs || []).filter((l) => ymd(new Date(l.punch_time)) === ymd(now));
  const working = today[0]?.type === "IN";
  const { total } = shifts(today, now);
  const away = here && getDistance({ latitude: here.lat, longitude: here.lng }, OFFICE);

  async function punch() {
    if (!here || busy) return;
    setBusy(true); setError("");
    try {
      await api("/punch-in", { ...here, remark: note });
      setNote(""); setPulse((n) => n + 1);
      await load();
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(now); d.setDate(d.getDate() - i); return d; })
    .map((d) => ({ d, punches: (logs || []).filter((l) => ymd(new Date(l.punch_time)) === ymd(d)) }))
    .filter(({ d, punches }) => punches.length || ![0, 6].includes(d.getDay()));

  const place = noGps ? "Location is off. Allow it in your browser to clock in."
    : away === null ? "Finding where you are."
    : away <= 200 ? `You are ${metres(away)} from the office, so this counts as on-site.`
    : `You are ${metres(away)} from the office, so this counts as remote.`;

  return (
    <main className="split">
      <Site pulse={pulse} pins={here ? [{ id: "you", ...here, label: "You are here", tone: "you" }] : []} />
      <div className="panel">
        <section aria-live="polite">
          <h1>{!logs ? "Today" : working ? duration(total) : today.length ? "Done for now" : "Not clocked in"}</h1>
          <p>{working ? `Working since ${clock(today[0].punch_time)}${today[0].is_late ? ", marked late" : ""}.` : today.length ? `${duration(total)} today.` : "Late after 09:15."} {place}</p>
        </section>
        <div className="act">
          <input className="field" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Add a note, for example client visit" aria-label="Note" />
          <Slide label={working ? "Slide to clock out" : "Slide to clock in"} busy={busy} disabled={!here || !logs} onDone={punch} />
          {error && <p className="error" role="alert">{error}</p>}
        </div>
        <section>
          <h2>Last seven days</h2>
          <ul className="week">
            {week.map(({ d, punches }) => {
              const s = shifts(punches, now);
              return (
                <li key={ymd(d)}>
                  <span>{ymd(d) === ymd(now) ? "Today" : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric" })}</span>
                  <DayBar punches={punches} now={now} />
                  <span className="end">{punches.length ? (s.total ? duration(s.total) : "Just now") : "No record"}</span>
                  {punches.length > 0 && <span className="sr">{s.list.map((x) => `${clock(x.from)} to ${x.to ? clock(x.to) : "unknown"}${x.late ? ", late" : ""}`).join("; ")}</span>}
                </li>
              );
            })}
          </ul>
          <p className="small">{stats.total_days} days recorded, {stats.onsite_count} of them on-site. Orange means a late start.</p>
        </section>
      </div>
    </main>
  );
}

export default function Page() { return <Shell><Today /></Shell>; }
