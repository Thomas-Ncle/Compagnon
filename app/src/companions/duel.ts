// Le duel des comètes : une saynète originale. Le compagnon renvoie les comètes du Baron Mouton, un tas de poussière cosmique.
import { disc, line, shape, type Ctx } from "./draw.ts";
import type { Pose } from "./pose.ts";

const TOTAL = 230, FIRST = 24, VOLLEY = 26, ROUNDS = 5, BIG = 154, HIT = 172, POOF = 186;
const ROCK = 70, FOE = { x: 262, y: -210 }; // hauteur de l'astéroïde, place du Baron
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const wave = (t: number, period: number) => Math.sin((t / period) * Math.PI * 2);
const lift = (f: number) => ROCK * clamp((f - 4) / 14) * clamp((TOTAL - 6 - f) / 14);

/** Images où le bouclier frappe : le son y est calé. */
export const HITS = [...Array.from({ length: ROUNDS }, (_, i) => FIRST + VOLLEY * i + VOLLEY / 2), HIT];

export function duelPose(f: number): Partial<Pose> {
  const y = -lift(f) + 4 * wave(f, 30);
  if (f < FIRST) return { y, arms: [70 * clamp(f / 18), -30], eyes: "wide", mouth: 0.2 };
  if (f >= POOF) return { y: y - 22 * Math.abs(wave(f, 16)), arms: [172, 188], eyes: "happy", mouth: 1 };
  const near = Math.min(...HITS.map((h) => Math.abs(f - h))), k = clamp(1 - near / 6);
  if (f >= BIG) { // la grosse comète : salto, puis grand coup de bouclier
    const jump = clamp((f - BIG) / (HIT - BIG));
    return { y: y - 95 * Math.sin(jump * Math.PI), tilt: jump < 1 ? -360 * jump : 0, arms: [96, -60], legs: jump < 1 ? [48, 60] : [24, -24], eyes: "wide", talk: 0.8 };
  }
  const high = Math.floor((f - FIRST) / VOLLEY) % 2 === 1;
  return { y: y - (high ? 40 * k : 0), x: 16 * k, arms: [70 + 34 * k, -24 - 40 * k], legs: [20 * k + 8, -20 * k - 8], tilt: 8 * k, eyes: k > 0.4 ? "wide" : "open", mouth: 0 };
}

/** Derrière le compagnon : étoiles, astéroïde, Baron. */
export function duelBack(c: Ctx, f: number): void {
  const show = Math.min(clamp(f / 14), clamp((TOTAL - f) / 12));
  c.save();
  c.globalAlpha *= show;
  for (let i = 0; i < 16; i++) {
    const x = -330 + ((i * 197) % 700), y = -560 + ((i * 131) % 470), s = 11 + 6 * Math.abs(wave(f + i * 9, 40));
    shape(c, i % 3 ? "#ffd98a" : "#9fd3e6", [[x, y - s], [x + s / 3, y], [x, y + s], [x - s / 3, y]]);
  }
  const top = -lift(f) + 4 * wave(f, 30);
  shape(c, "#5d5470", [[-86, top + 2], [82, top], [96, top + 20], [40, top + 58], [-30, top + 66], [-92, top + 26]]);
  shape(c, "#7c7193", [[-86, top + 2], [82, top], [60, top + 16], [-60, top + 20]]);
  disc(c, "#483f59", -28, top + 38, 11, 7);
  disc(c, "#483f59", 34, top + 34, 7, 5);
  c.restore();
  if (f < POOF) baron(c, f, show);
  else if (f < POOF + 30) { // il éternue et se disperse
    const k = (f - POOF) / 30;
    c.save();
    c.globalAlpha *= 1 - k;
    for (let i = 0; i < 14; i++) disc(c, ["#b9b2c6", "#e6b84a", "#8fc7b5"][i % 3]!, FOE.x + 150 * k * Math.cos(i * 2.4), FOE.y + 150 * k * Math.sin(i * 2.4), 13 * (1 - k) + 3);
    c.restore();
  }
}

function baron(c: Ctx, f: number, show: number): void {
  const throwing = f >= FIRST && f < BIG ? clamp(1 - ((f - FIRST) % VOLLEY) / 6) : f >= BIG && f < BIG + 6 ? 1 : 0;
  c.save();
  c.globalAlpha *= show;
  c.translate(FOE.x + 90 * (1 - clamp(f / 18)), FOE.y + 12 * wave(f, 34));
  for (let i = 0; i < 9; i++) disc(c, i % 2 ? "#a79fb8" : "#b9b2c6", 42 * Math.cos(i * 0.7), 34 * Math.sin(i * 0.7), 24 + 2 * wave(f + i * 5, 20));
  disc(c, "#cbc5d6", 0, 0, 46, 40);
  line(c, "#8a7fa0", 8, [[-40, 6], [-66 - 22 * throwing, -8 - 20 * throwing]]);
  line(c, "#8a7fa0", 8, [[42, 8], [62, 26]]);
  shape(c, "#e6b84a", [[-26, -36], [-30, -66], [-13, -50], [0, -72], [13, -50], [30, -66], [26, -36]]);
  for (const x of [-20, 10]) { disc(c, "#fff", x, -6, 11); disc(c, "#3a2b3f", x - 4, -5, 5); }
  line(c, "#3a2b3f", 5, [[-34, -24], [-12, -17]]);
  line(c, "#3a2b3f", 5, [[22, -24], [2, -17]]);
  line(c, "#3a2b3f", 4, [[-18, 20], [-6, 14], [8, 20]]);
  c.restore();
}

/** Devant le compagnon : casque, bouclier-lune et comètes. `hand` et `head` sont dans le repère de la scène. */
export function duelFront(c: Ctx, f: number): void {
  const target = { x: 96, y: -100 - ROCK };
  let k = -1, big = false;
  if (f >= FIRST && f < FIRST + VOLLEY * ROUNDS) k = ((f - FIRST) % VOLLEY) / (VOLLEY / 2);
  else if (f >= BIG && f < POOF) { big = true; k = f < HIT ? (f - BIG) / (HIT - BIG) : 1 + (f - HIT) / (POOF - HIT); }
  if (k < 0) return;
  const back = k > 1, t = back ? 2 - k : k, size = big ? 25 : 13;
  const x = FOE.x - 50 + (target.x - FOE.x + 50) * t, y = FOE.y + (target.y - FOE.y) * t - 46 * Math.sin(t * Math.PI), way = back ? -1 : 1;
  shape(c, back ? "#8fe0d0" : "#ff9d5c", [[x, y - size * 0.8], [x + way * size * 4, y - 4], [x, y + size * 0.8]]);
  disc(c, back ? "#d8fff5" : "#ffe3a8", x, y, size);
  if (Math.abs(k - 1) < 0.2) for (let i = 0; i < 6; i++) line(c, "#fff3b0", 4, [[target.x + 18 * Math.cos(i), target.y + 18 * Math.sin(i)], [target.x + 40 * Math.cos(i), target.y + 40 * Math.sin(i)]]);
}
