import { describe, expect, it } from "vitest";
import { TwinEngine, TUNING, type Observation } from "../src/lib/engine";
import type { Zone } from "../src/lib/types";

const zones: Zone[] = [
  { id: "z0", name: "desk", box: { x: 0, y: 0, w: 0.5, h: 0.6 } },
  { id: "z1", name: "bed", box: { x: 0.5, y: 0, w: 0.5, h: 0.6 } },
  { id: "z2", name: "floor", box: { x: 0, y: 0.68, w: 1, h: 0.32 } },
];
const inDesk = { x: 0.1, y: 0.1, w: 0.2, h: 0.4 };
const inBed = { x: 0.6, y: 0.1, w: 0.2, h: 0.4 };

function obs(t: number, p: Partial<Observation> = {}): Observation {
  return {
    t,
    persons: [inDesk],
    phoneInHand: false,
    zoneMotion: [0, 0, 0],
    zoneChange: [0, 0, 0],
    zoneClutter: [0, 0, 0],
    globalMotion: 0.05,
    ...p,
  };
}

function run(e: TwinEngine, from: number, to: number, f: (t: number) => Partial<Observation>) {
  const said = [];
  for (let t = from; t <= to; t += 1500) said.push(...e.step(obs(t, f(t))));
  return said;
}

describe("TwinEngine", () => {
  it("opens with the approved start line", () => {
    const e = new TwinEngine(zones, [0, 0, 0], "Zee");
    const s = e.start();
    expect(s.event).toBe("start");
    expect(s.text).toContain("3 zones");
    expect(s.text).toContain("desk");
  });

  it("ticks a zone after work, visible change, and stepping away", () => {
    const e = new TwinEngine(zones, [2, 0, 0], "Zee");
    e.start();
    // 30 s working at the desk, desk changing.
    run(e, 1500, 30_000, () => ({ persons: [inDesk], zoneMotion: [0.1, 0, 0], zoneChange: [null, 0, 0] }));
    expect(e.zones[0].status).toBe("todo"); // still there
    // Move to the bed; desk now visibly different and tidier.
    const said = run(e, 31_500, 40_000, () => ({
      persons: [inBed],
      zoneMotion: [0, 0.1, 0],
      zoneChange: [0.3, null, 0],
      zoneClutter: [0, 0, 0],
    }));
    expect(e.zones[0].status).toBe("done");
    expect(said.some((s) => s.event === "zone_done" && s.zoneId === "z0")).toBe(true);
  });

  it("does not tick when there is more clutter than at the start", () => {
    const e = new TwinEngine(zones, [0, 0, 0], "Zee");
    run(e, 0, 30_000, () => ({ persons: [inDesk], zoneMotion: [0.1, 0, 0] }));
    run(e, 31_500, 40_000, () => ({ persons: [inBed], zoneChange: [0.3, 0, 0], zoneClutter: [2, 0, 0] }));
    expect(e.zones[0].status).toBe("todo");
  });

  it("calls out a phone in hand, but not on every frame", () => {
    const e = new TwinEngine(zones, [0, 0, 0], "Zee");
    e.start();
    const said = run(e, 10_000, 40_000, () => ({ phoneInHand: true, zoneMotion: [0.05, 0, 0] }));
    const phone = said.filter((s) => s.event === "phone");
    expect(phone.length).toBe(1);
    expect(phone[0].mood).toBe("unimpressed");
  });

  it("notices when you leave, and when you come back", () => {
    const e = new TwinEngine(zones, [0, 0, 0], "Zee");
    e.start();
    const away = run(e, 10_000, 10_000 + TUNING.awayMs + 3000, () => ({ persons: [], globalMotion: 0 }));
    expect(away.some((s) => s.event === "away")).toBe(true);
    const back = run(e, 60_000, 70_000, () => ({ persons: [inDesk] }));
    expect(back.some((s) => s.event === "back")).toBe(true);
  });

  it("doubts a tap on an untouched zone, then trusts a second tap", () => {
    const e = new TwinEngine(zones, [0, 0, 0], "Zee");
    e.start();
    expect(e.manualDone("z1", 10_000)[0].event).toBe("doubt");
    expect(e.zones[1].status).toBe("todo");
    expect(e.manualDone("z1", 12_000)[0].event).toBe("trust");
    expect(e.zones[1].status).toBe("done");
  });

  it("finishes with WE ATE when every zone is done", () => {
    const e = new TwinEngine(zones, [0, 0, 0], "Zee");
    e.start();
    for (const z of e.zones) z.workMs = 20_000;
    e.manualDone("z0", 1000);
    e.manualDone("z1", 2000);
    const last = e.manualDone("z2", 3000);
    expect(e.finished).toBe(true);
    expect(last[0].event).toBe("finish");
    expect(last[0].text.startsWith("WE ATE")).toBe(true);
  });
});

describe("standing next to a zone", () => {
  it("lets a zone tick when the person moves to a neighbouring zone, even if their box overlaps a bit", () => {
    const e = new TwinEngine(zones, [0, 0, 0], "Zee");
    run(e, 0, 30_000, () => ({ persons: [inBed], zoneMotion: [0, 0.1, 0], zoneChange: [0, null, 0] }));
    // Now mostly in the desk zone, with a sliver over the bed zone.
    const nearEdge = { x: 0.3, y: 0.1, w: 0.25, h: 0.5 };
    run(e, 31_500, 40_000, () => ({ persons: [nearEdge], zoneMotion: [0.1, 0.03, 0], zoneChange: [null, 0.2, 0] }));
    expect(e.zones[1].status).toBe("done");
  });
});

describe("no person in frame", () => {
  it("does not count motion as cleaning when nobody is there (TV, pet, curtains)", () => {
    const e = new TwinEngine(zones, [0, 0, 0], "Zee");
    run(e, 0, 60_000, () => ({ persons: [], zoneMotion: [0.3, 0, 0], zoneChange: [0.4, 0, 0] }));
    expect(e.zones[0].workMs).toBe(0);
    expect(e.zones[0].status).toBe("todo");
  });

  it("forgets change readings after a re-baseline", () => {
    const e = new TwinEngine(zones, [0, 0, 0], "Zee");
    e.step(obs(1000, { zoneChange: [0.5, 0.5, 0.5] }));
    e.rebaseline();
    expect(e.zones.every((z) => z.change === 0)).toBe(true);
    expect(e.manualDone("z0", 2000)[0].event).toBe("doubt");
  });
});
