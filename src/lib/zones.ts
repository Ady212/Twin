import type { Box, Detection, Zone } from "./types";

// Furniture the on-device detector can see, and what Twin calls that area.
const FURNITURE: Record<string, string> = {
  bed: "bed",
  couch: "sofa",
  chair: "chair",
  "dining table": "desk",
  laptop: "desk",
  tv: "tv corner",
  keyboard: "desk",
  refrigerator: "fridge corner",
  "potted plant": "plant corner",
};

export function area(b: Box) {
  return Math.max(0, b.w) * Math.max(0, b.h);
}

export function intersect(a: Box, b: Box): Box {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const r = Math.min(a.x + a.w, b.x + b.w);
  const btm = Math.min(a.y + a.h, b.y + b.h);
  return { x, y, w: Math.max(0, r - x), h: Math.max(0, btm - y) };
}

export function union(a: Box, b: Box): Box {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const r = Math.max(a.x + a.w, b.x + b.w);
  const btm = Math.max(a.y + a.h, b.y + b.h);
  return { x, y, w: r - x, h: btm - y };
}

/** Share of a's area that b covers. */
export function coverage(a: Box, b: Box) {
  const ai = area(a);
  return ai > 0 ? area(intersect(a, b)) / ai : 0;
}

function iou(a: Box, b: Box) {
  const i = area(intersect(a, b));
  const u = area(a) + area(b) - i;
  return u > 0 ? i / u : 0;
}

function clampBox(b: Box): Box {
  const x = Math.min(Math.max(b.x, 0), 1);
  const y = Math.min(Math.max(b.y, 0), 1);
  return { x, y, w: Math.min(b.w, 1 - x), h: Math.min(b.h, 1 - y) };
}

/** Grow a box so tiny furniture still gets a zone you can see. */
function padTo(b: Box, minSide: number): Box {
  const w = Math.max(b.w, minSide);
  const h = Math.max(b.h, minSide);
  return clampBox({ x: b.x - (w - b.w) / 2, y: b.y - (h - b.h) / 2, w, h });
}

/**
 * Split the room into 3 to 5 zones: furniture the detector spots first,
 * then the floor, then whatever corners are left over.
 */
export function proposeZones(dets: Detection[]): Zone[] {
  const candidates: { name: string; box: Box; score: number }[] = [];
  for (const d of dets) {
    const name = FURNITURE[d.cls];
    if (!name || d.score < 0.35) continue;
    const box = padTo(d.box, 0.22);
    const same = candidates.find(
      (c) => c.name === name && (iou(c.box, box) > 0.1 || coverage(box, c.box) > 0.3),
    );
    if (same) {
      same.box = union(same.box, box);
      same.score = Math.max(same.score, d.score);
      continue;
    }
    // Different furniture heavily overlapping (e.g. chair tucked in a desk): keep the bigger one.
    const clash = candidates.find((c) => iou(c.box, box) > 0.45);
    if (clash) {
      if (area(box) > area(clash.box)) Object.assign(clash, { name, box, score: d.score });
      continue;
    }
    candidates.push({ name, box, score: d.score });
  }

  candidates.sort((a, b) => b.score * area(b.box) - a.score * area(a.box));
  const zones: Zone[] = candidates.slice(0, 4).map((c) => ({ id: "", name: c.name, box: c.box }));

  // The floor: bottom band of the picture, if furniture doesn't already fill it.
  const floor: Box = { x: 0, y: 0.68, w: 1, h: 0.32 };
  const floorCovered = zones.reduce((s, z) => s + coverage(floor, z.box), 0);
  if (zones.length < 5 && floorCovered < 0.6) zones.push({ id: "", name: "floor", box: floor });

  // Fill up to 3 zones with the emptiest corners.
  const corners: { name: string; box: Box }[] = [
    { name: "left side", box: { x: 0, y: 0, w: 0.5, h: 0.68 } },
    { name: "right side", box: { x: 0.5, y: 0, w: 0.5, h: 0.68 } },
    { name: "middle", box: { x: 0.25, y: 0.2, w: 0.5, h: 0.5 } },
  ];
  for (const c of corners) {
    if (zones.length >= 3) break;
    const covered = zones.reduce((s, z) => s + coverage(c.box, z.box), 0);
    if (covered < 0.5) zones.push({ id: "", name: c.name, box: c.box });
  }

  // Unique, friendly names ("chair", "chair 2").
  const seen: Record<string, number> = {};
  return zones.slice(0, 5).map((z, i) => {
    seen[z.name] = (seen[z.name] ?? 0) + 1;
    const name = seen[z.name] > 1 ? `${z.name} ${seen[z.name]}` : z.name;
    return { ...z, id: `z${i}`, name, box: clampBox(z.box) };
  });
}
