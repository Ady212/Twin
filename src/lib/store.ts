"use client";

import type { Gender } from "./types";

export type Profile = {
  userName: string;
  buddyName: string;
  gender: Gender;
  createdAt: string;
};

export type SessionRecord = {
  day: string; // YYYY-MM-DD, local
  zones: number;
  zonesDone: number;
  seconds: number;
  finished: boolean;
};

const K = {
  profile: "twin.profile",
  sessions: "twin.sessions",
  unlimited: "twin.unlimited",
  today: "twin.today", // testers: fake "today" for streak tests
};

export const FREE_SESSIONS_PER_WEEK = 3;

// Tester passes that unlock unlimited sessions. Payments come later; for the
// friends test Ady hands these out. (Visible in the site code, which is fine for a test.)
const PASSES = ["TWINFAM", "WEATE"];

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

export const getProfile = () => read<Profile | null>(K.profile, null);
export const saveProfile = (p: Profile) => write(K.profile, p);
export const getSessions = () => read<SessionRecord[]>(K.sessions, []);

/** Record a session; returns its index so it can be updated when it ends. */
export function addSession(s: SessionRecord): number {
  const all = getSessions();
  write(K.sessions, [...all, s]);
  return all.length;
}

/** Fill in a session recorded at lock in (falls back to adding it if it's gone). */
export function updateSession(index: number, s: SessionRecord) {
  const all = getSessions();
  if (index >= 0 && index < all.length) {
    all[index] = s;
    write(K.sessions, all);
  } else addSession(s);
}

export const isUnlimited = () => read<boolean>(K.unlimited, false);

export function redeemPass(code: string): boolean {
  const ok = PASSES.includes(code.trim().toUpperCase());
  if (ok) write(K.unlimited, true);
  return ok;
}

export function resetAll() {
  Object.values(K).forEach((k) => localStorage.removeItem(k));
}

/** Today's date as YYYY-MM-DD. Testers can fake it with ?today=2026-12-24 (remembered) or ?today=off. */
export function today(): string {
  if (typeof window !== "undefined") {
    const q = new URLSearchParams(location.search).get("today");
    if (q === "off") localStorage.removeItem(K.today);
    else if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) localStorage.setItem(K.today, q);
    const fake = localStorage.getItem(K.today);
    if (fake) return fake;
  }
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const pad = (n: number) => String(n).padStart(2, "0");

function dayNum(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Days in a row (ending today, or yesterday if today isn't done yet) with a finished clean. */
export function streak(sessions: SessionRecord[], todayStr: string): number {
  const days = new Set(sessions.filter((s) => s.finished).map((s) => dayNum(s.day)));
  let d = dayNum(todayStr);
  if (!days.has(d)) d -= 1;
  let n = 0;
  while (days.has(d)) {
    n++;
    d--;
  }
  return n;
}

/** Sessions started in the last 7 days (today included). */
export function sessionsThisWeek(sessions: SessionRecord[], todayStr: string): number {
  const t = dayNum(todayStr);
  return sessions.filter((s) => t - dayNum(s.day) < 7 && t - dayNum(s.day) >= 0).length;
}

export function sessionsLeft(): number {
  if (isUnlimited()) return Infinity;
  return Math.max(0, FREE_SESSIONS_PER_WEEK - sessionsThisWeek(getSessions(), today()));
}
