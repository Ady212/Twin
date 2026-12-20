import { pickLine, type LineEvent } from "./lines";
import type { Box, Mood, Zone } from "./types";
import { coverage } from "./zones";

/** One look at the room, made on the phone every ~1.5 seconds. */
export type Observation = {
  t: number; // ms since session start
  persons: Box[]; // people the detector sees (may be stale by a second or two)
  phoneInHand: boolean; // a phone close to a person
  zoneMotion: number[]; // share of each zone's pixels that moved since the last look
  zoneChange: (number | null)[]; // share of each zone's pixels different from the start photo (null = hidden by a person)
  zoneClutter: number[]; // small loose objects counted in each zone
  globalMotion: number; // share of the whole picture that moved
};

export type ZoneState = Zone & {
  status: "todo" | "done";
  workMs: number;
  lastTouched: number;
  change: number;
  baseClutter: number;
  clutter: number;
  doneAt?: number;
};

export type Say = { event: LineEvent; text: string; mood: Mood; zoneId?: string };

export const TUNING = {
  workMsToTick: 20_000, // time spent working in a zone before it can auto-tick
  changeToTick: 0.12, // share of the zone that must look different from the start
  leaveMsToTick: 4_000, // you must step away from a zone before it ticks
  workMsManual: 8_000, // a tap is trusted straight away after this much work...
  changeManual: 0.07, // ...or this much visible change
  phoneMs: 4_000, // phone in hand this long = callout
  awayMs: 40_000, // nobody in frame this long = callout
  frozenMs: 60_000, // in frame but barely moving this long = callout
  encourageMs: 80_000, // quiet this long while working = hype line
  slowMs: 180_000, // a zone untouched this long while it's "up next" = nudge
  minGapMs: 7_000, // shortest gap between lines (except big moments)
  cooldownMs: 45_000, // same kind of callout repeats at most this often
};

export class TwinEngine {
  zones: ZoneState[];
  buddyName: string;
  private lastSpoke = -Infinity;
  private lastByEvent: Partial<Record<LineEvent, number>> = {};
  private phoneSince: number | null = null;
  private absentSince: number | null = null;
  private stillSince: number | null = null;
  private wasAway = false;
  private lastT = 0;
  private halfwaySaid = false;
  private nextSince = 0;
  private doubtZone: { id: string; at: number } | null = null;
  finished = false;

  constructor(zones: Zone[], firstClutter: number[], buddyName: string) {
    this.buddyName = buddyName;
    this.zones = zones.map((z, i) => ({
      ...z,
      status: "todo",
      workMs: 0,
      lastTouched: -Infinity,
      change: 0,
      baseClutter: firstClutter[i] ?? 0,
      clutter: firstClutter[i] ?? 0,
    }));
  }

  get next(): ZoneState | undefined {
    return this.zones.find((z) => z.status === "todo");
  }

  get doneCount() {
    return this.zones.filter((z) => z.status === "done").length;
  }

  start(): Say {
    return this.say("start", 0, undefined, true)!;
  }

  private vars(zone?: ZoneState) {
    return { zone: zone?.name, next: this.next?.name, count: this.zones.length, me: this.buddyName };
  }

  private say(event: LineEvent, t: number, zone?: ZoneState, force = false): Say | null {
    if (!force && t - this.lastSpoke < TUNING.minGapMs) return null;
    this.lastSpoke = t;
    this.lastByEvent[event] = t;
    const { text, mood } = pickLine(event, this.vars(zone));
    return { event, text, mood, zoneId: zone?.id };
  }

  private cooled(event: LineEvent, t: number) {
    return t - (this.lastByEvent[event] ?? -Infinity) >= TUNING.cooldownMs;
  }

  private tick(z: ZoneState, t: number, event: LineEvent = "zone_done"): Say[] {
    z.status = "done";
    z.doneAt = t;
    this.nextSince = t;
    const out: Say[] = [];
    if (!this.next) {
      this.finished = true;
      out.push(this.say("finish", t, z, true)!);
      return out;
    }
    out.push(this.say(event, t, z, true)!);
    if (!this.halfwaySaid && this.doneCount * 2 >= this.zones.length && this.zones.length >= 4) {
      this.halfwaySaid = true;
    }
    return out;
  }

  /** Feed one observation; get back anything Twin should say. */
  step(o: Observation): Say[] {
    if (this.finished) return [];
    const dt = Math.min(Math.max(o.t - this.lastT, 0), 5_000);
    this.lastT = o.t;
    const out: Say[] = [];
    const present = o.persons.length > 0;

    // 1. Who's working where.
    // Each person counts as working in the one zone that holds most of their body.
    const occupied = new Set<number>();
    for (const p of o.persons) {
      let best = -1;
      let bestCov = 0.2;
      this.zones.forEach((z, i) => {
        const c = coverage(p, z.box);
        if (c > bestCov) {
          bestCov = c;
          best = i;
        }
      });
      if (best >= 0) occupied.add(best);
    }
    this.zones.forEach((z, i) => {
      const personHere = occupied.has(i);
      const moving = (o.zoneMotion[i] ?? 0) > 0.02;
      if (personHere && moving) {
        z.workMs += dt;
        z.lastTouched = o.t;
      }
      const c = o.zoneChange[i];
      if (c !== null && c !== undefined) z.change = c;
      z.clutter = o.zoneClutter[i] ?? z.clutter;
    });

    // 2. Auto-tick zones that were worked on, look different, and you've stepped away from.
    for (const z of this.zones) {
      if (z.status !== "todo") continue;
      if (
        z.workMs >= TUNING.workMsToTick &&
        z.change >= TUNING.changeToTick &&
        o.t - z.lastTouched >= TUNING.leaveMsToTick &&
        z.clutter <= z.baseClutter
      ) {
        out.push(...this.tick(z, o.t));
        if (this.finished) return out;
      }
    }

    // 3. Distractions.
    if (o.phoneInHand) this.phoneSince ??= o.t;
    else this.phoneSince = null;

    if (!present) this.absentSince ??= o.t;
    else {
      if (this.wasAway) {
        this.wasAway = false;
        const s = this.say("back", o.t);
        if (s) out.push(s);
      }
      this.absentSince = null;
    }

    if (present && o.globalMotion < 0.01) this.stillSince ??= o.t;
    else this.stillSince = null;

    if (this.phoneSince !== null && o.t - this.phoneSince >= TUNING.phoneMs && this.cooled("phone", o.t)) {
      const s = this.say("phone", o.t);
      if (s) out.push(s);
    } else if (this.absentSince !== null && o.t - this.absentSince >= TUNING.awayMs && this.cooled("away", o.t)) {
      const s = this.say("away", o.t);
      if (s) {
        out.push(s);
        this.wasAway = true;
      }
    } else if (this.stillSince !== null && o.t - this.stillSince >= TUNING.frozenMs && this.cooled("frozen", o.t)) {
      const s = this.say("frozen", o.t);
      if (s) {
        out.push(s);
        this.stillSince = o.t;
      }
    }

    // 4. Halfway, nudges and hype when things are quiet.
    if (out.length === 0) {
      const quiet = o.t - this.lastSpoke;
      const n = this.next;
      if (this.halfwaySaid && !this.lastByEvent.halfway) {
        const s = this.say("halfway", o.t);
        if (s) out.push(s);
      } else if (n && n.workMs < 3_000 && o.t - this.nextSince >= TUNING.slowMs && this.cooled("slow", o.t) && quiet > 30_000) {
        const s = this.say("slow", o.t);
        if (s) out.push(s);
      } else if (present && o.globalMotion > 0.02 && quiet >= TUNING.encourageMs) {
        const s = this.say("encourage", o.t);
        if (s) out.push(s);
      }
    }
    return out;
  }

  /** The user taps a zone to say it's done. Twin trusts real work; otherwise asks once. */
  manualDone(zoneId: string, t: number): Say[] {
    const z = this.zones.find((x) => x.id === zoneId);
    if (!z || z.status === "done" || this.finished) return [];
    const earned = z.workMs >= TUNING.workMsManual || z.change >= TUNING.changeManual;
    if (earned) return this.tick(z, t);
    if (this.doubtZone && this.doubtZone.id === zoneId && t - this.doubtZone.at < 30_000) {
      this.doubtZone = null;
      return this.tick(z, t, "trust");
    }
    this.doubtZone = { id: zoneId, at: t };
    return [this.say("doubt", t, z, true)!];
  }

  /**
   * The start photo was retaken (e.g. after the camera got bumped). Change is
   * measured from the new picture, so forget the old change readings.
   */
  rebaseline() {
    for (const z of this.zones) z.change = 0;
  }

  cameraMoved(t: number): Say[] {
    if (!this.cooled("camera_moved", t)) return [];
    const s = this.say("camera_moved", t, undefined, true);
    return s ? [s] : [];
  }
}
