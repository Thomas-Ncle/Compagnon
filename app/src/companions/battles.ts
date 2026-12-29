// Deux autres scènes du mode bataille, originales elles aussi :
// la bataille en avion de papier contre les agrafeuses volantes, et le duel à la plume de lumière contre le Capitaine Trombone.
import { disc, line, shape, type Ctx } from "./draw.ts";
import type { Pose } from "./pose.ts";

type P = [number, number];
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const wave = (t: number, period: number) => Math.sin((t / period) * Math.PI * 2);
const fade = (f: number, total: number) => Math.min(clamp(f / 12), clamp((total - f) / 12));

function stars(c: Ctx, f: number, speed: number): void {
  for (let i = 0; i < 18; i++) {
    const x = 320 - ((i * 197 + f * speed * (1 + (i % 3))) % 640), y = -500 + ((i * 173) % 460), s = 8 + 4 * Math.abs(wave(f + i * 9, 40));
    shape(c, i % 3 ? "#ffd98a" : "#9fd3e6", [[x, y - s], [x + s / 3, y], [x, y + s], [x - s / 3, y]]);
  }
}
function burst(c: Ctx, x: number, y: number, k: number, size: number): void {
  if (k <= 0 || k >= 1) return;
  c.save();
  c.globalAlpha *= 1 - k;
  for (let i = 0; i < 14; i++) disc(c, ["#ff9d5c", "#ffe3a8", "#8fe0d0", "#e58bb8"][i % 4]!, x + size * k * Math.cos(i * 2.4), y + size * k * Math.sin(i * 2.4), size * 0.13 * (1 - k) + 3);
  c.restore();
}

// ---- Bataille en avion de papier
export const SKY_TOTAL = 236;
/** Images où une agrafeuse est touchée ; la dernière est la grosse. */
export const SKY_HITS = [48, 78, 108, 138, 196];
const FLIGHT = 10; // images que met un tir pour arriver
const height = (f: number) => -120 + 34 * wave(f, 60) + 10 * wave(f, 23);

export function skyPose(f: number): Partial<Pose> {
  const won = f >= SKY_HITS[4]!, firing = SKY_HITS.some((h) => f >= h - FLIGHT - 2 && f < h - FLIGHT + 3);
  return { x: -90, y: height(f), legs: [88, 78], tilt: 5 * wave(f + 15, 60), arms: won ? [172, 188] : [firing ? 104 : 82, 60], eyes: won ? "happy" : firing ? "wide" : "open", mouth: won ? 1 : 0.3, talk: firing ? 0.8 : 0 };
}

function stapler(c: Ctx, x: number, y: number, s: number, bite: number): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  shape(c, "#8d99ab", [[18, -14], [52, -44], [58, -10]]); // aileron
  shape(c, "#5a6b86", [[-50, 12], [48, 12], [56, 0], [48, -8], [-40, 0]]);
  c.save();
  c.translate(46, -4);
  c.rotate(0.12 + 0.3 * bite);
  shape(c, "#c8553d", [[4, -18], [-84, -22], [-100, -8], [-94, 0], [4, 2]]);
  disc(c, "#fff", -64, -13, 8);
  disc(c, "#2d2d35", -67, -12, 4);
  line(c, "#2d2d35", 4, [[-78, -26], [-56, -21]]);
  c.restore();
  shape(c, "#7fd6e8", [[58, -6], [78 + 8 * bite, 0], [58, 8]]);
  c.restore();
}

export function skyBack(c: Ctx, f: number): void {
  c.save();
  c.globalAlpha *= fade(f, SKY_TOTAL);
  stars(c, f, 3);
  SKY_HITS.forEach((hit, i) => {
    const boss = i === 4, from = hit - (boss ? 54 : 34), y = height(hit - FLIGHT) - 88, size = boss ? 1.7 : 0.85;
    if (f < from || f > hit + 16) return;
    const x = (boss ? 185 : 205) + 70 * (1 - clamp((f - from) / 16));
    if (f < hit) {
      const shoot = (f - from - 14) / 16; // l'agrafe passe au-dessus de l'avion
      c.save();
      c.globalAlpha *= clamp((f - from) / 12);
      stapler(c, x, y + 8 * wave(f, 18), size, clamp(1 - Math.abs(shoot) * 3));
      c.restore();
      if (shoot > 0 && shoot < 1) {
        const sx = x - 60 - 420 * shoot, sy = y - 110 * shoot;
        line(c, "#d5dbe3", 6, [[sx, sy + 14], [sx, sy], [sx + 24, sy], [sx + 24, sy + 14]]);
      }
    } else burst(c, x, y, (f - hit) / 16, boss ? 190 : 90);
  });
  c.restore();
}

export function skyFront(c: Ctx, f: number): void {
  c.save();
  c.globalAlpha *= fade(f, SKY_TOTAL);
  const x = -90, y = height(f);
  c.save(); // l'avion de papier cache les jambes
  c.translate(x, y);
  c.rotate((5 * wave(f + 15, 60) * Math.PI) / 180);
  shape(c, "#ffb45c", [[-112, -44], [-146 - 14 * Math.abs(wave(f, 5)), -34], [-112, -24]]);
  shape(c, "#c9d6e4", [[-116, -70], [150, -40], [-60, 14]]);
  shape(c, "#f7fafc", [[-116, -70], [150, -40], [-84, -26]]);
  shape(c, "#e2574c", [[-116, -70], [-70, -65], [-76, -44], [-100, -47]]);
  line(c, "#8fa3b8", 3, [[-116, -70], [150, -40], [-60, 14]]);
  c.restore();
  for (const hit of SKY_HITS) { // nos tirs : des taches d'encre
    const k = (f - hit + FLIGHT) / FLIGHT;
    if (k < 0 || k >= 1) continue;
    const from: P = [x + 150, height(hit - FLIGHT) - 40], px = from[0] + (205 - from[0]) * k, py = from[1] - 48 * k;
    shape(c, "#4fc3b0", [[px, py - 8], [px - 46, py + 6], [px, py + 8]]);
    disc(c, "#d8fff5", px, py, 10);
  }
  c.restore();
}

// ---- Duel à la plume de lumière
export const QUILL_TOTAL = 232;
/** Images où les plumes se croisent ; à la dernière, celle du Capitaine casse. */
export const QUILL_HITS = [34, 54, 74, 94, 128, 148, 168, 188];
/** Décale la scène pour qu'elle tienne dans la fenêtre à la taille maximale. */
const SHIFT = -48;
const LAST = QUILL_HITS[QUILL_HITS.length - 1]!, LEAP = 102, LAND = 122;
/** 1 au moment du choc, 0 entre deux. */
const clash = (f: number) => clamp(1 - Math.min(...QUILL_HITS.map((h) => Math.abs(f - h))) / 8);
const next = (f: number) => QUILL_HITS.findIndex((h) => f <= h + 8);
/** Angle du bras armé : tantôt un coup d'en haut, tantôt un coup d'en bas. */
const swing = (f: number, i: number, k: number) => (i % 2 ? 28 + 52 * k : 158 - 66 * k);
const sea = (f: number, shift: number) => 5 * wave(f + shift, 46);

export function quillPose(f: number): Partial<Pose> {
  const y = -34 + sea(f, 0);
  if (f > LAST + 8) return { x: SHIFT, y: y - 20 * Math.abs(wave(f, 16)), arms: [165, 190], eyes: "happy", mouth: 1 };
  if (f >= LEAP && f < LAND) { // salto pour éviter un coup bas
    const k = (f - LEAP) / (LAND - LEAP);
    return { x: SHIFT, y: y - 130 * Math.sin(k * Math.PI), tilt: -360 * k, arms: [120, 200], legs: [50, 64], eyes: "wide", talk: 0.7 };
  }
  const k = clash(f);
  return { y, x: SHIFT + 22 * k, tilt: 6 * k, arms: [swing(f, next(f), k), -50 - 20 * k], legs: [22 + 14 * k, -22], squash: 0.95, eyes: k > 0.5 ? "wide" : "open", mouth: 0 };
}

/** Une plume lumineuse, tenue en `hand`, dirigée par `angle` (0 vers le bas, 90 devant). */
export function quill(c: Ctx, hand: P, angle: number, color: string, length = 118): void {
  c.save();
  c.translate(...hand);
  c.rotate((-angle * Math.PI) / 180);
  line(c, "#7b5234", 8, [[0, -14], [0, 10]]);
  c.save();
  c.globalAlpha *= 0.35;
  shape(c, color, [[-6, 6], [-20, length * 0.45], [0, length + 12], [20, length * 0.4], [6, 6]]);
  c.restore();
  shape(c, color, [[-3, 8], [-11, length * 0.45], [0, length], [11, length * 0.38], [3, 8]]);
  line(c, "#fffef2", 4, [[0, 8], [0, length - 10]]);
  c.restore();
}

function boat(c: Ctx, x: number, y: number, flag: string): void {
  shape(c, "#dfe7ef", [[x - 96, y - 10], [x + 96, y - 10], [x + 62, y + 34], [x - 62, y + 34]]);
  shape(c, "#f7fafc", [[x - 96, y - 10], [x, y - 2], [x - 62, y + 34]]);
  shape(c, flag, [[x - 82, y - 10], [x - 82, y - 58], [x - 52, y - 46], [x - 78, y - 34]]);
}

function captain(c: Ctx, f: number): void {
  const beaten = f > LAST, k = clash(f), low = f >= LEAP && f < LAND;
  c.save();
  c.translate(280 - 20 * (beaten ? 0 : k), -34 + sea(f, 20) + (beaten ? 4 : 0));
  c.scale(-1, 1); // il fait face au compagnon
  c.rotate(((beaten ? -8 : 6 * k) * Math.PI) / 180);
  const wire = "#8b97a8"; // un trombone déplié
  line(c, wire, 9, [[-14, 0], [-14, -120], [-4, -138], [14, -138], [22, -122], [22, -34], [14, -22], [4, -34], [4, -104]]);
  line(c, wire, 9, [[22, -34], [26, 0]]);
  shape(c, "#6b2737", [[-34, -136], [44, -136], [30, -158], [4, -172], [-22, -158]]);
  disc(c, "#f0c869", 4, -152, 7);
  for (const x of [2, 20]) { disc(c, "#fff", x, -120, 9); disc(c, "#2d2d35", x + 3, beaten ? -117 : -120, 4); }
  if (!beaten) line(c, "#2d2d35", 4, [[-6, -134], [12, -127]]);
  line(c, "#2d2d35", 4, beaten ? [[2, -99], [10, -105], [20, -99]] : [[2, -103], [20, -101]]);
  const a = beaten ? 60 : low ? 70 : swing(f, next(f), k), r = (a * Math.PI) / 180, hand: P = [14 + 62 * Math.sin(r), -88 + 62 * Math.cos(r)];
  line(c, wire, 8, [[14, -88], hand]);
  if (!beaten) quill(c, hand, a + 34, "#c58bf0");
  else { // il agite un mouchoir blanc
    line(c, "#7b5234", 6, [hand, [hand[0] + 10, hand[1] - 50]]);
    shape(c, "#fff", [[hand[0] + 10, hand[1] - 50], [hand[0] + 50, hand[1] - 44 + 8 * wave(f, 12)], [hand[0] + 46, hand[1] - 18 + 8 * wave(f, 12)], [hand[0] + 6, hand[1] - 24]]);
  }
  c.restore();
}

export function quillBack(c: Ctx, f: number): void {
  c.save();
  c.globalAlpha *= fade(f, QUILL_TOTAL);
  c.translate(SHIFT, 0);
  stars(c, f, 0);
  captain(c, f);
  c.restore();
}

export function quillFront(c: Ctx, f: number): void {
  c.save();
  c.globalAlpha *= fade(f, QUILL_TOTAL);
  c.translate(SHIFT, 0);
  boat(c, 0, -30 + sea(f, 0), "#f0b429");
  boat(c, 268, -30 + sea(f, 20), "#c58bf0");
  const crest: P[] = Array.from({ length: 25 }, (_, i) => [-130 + i * 22, -8 + 7 * wave(i * 5 + f, 22)]); // la mer d'encre
  shape(c, "#2f3f73", [...crest, [372, 26], [120, 40], [-110, 26]]);
  line(c, "#7f93d6", 4, crest);
  for (const h of QUILL_HITS) {
    const k = (f - h) / 6;
    if (k < 0 || k >= 1) continue;
    for (let i = 0; i < 8; i++) line(c, "#fff3b0", 4, [[144 + (12 + 34 * k) * Math.cos(i * 0.785), -140 + (12 + 34 * k) * Math.sin(i * 0.785)], [144 + (26 + 48 * k) * Math.cos(i * 0.785), -140 + (26 + 48 * k) * Math.sin(i * 0.785)]]);
  }
  if (f > LAST) { // la plume cassée retombe à l'eau
    const k = (f - LAST) / 22;
    if (k < 1) quill(c, [180 + 60 * k, -180 - 120 * Math.sin(k * Math.PI) + 170 * k], 90 + 500 * k, "#c58bf0", 60);
  }
  c.restore();
}
