"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Buddy } from "@/components/Buddy";
import { getProfile, saveProfile } from "@/lib/store";
import type { Gender } from "@/lib/types";

export default function Setup() {
  const router = useRouter();
  const [gender, setGender] = useState<Gender>("girl");
  const [buddyName, setBuddyName] = useState("");
  const [userName, setUserName] = useState("");

  useEffect(() => {
    const p = getProfile();
    if (p) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setGender(p.gender);
      setBuddyName(p.buddyName);
      setUserName(p.userName);
    }
  }, []);

  const ok = buddyName.trim().length > 0;

  return (
    <main className="page">
      <span className="logo">twin</span>
      <h1>make your twin</h1>

      <div className="col">
        <h3>pick your twin</h3>
        <div className="row">
          {(["girl", "boy"] as Gender[]).map((g) => (
            <button key={g} className={`pick ${gender === g ? "on" : ""}`} onClick={() => setGender(g)}>
              <Buddy gender={g} mood={gender === g ? "hyped" : "idle"} size={170} />
              <span className="head" style={{ fontSize: 20 }}>
                {g}
              </span>
            </button>
          ))}
        </div>
      </div>

      <label className="col">
        <h3>name them</h3>
        <input
          type="text"
          placeholder={gender === "girl" ? "e.g. Zee" : "e.g. Kay"}
          value={buddyName}
          maxLength={20}
          onChange={(e) => setBuddyName(e.target.value)}
        />
      </label>

      <label className="col">
        <h3>what do they call you?</h3>
        <input
          type="text"
          placeholder="your name"
          value={userName}
          maxLength={20}
          onChange={(e) => setUserName(e.target.value)}
        />
      </label>

      <button
        className="btn big"
        disabled={!ok}
        onClick={() => {
          saveProfile({
            gender,
            buddyName: buddyName.trim(),
            userName: userName.trim(),
            createdAt: getProfile()?.createdAt ?? new Date().toISOString(),
          });
          router.push("/");
        }}
      >
        let&apos;s go
      </button>
    </main>
  );
}
