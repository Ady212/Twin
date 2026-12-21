"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Buddy } from "@/components/Buddy";
import { TwinEngine, type Say } from "@/lib/engine";
import { pickLine, resetLineMemory } from "@/lib/lines";
import { isMuted, setMuted, speak, unlockSpeech } from "@/lib/speech";
import { addSession, getProfile, sessionsLeft, today, updateSession, type Profile } from "@/lib/store";
import type { Detection, LastSession, Mood, Zone } from "@/lib/types";
import { clutterPerZone, detect, FrameDiff, loadDetector, phoneInHand, snapshot } from "@/lib/vision";
import { proposeZones } from "@/lib/zones";

type Phase = "prep" | "loading" | "zoning" | "stepback" | "active" | "ending";

const LOOP_MS = 1500;

export default function Session() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const engineRef = useRef<TwinEngine | null>(null);
  const diffRef = useRef<FrameDiff | null>(null);
  const detsRef = useRef<Detection[]>([]);
  const busyRef = useRef(false);
  const startRef = useRef(0);
  const beforeRef = useRef("");
  const wakeRef = useRef<WakeLockSentinel | null>(null);
  const lastLineRef = useRef("");
  const recordRef = useRef<{ index: number; day: string } | null>(null); // this session's entry in the clean history
  const bumpedRef = useRef<number | null>(null); // steady looks counted since the camera was bumped

  const [profile, setProfile] = useState<Profile | null>(null);
  const [phase, setPhase] = useState<Phase>("prep");
  const [error, setError] = useState<string | null>(null);
  const [zones, setZones] = useState<Zone[]>([]);
  const [status, setStatus] = useState<Record<string, "todo" | "done">>({});
  const [line, setLine] = useState("");
  const [mood, setMood] = useState<Mood>("wave");
  const [elapsed, setElapsed] = useState(0);
  const [muted, setMutedState] = useState(false);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [debug, setDebug] = useState(false);
  const [testVideo, setTestVideo] = useState(false);
  const [debugText, setDebugText] = useState("");
  const [dets, setDets] = useState<Detection[]>([]);

  useEffect(() => {
    const p = getProfile();
    if (!p) {
      router.replace("/setup");
      return;
    }
    if (sessionsLeft() <= 0) {
      router.replace("/unlimited");
      return;
    }
    const q = new URLSearchParams(location.search);
    /* eslint-disable react-hooks/set-state-in-effect */
    setProfile(p);
    setDebug(q.has("debug"));
    setTestVideo(q.has("video"));
    setMutedState(isMuted());
    setLine(`Prop me up so I can see your whole room, then hit start. I'll split it into zones.`);
    /* eslint-enable react-hooks/set-state-in-effect */
    loadDetector().catch(() => {}); // start downloading the detector early
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const show = useCallback((s: Say | { text: string; mood: Mood }) => {
    lastLineRef.current = s.text;
    setLine(s.text);
    setMood(s.mood);
    speak(s.text);
  }, []);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    wakeRef.current?.release().catch(() => {});
    wakeRef.current = null;
  }

  async function startCamera(mode: "environment" | "user") {
    stopCamera();
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    streamRef.current = stream;
    const v = videoRef.current!;
    v.srcObject = stream;
    await v.play();
  }

  async function waitForFrame() {
    const v = videoRef.current!;
    for (let i = 0; i < 50 && (!v.videoWidth || v.readyState < 2); i++) await new Promise((r) => setTimeout(r, 100));
  }

  async function begin(file?: File) {
    if (!profile) return;
    unlockSpeech(profile.gender);
    setError(null);
    setPhase("loading");
    setMood("thinking");
    setLine("Waking up my eyes... one sec");
    try {
      if (file) {
        const v = videoRef.current!;
        v.srcObject = null;
        v.src = URL.createObjectURL(file);
        v.loop = true;
        v.muted = true;
        await v.play();
      } else {
        await startCamera(facing);
      }
      try {
        wakeRef.current = await navigator.wakeLock?.request("screen");
      } catch {
        /* not supported; fine */
      }
      await loadDetector();
      await waitForFrame();
      await scan();
    } catch (e) {
      console.error(e);
      stopCamera();
      setPhase("prep");
      setMood("unimpressed");
      const denied = e instanceof DOMException && e.name === "NotAllowedError";
      setLine(denied ? "I can't see a thing rn 👀 I need your camera for this one." : "Hmm, my eyes aren't working rn.");
      setError(
        denied
          ? "Allow camera access in your browser settings and try again."
          : "Couldn't start the camera. Try again, or try another browser (Safari on iPhone, Chrome on Android).",
      );
    }
  }

  async function scan() {
    const v = videoRef.current!;
    setMood("thinking");
    setLine("Scanning your room...");
    const found = await detect(v);
    detsRef.current = found;
    setDets(found);
    const zs = proposeZones(found);
    setZones(zs);
    setStatus(Object.fromEntries(zs.map((z) => [z.id, "todo"])));
    setPhase("zoning");
    setMood("pointing");
    setLine(
      `I see ${zs.length} zones: ${zs.map((z) => z.name).join(", ")}. If I can see the whole room, hit "lock in". If not, move me and rescan.`,
    );
  }

  async function lockIn() {
    if (!profile) return;
    const v = videoRef.current!;
    resetLineMemory();
    // Get the person out of the before picture, so where they stood doesn't look "cleaned" later.
    setPhase("stepback");
    show({ text: "Step out of the shot for a sec so I can snap the before pic", mood: "pointing" });
    const until = performance.now() + 8000;
    let found = detsRef.current;
    while (performance.now() < until) {
      await new Promise((r) => setTimeout(r, 700));
      found = await detect(v).catch(() => found);
      if (!found.some((d) => d.cls === "person" && d.score > 0.4)) break;
    }
    detsRef.current = found;
    beforeRef.current = snapshot(v);
    const diff = new FrameDiff();
    // Anyone still in shot is masked out and filled in once they move.
    const people = found.filter((d) => d.cls === "person" && d.score > 0.4).map((d) => d.box);
    diff.setBaseline(v, people);
    diffRef.current = diff;
    const engine = new TwinEngine(zones, clutterPerZone(found, zones), profile.buddyName);
    engineRef.current = engine;
    startRef.current = performance.now();
    // A free clean is used up once you lock in, even if you leave without tapping "done".
    const day = today();
    const index = addSession({ day, zones: zones.length, zonesDone: 0, seconds: 0, finished: false });
    recordRef.current = { index, day };
    setPhase("active");
    show(engine.start());
  }

  // Coming back after switching apps or locking the phone: the browser drops the screen
  // wake lock, iPhones pause the video, and the camera can be shut off. Get it all back.
  useEffect(() => {
    if (phase !== "zoning" && phase !== "active") return;
    const onVisible = async () => {
      if (document.visibilityState !== "visible") return;
      const v = videoRef.current;
      const track = streamRef.current?.getVideoTracks()[0];
      try {
        if (track && track.readyState === "ended") await startCamera(facing);
        else if (v?.paused) await v.play();
      } catch (e) {
        console.error(e);
      }
      if (!wakeRef.current || wakeRef.current.released) {
        try {
          wakeRef.current = (await navigator.wakeLock?.request("screen")) ?? null;
        } catch {
          /* not supported; fine */
        }
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, facing]);

  // The watch loop: every 1.5 s look at the frame; run the detector when it's free.
  useEffect(() => {
    if (phase !== "active") return;
    const id = setInterval(() => {
      const v = videoRef.current;
      const engine = engineRef.current;
      const diff = diffRef.current;
      if (!v || !engine || !diff || engine.finished) return;
      const t = performance.now() - startRef.current;
      setElapsed(Math.floor(t / 1000));

      if (!busyRef.current) {
        busyRef.current = true;
        detect(v)
          .then((d) => {
            detsRef.current = d;
            if (debug) setDets(d);
          })
          .catch(() => {})
          .finally(() => {
            busyRef.current = false;
          });
      }

      const d = detsRef.current;
      const persons = d.filter((x) => x.cls === "person" && x.score > 0.4).map((x) => x.box);
      const m = diff.measure(v, engine.zones, persons);
      const phone = phoneInHand(d);
      const says: Say[] = [];
      // Camera bumped: say so, then retake the start picture once it's steady again,
      // so the bump doesn't count as cleaning.
      if (m.globalMotion > 0.6) {
        says.push(...engine.cameraMoved(t));
        bumpedRef.current = 0;
      } else if (bumpedRef.current !== null && m.globalMotion < 0.05 && ++bumpedRef.current >= 2) {
        diff.setBaseline(v, persons);
        engine.rebaseline();
        bumpedRef.current = null;
      }
      says.push(
        ...engine.step({
          t,
          persons,
          phoneInHand: phone,
          zoneMotion: m.zoneMotion,
          zoneChange: m.zoneChange,
          zoneClutter: clutterPerZone(d, engine.zones),
          globalMotion: m.globalMotion,
        }),
      );
      if (says.length) {
        show(says[says.length - 1]);
        setStatus(Object.fromEntries(engine.zones.map((z) => [z.id, z.status])));
      }
      if (debug) {
        setDebugText(
          [
            `t=${(t / 1000).toFixed(1)}s  ${new Date().toLocaleTimeString()}  frame ${v.videoWidth}x${v.videoHeight}`,
            `persons=${persons.length} phoneInHand=${phone} globalMotion=${m.globalMotion.toFixed(3)}`,
            ...engine.zones.map(
              (z, i) =>
                `${z.name.padEnd(12)} ${z.status.padEnd(4)} work=${(z.workMs / 1000).toFixed(0)}s change=${z.change.toFixed(2)} motion=${m.zoneMotion[i].toFixed(3)} clutter=${z.clutter}/${z.baseClutter}`,
            ),
            `dets: ${d.map((x) => `${x.cls}:${x.score.toFixed(2)}`).join(", ")}`,
          ].join("\n"),
        );
      }
      if (engine.finished) finish(true);
    }, LOOP_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, debug]);

  function tapZone(id: string) {
    const engine = engineRef.current;
    if (phase !== "active" || !engine) return;
    const says = engine.manualDone(id, performance.now() - startRef.current);
    if (says.length) show(says[says.length - 1]);
    setStatus(Object.fromEntries(engine.zones.map((z) => [z.id, z.status])));
    if (engine.finished) finish(true);
  }

  function finish(allDone: boolean) {
    const engine = engineRef.current;
    const v = videoRef.current;
    if (!engine || !v || !profile) return;
    engine.finished = true;
    setPhase("ending");
    if (!allDone) show(pickLine("quit"));
    const text = lastLineRef.current;
    const after = snapshot(v);
    const seconds = Math.floor((performance.now() - startRef.current) / 1000);
    const done = engine.doneCount;
    const rec = recordRef.current;
    const record = { day: rec?.day ?? today(), zones: engine.zones.length, zonesDone: done, seconds, finished: done > 0 };
    if (rec) updateSession(rec.index, record);
    else addSession(record);
    recordRef.current = null;
    const last: LastSession = {
      before: beforeRef.current,
      after,
      zones: engine.zones.map((z) => ({ name: z.name, done: z.status === "done" })),
      seconds,
      line: text,
      allDone,
    };
    try {
      sessionStorage.setItem("twin.last", JSON.stringify(last));
    } catch {
      sessionStorage.setItem("twin.last", JSON.stringify({ ...last, before: "", after: "" }));
    }
    setTimeout(() => {
      stopCamera();
      router.push("/done");
    }, 2500);
  }

  if (!profile) return <main className="page" />;

  const engine = engineRef.current;
  const nextId = engine?.next?.id;
  const doneCount = Object.values(status).filter((s) => s === "done").length;
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  return (
    <main className="page" style={{ gap: 14 }}>
      <div className="topbar">
        <Link href="/" className="logo" onClick={stopCamera}>
          twin
        </Link>
        <div className="row" style={{ gap: 8 }}>
          {phase === "active" && <span className="timer">{`${mm}:${ss}`}</span>}
          <button
            className="btn small white"
            onClick={() => {
              setMuted(!muted);
              setMutedState(!muted);
            }}
            aria-label={muted ? "Unmute" : "Mute"}
          >
            {muted ? "🔇" : "🔊"}
          </button>
        </div>
      </div>

      <div className="row" style={{ alignItems: "flex-end", gap: 8 }}>
        <Buddy gender={profile.gender} mood={mood} size={130} />
        <div className="bubble" style={{ flex: 1, marginBottom: 24 }}>
          {line}
        </div>
      </div>

      <div className="stage" style={{ display: phase === "prep" && !error ? "none" : undefined }}>
        <video ref={videoRef} playsInline muted autoPlay />
        {(phase === "zoning" || phase === "stepback" || phase === "active" || phase === "ending") &&
          zones.map((z) => {
            const st = status[z.id];
            const cls = st === "done" ? "done" : z.id === nextId && phase === "active" ? "current" : "";
            return (
              <div
                key={z.id}
                className={`zone ${cls}`}
                style={{
                  left: `${z.box.x * 100}%`,
                  top: `${z.box.y * 100}%`,
                  width: `${z.box.w * 100}%`,
                  height: `${z.box.h * 100}%`,
                }}
                onClick={() => tapZone(z.id)}
              >
                <span className={`sticker white label ${st === "done" ? "tilt-r" : ""}`}>
                  {st === "done" ? `${z.name} ate ✓` : z.name}
                </span>
              </div>
            );
          })}
        {debug &&
          dets.map((d, i) => (
            <div
              key={i}
              className="det"
              style={{ left: `${d.box.x * 100}%`, top: `${d.box.y * 100}%`, width: `${d.box.w * 100}%`, height: `${d.box.h * 100}%` }}
            >
              {d.cls} {d.score.toFixed(2)}
            </div>
          ))}
        {phase === "loading" && <div className="overlay-msg">loading...</div>}
        {phase === "stepback" && <div className="overlay-msg">step out of the shot 📸</div>}
      </div>

      {phase === "prep" && (
        <div className="col">
          <div className="card col">
            <strong>Quick setup</strong>
            <span>1. Prop your phone up (shelf, chair, stack of books) facing the room.</span>
            <span>2. Make sure it can see the mess and you.</span>
            <span>3. Turn the volume up. I talk.</span>
          </div>
          {error && <p className="bubble">{error}</p>}
          <button className="btn big" onClick={() => begin()}>
            start camera
          </button>
          <div className="row" style={{ justifyContent: "center" }}>
            <button
              className="btn small white"
              onClick={() => setFacing(facing === "environment" ? "user" : "environment")}
            >
              using {facing === "environment" ? "back" : "front"} camera · switch
            </button>
          </div>
          {testVideo && (
            <label className="card col small">
              <strong>Tester: use a video file instead of the camera</strong>
              <input type="file" accept="video/*" onChange={(e) => e.target.files?.[0] && begin(e.target.files[0])} />
            </label>
          )}
          <p className="fine center">Your camera picture stays on this phone. Nothing is uploaded.</p>
        </div>
      )}

      {phase === "zoning" && (
        <div className="col">
          <button className="btn big" onClick={lockIn}>
            lock in
          </button>
          <button className="btn white" onClick={() => scan()}>
            rescan
          </button>
        </div>
      )}

      {(phase === "active" || phase === "ending") && (
        <div className="col">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div className="stars" aria-label={`${doneCount} of ${zones.length} zones done`}>
              {zones.map((z) => (
                <span key={z.id} className={`star ${status[z.id] === "done" ? "on" : ""}`}>
                  ★
                </span>
              ))}
            </div>
            <span className="small muted">tap a zone when it&apos;s done</span>
          </div>
          <div className="zone-list">
            {zones.map((z) => (
              <button
                key={z.id}
                className={`zone-chip ${status[z.id] === "done" ? "done" : z.id === nextId ? "current" : ""}`}
                onClick={() => tapZone(z.id)}
              >
                {z.name}
              </button>
            ))}
          </div>
          {phase === "active" && (
            <button className="btn white" onClick={() => finish(false)}>
              I&apos;m done for now
            </button>
          )}
        </div>
      )}

      {debug && debugText && <pre className="debug">{debugText}</pre>}
    </main>
  );
}
