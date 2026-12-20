import { describe, expect, it } from "vitest";
import { proposeZones } from "../src/lib/zones";

describe("proposeZones", () => {
  it("names zones after furniture and adds the floor", () => {
    const zs = proposeZones([
      { cls: "bed", score: 0.8, box: { x: 0.5, y: 0.3, w: 0.45, h: 0.35 } },
      { cls: "dining table", score: 0.6, box: { x: 0.05, y: 0.3, w: 0.3, h: 0.25 } },
      { cls: "chair", score: 0.6, box: { x: 0.1, y: 0.35, w: 0.12, h: 0.2 } },
      { cls: "person", score: 0.9, box: { x: 0.3, y: 0.1, w: 0.2, h: 0.8 } },
    ]);
    const names = zs.map((z) => z.name);
    expect(names).toContain("bed");
    expect(names).toContain("desk");
    expect(names).toContain("floor");
    expect(zs.length).toBeGreaterThanOrEqual(3);
    expect(zs.length).toBeLessThanOrEqual(5);
  });

  it("falls back to sides and floor in an empty picture", () => {
    const zs = proposeZones([]);
    expect(zs.map((z) => z.name)).toEqual(["floor", "left side", "right side"]);
  });

  it("never returns more than 5 zones", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      cls: i % 2 ? "chair" : "bed",
      score: 0.9,
      box: { x: (i % 5) * 0.2, y: Math.floor(i / 5) * 0.4, w: 0.18, h: 0.3 },
    }));
    expect(proposeZones(many).length).toBeLessThanOrEqual(5);
  });
});
