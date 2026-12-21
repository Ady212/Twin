"use client";

import type { Box, Detection, Zone } from "./types";
import { asset } from "./asset";

type CocoModel = {
  detect: (
    img: HTMLVideoElement | HTMLCanvasElement,
    maxBoxes?: number,
    minScore?: number,
  ) => Promise<{ bbox: [number, number, number, number]; class: string; score: number }[]>;
};

let modelPromise: Promise<CocoModel> | null = null;

/** Load the on-device object detector once (about 18 MB, cached by the browser after the first time). */
export function loadDetector(): Promise<CocoModel> {
  modelPromise ??= (async () => {
    const tf = await import("@tensorflow/tfjs");
    try {
      await tf.setBackend("webgl");
    } catch {
      await tf.setBackend("cpu");
    }
    await tf.ready();
    const coco = await import("@tensorflow-models/coco-ssd");
    return (await coco.load({ base: "lite_mobilenet_v2", modelUrl: asset("/model/model.json") })) as unknown as CocoModel;
  })();
  return modelPromise;
}

export async function detect(source: HTMLVideoElement | HTMLCanvasElement): Promise<Detection[]> {
  const model = await loadDetector();
  const w = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const h = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  if (!w || !h) return [];
  const raw = await model.detect(source, 40, 0.3);
  return raw.map((r) => ({
    cls: r.class,
    score: r.score,
    box: { x: r.bbox[0] / w, y: r.bbox[1] / h, w: r.bbox[2] / w, h: r.bbox[3] / h },
  }));
}

// Loose stuff that makes a zone look messy.
export const CLUTTER = new Set([
  "cup",
  "bottle",
  "book",
  "backpack",
  "handbag",
  "suitcase",
  "bowl",
  "remote",
  "sports ball",
  "teddy bear",
  "scissors",
  "wine glass",
  "banana",
  "apple",
  "sandwich",
  "orange",
  "pizza",
  "donut",
  "cake",
  "umbrella",
  "tie",
  "hair drier",
  "toothbrush",
  "fork",
  "knife",
  "spoon",
  "skateboard",
  "frisbee",
]);

export function clutterPerZone(dets: Detection[], zones: Zone[]): number[] {
  return zones.map(
    (z) =>
      dets.filter((d) => {
        if (!CLUTTER.has(d.cls)) return false;
        const cx = d.box.x + d.box.w / 2;
        const cy = d.box.y + d.box.h / 2;
        return cx >= z.box.x && cx <= z.box.x + z.box.w && cy >= z.box.y && cy <= z.box.y + z.box.h;
      }).length,
  );
}

/** Is a phone being held? (phone box overlapping or right next to a person) */
export function phoneInHand(dets: Detection[]): boolean {
  const persons = dets.filter((d) => d.cls === "person" && d.score > 0.4).map((d) => d.box);
  return dets.some(
    (d) =>
      d.cls === "cell phone" &&
      d.score > 0.45 &&
      persons.some((p) => {
        const grow = { x: p.x - 0.05, y: p.y - 0.05, w: p.w + 0.1, h: p.h + 0.1 };
        const cx = d.box.x + d.box.w / 2;
        const cy = d.box.y + d.box.h / 2;
        return cx >= grow.x && cx <= grow.x + grow.w && cy >= grow.y && cy <= grow.y + grow.h;
      }),
  );
}

/**
 * Tiny greyscale copies of the camera picture, used to see what moved since the
 * last look and what changed since the start. Nothing leaves the phone.
 */
export class FrameDiff {
  readonly W = 128;
  H = 96;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private base: Uint8ClampedArray | null = null;
  private prev: Uint8ClampedArray | null = null;
  // 1 where the start picture shows the room itself, 0 where a person was standing in it.
  private known: Uint8Array | null = null;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d", { willReadFrequently: true })!;
  }

  private grab(src: HTMLVideoElement | HTMLCanvasElement, resize = false): Uint8ClampedArray {
    // The size is fixed when the start photo is taken. If the phone rotates mid-session the
    // frame gets squashed into the same size, so every comparison still lines up pixel for pixel.
    if (resize) {
      const sw = src instanceof HTMLVideoElement ? src.videoWidth : src.width;
      const sh = src instanceof HTMLVideoElement ? src.videoHeight : src.height;
      this.H = Math.max(1, Math.round((this.W * sh) / Math.max(sw, 1)));
    }
    if (this.canvas.width !== this.W || this.canvas.height !== this.H) {
      this.canvas.width = this.W;
      this.canvas.height = this.H;
    }
    this.ctx.drawImage(src, 0, 0, this.W, this.H);
    const d = this.ctx.getImageData(0, 0, this.W, this.H).data;
    const g = new Uint8ClampedArray(this.W * this.H);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    return g;
  }

  /**
   * Take the start picture. Spots hidden behind a person are filled in later,
   * the first time they're seen empty and still, so walking away from where you
   * stood doesn't count as cleaning.
   */
  setBaseline(src: HTMLVideoElement | HTMLCanvasElement, persons: Box[] = []) {
    this.base = this.grab(src, true);
    this.prev = this.base;
    this.known = new Uint8Array(this.base.length).fill(1);
    for (let i = 0; i < this.known.length; i++) {
      if (this.personAt(persons, (i % this.W) / this.W, Math.floor(i / this.W) / this.H)) this.known[i] = 0;
    }
  }

  private personAt(persons: Box[], x: number, y: number) {
    return persons.some((p) => x >= p.x - 0.03 && x <= p.x + p.w + 0.03 && y >= p.y - 0.03 && y <= p.y + p.h + 0.03);
  }

  /** Returns motion since last call and change since baseline, per zone, ignoring pixels covered by people. */
  measure(src: HTMLVideoElement | HTMLCanvasElement, zones: Zone[], persons: Box[]) {
    const cur = this.grab(src);
    const prev = this.prev ?? cur;
    const base = this.base ?? cur;
    this.prev = cur;
    const W = this.W;
    const H = this.H;

    let moved = 0;
    for (let i = 0; i < cur.length; i++) if (Math.abs(cur[i] - prev[i]) > 25) moved++;
    const globalMotion = moved / cur.length;

    const masked = new Uint8Array(cur.length);
    for (let i = 0; i < cur.length; i++) {
      if (this.personAt(persons, (i % W) / W, Math.floor(i / W) / H)) masked[i] = 1;
    }
    // Fill in start-picture spots a person was covering, once they're clear and still.
    const known = this.known;
    if (known && this.base) {
      for (let i = 0; i < cur.length; i++) {
        if (!known[i] && !masked[i] && Math.abs(cur[i] - prev[i]) <= 25) {
          this.base[i] = cur[i];
          known[i] = 1;
        }
      }
    }

    const zoneMotion: number[] = [];
    const zoneChange: (number | null)[] = [];
    for (const z of zones) {
      const x0 = Math.floor(z.box.x * W);
      const y0 = Math.floor(z.box.y * H);
      const x1 = Math.min(W, Math.ceil((z.box.x + z.box.w) * W));
      const y1 = Math.min(H, Math.ceil((z.box.y + z.box.h) * H));
      let total = 0;
      let mv = 0;
      let visible = 0;
      let changed = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = y * W + x;
          total++;
          if (Math.abs(cur[i] - prev[i]) > 25) mv++;
          if (!masked[i] && (!known || known[i])) {
            visible++;
            if (Math.abs(cur[i] - base[i]) > 32) changed++;
          }
        }
      }
      zoneMotion.push(total ? mv / total : 0);
      zoneChange.push(visible > total * 0.4 && visible > 0 ? changed / visible : null);
    }
    return { globalMotion, zoneMotion, zoneChange };
  }
}

/** Full-size JPEG of the current frame, for the before and after pictures (kept on the phone). */
export function snapshot(src: HTMLVideoElement | HTMLCanvasElement, maxSide = 1080): string {
  const sw = src instanceof HTMLVideoElement ? src.videoWidth : src.width;
  const sh = src instanceof HTMLVideoElement ? src.videoHeight : src.height;
  const s = Math.min(1, maxSide / Math.max(sw, sh));
  const c = document.createElement("canvas");
  c.width = Math.round(sw * s);
  c.height = Math.round(sh * s);
  c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82);
}
