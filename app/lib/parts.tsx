"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut, useSession } from "./session";
import { shifts, type Punch } from "./time";

export const OFFICE = { latitude: 1.4854, longitude: 103.7618 };
export type Pin = { id: string | number; lat: number; lng: number; label: string; tone?: "you" | "late" | "out"; on?: boolean };

// site.webp is a render of the streets around the office, 1200 m wide. If the office moves, it has to be rendered again.
const AZ = (-24 * Math.PI) / 180, TILT = Math.sin((48 * Math.PI) / 180);
function place(lat: number, lng: number) {
  const x = (lng - OFFICE.longitude) * 111320 * Math.cos((OFFICE.latitude * Math.PI) / 180), y = (lat - OFFICE.latitude) * 110574;
  return { x: x * Math.cos(AZ) - y * Math.sin(AZ), y: -(x * Math.sin(AZ) + y * Math.cos(AZ)) * TILT, far: Math.hypot(x, y) };
}

export function Site({ pins = [], pulse = 0 }: { pins?: Pin[]; pulse?: number }) {
  return (
    <div className="site">
      <div className="ground">
        {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed */}
        <img src="/site.webp" srcSet="/site-small.webp 1400w, /site.webp 2640w" sizes="(max-width: 760px) 700px, 1500px" alt="Model of the streets around the office. The lit circle is the 200 metre zone." />
        <svg viewBox="-600 -454.5 1200 909" aria-hidden="true">
          <ellipse rx="200" ry={200 * TILT} />
          {pulse > 0 && <ellipse key={pulse} className="pulse" rx="200" ry={200 * TILT} />}
        </svg>
        {pins.map((p) => {
          const { x, y, far } = place(p.lat, p.lng);
          return far < 420 && (
            <span key={p.id} className={`pin ${p.tone || ""} ${p.on ? "on" : ""}`} style={{ "--x": x, "--y": y } as React.CSSProperties}>
              {p.tone === "you" ? <span className="sr">{p.label}</span> : p.label}
            </span>
          );
        })}
      </div>
      <a className="credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="nofollow noopener noreferrer">© OpenStreetMap</a>
    </div>
  );
}

export function Shell({ children, admin }: { children: React.ReactNode; admin?: boolean }) {
  const session = useSession(), path = usePathname(), router = useRouter();
  useEffect(() => {
    // The first client render has no session yet, so ask storage directly.
    const s = JSON.parse(localStorage.getItem("worktrack") || "null");
    if (!s) router.replace("/login");
    else if (admin && s.role !== "admin") router.replace("/");
  }, [router, admin]);
  if (!session || (admin && session.role !== "admin")) return null;
  const links = [["/", "Today"], ["/leave", "Time off"], ...(session.role === "admin" ? [["/admin", "Team"]] : [])];
  return (
    <>
      <header className="bar">
        <Link href="/" className="brand">WorkTrack</Link>
        <nav aria-label="Main">{links.map(([href, name]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{name}</Link>)}</nav>
        <button className="quiet" onClick={signOut}>Sign out</button>
      </header>
      {children}
    </>
  );
}

const FROM = 7, SPAN = 13;
const at = (d: Date) => Math.min(100, Math.max(0, ((d.getHours() + d.getMinutes() / 60 - FROM) / SPAN) * 100));

export function DayBar({ punches, now }: { punches: Punch[]; now: Date }) {
  return (
    <span className="daybar" aria-hidden="true">
      {shifts(punches, now).list.map((s, i) => <i key={i} className={s.late ? "late" : ""} style={{ left: `${at(s.from)}%`, width: `${s.to ? Math.max(1.5, at(s.to) - at(s.from)) : 1.5}%` }} />)}
    </span>
  );
}

export function useNow() {
  const [now, set] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => set(new Date()), 15000); return () => clearInterval(t); }, []);
  return now;
}
