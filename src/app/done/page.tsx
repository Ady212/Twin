"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Buddy } from "@/components/Buddy";
import { makeShareImage } from "@/lib/shareImage";
import { getProfile, getSessions, sessionsLeft, streak, today, type Profile } from "@/lib/store";
import type { LastSession } from "@/lib/types";

export default function Done() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [last, setLast] = useState<LastSession | null>(null);
  const [days, setDays] = useState(0);
  const [left, setLeft] = useState(0);
  const [img, setImg] = useState<{ url: string; blob: Blob } | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    const p = getProfile();
    const raw = sessionStorage.getItem("twin.last");
    const l = raw ? (JSON.parse(raw) as LastSession) : null;
    const d = streak(getSessions(), today());
    /* eslint-disable react-hooks/set-state-in-effect */
    setProfile(p);
    setLast(l);
    setDays(d);
    setLeft(sessionsLeft());
    /* eslint-enable react-hooks/set-state-in-effect */
    if (p && l) {
      makeShareImage(l, p.gender, d)
        .then((blob) => setImg({ blob, url: URL.createObjectURL(blob) }))
        .catch((e) => {
          console.error(e);
          setNote("Couldn't make the before and after picture on this browser.");
        });
    }
  }, []);

  if (!profile || !last) {
    return (
      <main className="page center col" style={{ justifyContent: "center" }}>
        <p>No clean to show yet.</p>
        <Link href="/" className="btn">
          home
        </Link>
      </main>
    );
  }

  const done = last.zones.filter((z) => z.done).length;

  async function share() {
    if (!img) return;
    const file = new File([img.blob], "twin-room-reset.png", { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: "Room reset with my twin 🧹✨" });
        return;
      } catch (e) {
        // Closing the share sheet is fine; any other failure falls through to a download.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    const a = document.createElement("a");
    a.href = img.url;
    a.download = "twin-room-reset.png";
    a.click();
    setNote("Saved the picture to your downloads.");
  }

  return (
    <main className="page">
      <div className="topbar">
        <Link href="/" className="logo">
          twin
        </Link>
        <span className="sticker orange">{days} day streak 🔥</span>
      </div>

      <h1>{last.allDone ? "we ate." : "nice work."}</h1>

      <div className="row" style={{ alignItems: "flex-end", gap: 8 }}>
        <Buddy gender={profile.gender} mood={last.allDone ? "tada" : "proud"} size={150} />
        <div className="bubble" style={{ flex: 1, marginBottom: 24 }}>
          {last.line}
        </div>
      </div>

      <div className="row">
        <div className="card stat">
          <div className="num">
            {done}/{last.zones.length}
          </div>
          <div className="small">zones done</div>
        </div>
        <div className="card stat">
          <div className="num">{Math.max(1, Math.round(last.seconds / 60))}</div>
          <div className="small">minutes</div>
        </div>
      </div>

      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img.url} alt="Before and after" className="share-img" />
      ) : note ? null : (
        <div className="card center">making your before and after...</div>
      )}

      <button className="btn big pink" onClick={share} disabled={!img}>
        share before & after
      </button>
      {note && <p className="small center">{note}</p>}

      <Link href={left > 0 ? "/session" : "/unlimited"} className="btn white">
        {left > 0 ? "go again" : "go unlimited"}
      </Link>
      <Link href="/" className="center small">
        home
      </Link>
      <p className="fine center">Before and after pictures stay on your phone unless you share them.</p>
    </main>
  );
}
