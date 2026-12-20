"use client";

import { buddySrc } from "@/components/Buddy";
import type { Gender, LastSession } from "./types";

const INK = "#2A1A0F";

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    if (!src) return res(null);
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Draw an image cropped to fill the box, in a chunky outlined frame with a hard shadow. */
function photo(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = INK;
  roundRect(ctx, x + 10, y + 10, w, h, 28);
  ctx.fill();
  ctx.save();
  roundRect(ctx, x, y, w, h, 28);
  ctx.clip();
  if (img) {
    const s = Math.max(w / img.width, h / img.height);
    const iw = img.width * s;
    const ih = img.height * s;
    ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  } else {
    ctx.fillStyle = "#ddd";
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
  ctx.lineWidth = 7;
  ctx.strokeStyle = INK;
  roundRect(ctx, x, y, w, h, 28);
  ctx.stroke();
}

function sticker(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, bg: string, angle: number, size: number, font: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.font = `${size}px ${font}`;
  const w = ctx.measureText(text).width + size * 0.9;
  const h = size * 1.45;
  ctx.fillStyle = INK;
  roundRect(ctx, 6, 6, w, h, 18);
  ctx.fill();
  ctx.fillStyle = bg;
  roundRect(ctx, 0, 0, w, h, 18);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textBaseline = "middle";
  ctx.fillText(text, size * 0.45, h / 2 + 2);
  ctx.restore();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Build the 1080x1350 before/after picture people post. Returns a PNG blob. */
export async function makeShareImage(last: LastSession, gender: Gender, streakDays: number): Promise<Blob> {
  await document.fonts.ready;
  const css = getComputedStyle(document.documentElement);
  const head = css.getPropertyValue("--font-head").trim() || "sans-serif";
  const body = css.getPropertyValue("--font-body").trim() || "sans-serif";

  const W = 1080;
  const H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;

  // Background: cream with soft pink and yellow washes.
  ctx.fillStyle = "#FFF6E9";
  ctx.fillRect(0, 0, W, H);
  let g = ctx.createRadialGradient(80, 0, 0, 80, 0, 700);
  g.addColorStop(0, "#FFE6EF");
  g.addColorStop(1, "rgba(255,230,239,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  g = ctx.createRadialGradient(W, H, 0, W, H, 800);
  g.addColorStop(0, "#FFF1C9");
  g.addColorStop(1, "rgba(255,241,201,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Stars sprinkled about.
  ctx.font = `46px ${body}`;
  ctx.fillStyle = "#FFD23F";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  for (const [x, y] of [
    [960, 70],
    [1010, 160],
    [60, 1240],
  ]) {
    ctx.strokeText("★", x, y);
    ctx.fillText("★", x, y);
  }

  // Logo + title.
  ctx.save();
  ctx.translate(60, 110);
  ctx.rotate(-0.07);
  ctx.font = `92px ${head}`;
  ctx.fillStyle = INK;
  ctx.fillText("twin", 5, 5);
  ctx.fillStyle = "#FF7A1A";
  ctx.fillText("twin", 0, 0);
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.strokeText("twin", 0, 0);
  ctx.restore();
  ctx.font = `54px ${head}`;
  ctx.fillStyle = INK;
  ctx.fillText("room reset", 330, 100);

  const [before, after, buddy] = await Promise.all([
    loadImg(last.before),
    loadImg(last.after),
    loadImg(buddySrc(gender, last.allDone ? "tada" : "proud")),
  ]);

  photo(ctx, before, 60, 160, 465, 600);
  photo(ctx, after, 555, 160, 465, 600);
  sticker(ctx, "before", 80, 690, "#FFFFFF", -0.08, 40, head);
  sticker(ctx, last.allDone ? "after: ate" : "after", 600, 680, "#FFD23F", 0.06, 40, head);

  // Buddy + speech bubble.
  if (buddy) {
    const bh = 520;
    const bw = (buddy.width / buddy.height) * bh;
    ctx.drawImage(buddy, W - bw - 20, H - bh - 10, bw, bh);
  }
  const bx = 60;
  const by = 820;
  const bwid = 640;
  ctx.font = `42px ${body}`;
  const lines = wrap(ctx, last.line, bwid - 60).slice(0, 4);
  const bhgt = 50 + lines.length * 54;
  ctx.fillStyle = INK;
  roundRect(ctx, bx + 8, by + 8, bwid, bhgt, 30);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  roundRect(ctx, bx, by, bwid, bhgt, 30);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = `500 42px ${body}`;
  lines.forEach((l, i) => ctx.fillText(l, bx + 30, by + 70 + i * 54));

  // Stats.
  const done = last.zones.filter((z) => z.done).length;
  const mins = Math.max(1, Math.round(last.seconds / 60));
  sticker(ctx, `${done}/${last.zones.length} zones`, 70, by + bhgt + 50, "#FF4F8B", -0.05, 40, head);
  sticker(ctx, `${mins} min`, 380, by + bhgt + 60, "#FFD23F", 0.05, 40, head);
  if (streakDays > 0) sticker(ctx, `${streakDays} day streak`, 90, by + bhgt + 150, "#FF7A1A", 0.03, 40, head);

  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}
