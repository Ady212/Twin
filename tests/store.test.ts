import { describe, expect, it } from "vitest";
import { sessionsThisWeek, streak, type SessionRecord } from "../src/lib/store";

const s = (day: string, finished = true): SessionRecord => ({ day, zones: 4, zonesDone: 4, seconds: 600, finished });

describe("streak", () => {
  it("counts days in a row ending today", () => {
    expect(streak([s("2026-12-18"), s("2026-12-19"), s("2026-12-20")], "2026-12-20")).toBe(3);
  });
  it("keeps yesterday's streak alive until today is over", () => {
    expect(streak([s("2026-12-18"), s("2026-12-19")], "2026-12-20")).toBe(2);
  });
  it("breaks after a missed day", () => {
    expect(streak([s("2026-12-17"), s("2026-12-19")], "2026-12-21")).toBe(0);
  });
  it("ignores unfinished sessions and crosses month ends", () => {
    expect(streak([s("2026-11-30"), s("2026-12-01"), s("2026-12-02", false)], "2026-12-02")).toBe(2);
  });
});

describe("weekly limit", () => {
  it("counts sessions in the last 7 days", () => {
    expect(sessionsThisWeek([s("2026-12-13"), s("2026-12-14"), s("2026-12-20")], "2026-12-20")).toBe(2);
  });
});
