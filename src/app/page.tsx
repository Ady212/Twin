"use client";

import Link from "next/link";
import { Buddy } from "@/components/Buddy";
import { useClient } from "@/components/useClient";
import { getProfile, getSessions, isUnlimited, sessionsLeft, streak, today } from "@/lib/store";

export default function Home() {
  const data = useClient(() => {
    const sessions = getSessions();
    return {
      profile: getProfile(),
      streak: streak(sessions, today()),
      total: sessions.filter((s) => s.finished).length,
      left: sessionsLeft(),
      unlimited: isUnlimited(),
    };
  });

  if (!data) return <main className="page" />;

  if (!data.profile) {
    return (
      <main className="page center col" style={{ justifyContent: "center" }}>
        <span className="logo" style={{ fontSize: 64 }}>
          twin
        </span>
        <div className="row" style={{ justifyContent: "center", gap: 0 }}>
          <Buddy gender="girl" mood="wave" size={200} />
          <Buddy gender="boy" mood="hyped" size={200} />
        </div>
        <h1>your best mate for getting stuff done</h1>
        <p style={{ margin: 0 }}>
          Prop your phone up, start cleaning, and your twin watches, ticks off each part of your room, and hypes you up
          (or calls you out).
        </p>
        <Link href="/setup" className="btn big">
          make my twin
        </Link>
        <p className="fine">Everything runs on your phone. Camera pictures never get uploaded anywhere.</p>
      </main>
    );
  }

  const p = data.profile;
  return (
    <main className="page">
      <div className="topbar">
        <span className="logo">twin</span>
        <Link href="/setup" className="btn small white">
          edit twin
        </Link>
      </div>

      <div className="bubble">
        Yo {p.userName || "bestie"}, it&apos;s {p.buddyName}. Room looking a bit crazy? Let&apos;s lock in.
      </div>
      <div className="row" style={{ justifyContent: "center" }}>
        <Buddy gender={p.gender} mood="wave" size={240} />
      </div>

      <div className="row">
        <div className="card stat">
          <div className="num">{data.streak}🔥</div>
          <div className="small">day streak</div>
        </div>
        <div className="card stat">
          <div className="num">{data.total}</div>
          <div className="small">rooms reset</div>
        </div>
      </div>

      {data.left > 0 ? (
        <Link href="/session" className="btn big">
          clean my room
        </Link>
      ) : (
        <Link href="/unlimited" className="btn big pink">
          out of free cleans: go unlimited
        </Link>
      )}
      <p className="center small muted" style={{ margin: 0 }}>
        {data.unlimited ? (
          <>Unlimited cleans unlocked ✨</>
        ) : (
          <>
            {data.left} free clean{data.left === 1 ? "" : "s"} left this week ·{" "}
            <Link href="/unlimited">go unlimited</Link>
          </>
        )}
      </p>
    </main>
  );
}
