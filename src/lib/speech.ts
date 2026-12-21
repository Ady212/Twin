"use client";

import type { Gender } from "./types";

const MUTE_KEY = "twin.muted";
let muted = (() => {
  try {
    return typeof window !== "undefined" && localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
})();
let voice: SpeechSynthesisVoice | null = null;

const FEMALE = /female|samantha|serena|martha|kate|karen|moira|tessa|fiona|victoria|zira|susan|libby|sonia|hazel|google uk english female|aria|jenny/i;
const MALE = /\bmale\b|daniel|arthur|oliver|alex|fred|george|ryan|guy|david|mark|rishi|google uk english male/i;

function pickVoice(gender: Gender) {
  const all = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
  const want = gender === "girl" ? FEMALE : MALE;
  const avoid = gender === "girl" ? MALE : FEMALE;
  const score = (v: SpeechSynthesisVoice) =>
    (want.test(v.name) ? 4 : 0) +
    (avoid.test(v.name) ? -4 : 0) +
    (/en-(gb|ie)/i.test(v.lang) ? 2 : 0) +
    (/enhanced|premium|natural|neural/i.test(v.name) ? 1 : 0);
  return all.sort((a, b) => score(b) - score(a))[0] ?? null;
}

/** Call from a tap (iPhones only allow speech after the user touches something). */
export function unlockSpeech(gender: Gender) {
  if (typeof speechSynthesis === "undefined") return;
  voice = pickVoice(gender);
  speechSynthesis.onvoiceschanged = () => {
    voice = pickVoice(gender);
  };
  const u = new SpeechSynthesisUtterance(" ");
  u.volume = 0;
  speechSynthesis.speak(u);
}

export function speak(text: string) {
  if (muted || typeof speechSynthesis === "undefined") return;
  const clean = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "").replace(/\bfr\b/gi, "for real").replace(/\bngl\b/gi, "not gonna lie").replace(/\brn\b/gi, "right now");
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(clean);
  if (voice) u.voice = voice;
  u.rate = 1.05;
  u.pitch = 1.05;
  speechSynthesis.speak(u);
}

export const isMuted = () => muted;

/** Mute or unmute Twin's voice; remembered on this phone. */
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem(MUTE_KEY, m ? "1" : "0");
  } catch {
    /* private mode; fine */
  }
  if (m && typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}
