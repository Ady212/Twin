"use client";

import Link from "next/link";
import { useState } from "react";
import { Buddy } from "@/components/Buddy";
import { useClient } from "@/components/useClient";
import { FREE_SESSIONS_PER_WEEK, getProfile, isUnlimited, redeemPass } from "@/lib/store";

export default function Unlimited() {
  const data = useClient(() => ({ profile: getProfile(), unlimited: isUnlimited() }));
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!data) return <main className="page" />;
  const unlocked = done || data.unlimited;

  return (
    <main className="page">
      <div className="topbar">
        <Link href="/" className="logo">
          twin
        </Link>
      </div>
      <h1>twin unlimited</h1>
      <div className="row" style={{ justifyContent: "center" }}>
        <Buddy gender={data.profile?.gender ?? "girl"} mood={unlocked ? "hyped" : "proud"} size={200} />
      </div>

      <div className="card col">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <strong>Free</strong>
          <span>{FREE_SESSIONS_PER_WEEK} cleans a week</span>
        </div>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <strong>Unlimited</strong>
          <span>clean as much as you want</span>
        </div>
        <span className="sticker pink" style={{ alignSelf: "flex-start" }}>
          paying coming soon
        </span>
      </div>

      {unlocked ? (
        <>
          <div className="bubble">You&apos;re unlimited now. No excuses left fr 😤</div>
          <Link href="/" className="btn big">
            back home
          </Link>
        </>
      ) : (
        <div className="col">
          <h3>got a tester pass?</h3>
          <input type="text" placeholder="pass code" value={code} onChange={(e) => setCode(e.target.value)} />
          <button
            className="btn big yellow"
            onClick={() => {
              if (redeemPass(code)) {
                setDone(true);
                setMsg(null);
              } else setMsg("Nah that code's not it. Ask whoever sent you Twin.");
            }}
          >
            unlock
          </button>
          {msg && <p className="small">{msg}</p>}
        </div>
      )}
    </main>
  );
}
