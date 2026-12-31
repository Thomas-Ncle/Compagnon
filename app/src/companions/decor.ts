// Décors originaux : le grenier et la fusée. Mêmes repères que room.ts et tower.ts, qui gèrent les clics.
import { disc, drawCompanion, isStick, line, shape, slab, type Ctx, type Drawn } from "./draw.ts";
import { descent, GROUND, PEAK, plunge, type Cut } from "../core/tower.ts";
import { poseFor } from "./pose.ts";

/** Mur, rayures, plinthe : un jeu de couleurs par papier peint. */
export const PALETTES = [["#33476b", "#3d5480", "#1f2c45"], ["#5f7d5a", "#6d8d67", "#3c5239"], ["#8a4b3c", "#9a5847", "#5a2d23"], ["#76557f", "#866392", "#4c3553"]] as const;
const FROM = 12, TO = 27, LEFT = 75, FLOOR = 236;

type Room = { frame: number; walls: number; door: number; closet: number; lamp: number; clock: number; poster: (c: Ctx) => void; guest: (c: Ctx) => void };

export function drawRoom(c: Ctx, r: Room): void {
  const open = Math.max(0, (r.frame - FROM) / (TO - FROM));
  if (open) {
    c.save();
    c.beginPath();
    c.rect(870 - (870 - LEFT) * open, 0, 870, 340);
    c.clip();
    attic(c, r);
    c.restore();
  }
  const up = Math.min(1, (r.frame - 3) / 9);
  if (up > 0) hatch(c, up, r.door);
}

function attic(c: Ctx, r: Room): void {
  const [wall, stripe, dark] = PALETTES[(r.walls - 1) % PALETTES.length]!;
  slab(c, wall, LEFT, 0, 800, FLOOR);
  for (let x = LEFT; x < 870; x += 44) slab(c, stripe, x, 0, 20, FLOOR);
  slab(c, "#a8794f", LEFT, FLOOR, 800, 104);
  for (let i = 0; i < 4; i++) line(c, "#8d6340", 2, [[LEFT, FLOOR + 8 + i * i * 11], [870, FLOOR + 8 + i * i * 11]]);
  slab(c, dark, LEFT, FLOOR - 9, 800, 11);
  shape(c, "#6b4930", [[LEFT, 0], [250, 0], [LEFT, 92]]); // poutres du toit
  line(c, "#543823", 12, [[LEFT, 98], [262, 0]]);
  // Sortie : une échelle dans une trappe
  slab(c, "#2b2230", 98, 128, 108, 176, 54);
  slab(c, "#403349", 106, 138, 92, 166, 46);
  for (const x of [130, 174]) line(c, "#d8b078", 8, [[x, 152], [x, 300]]);
  for (let y = 170; y < 300; y += 26) line(c, "#d8b078", 6, [[130, y], [174, y]]);
  // Hublot : la nuit au dehors
  disc(c, dark, 668, 88, 58);
  disc(c, "#142042", 668, 88, 48);
  disc(c, "#f4e7b0", 684, 74, 15);
  disc(c, "#142042", 678, 69, 13);
  for (const [i, [x, y]] of [[640, 66], [652, 108], [694, 112], [634, 92], [664, 58]].entries()) disc(c, "#fff", x!, y!, (r.clock + i * 9) % 40 < 5 ? 2.6 : 1.5);
  // Armoire
  const ajar = r.closet >= 11 && r.closet < 20, inside = r.closet >= 20, shake = inside && r.closet % 12 < 5 ? 2 * Math.sin(r.clock * 2) : 0;
  slab(c, "#4b2f22", 470 + shake, 78, 116, 164, 8);
  slab(c, "#201519", 478 + shake, 88, 100, 146, 4);
  for (const side of [0, 1]) {
    const w = ajar ? 14 : 49, x = side ? 578 - w : 478;
    slab(c, "#c58a54", x + shake, 88, w, 146, 4);
    if (!ajar) { slab(c, "#ab7443", x + 8 + shake, 98, w - 16, 58, 4); slab(c, "#ab7443", x + 8 + shake, 166, w - 16, 58, 4); disc(c, "#f0d08a", side ? x + 5 + shake : x + w - 5 + shake, 160, 3); }
  }
  // Établi, lampe, coussins
  slab(c, "#7b5234", 736, 176, 104, 10, 3);
  for (const x of [744, 822]) slab(c, "#63402a", x, 186, 9, 74);
  slab(c, "#4f8a8b", 752, 150, 30, 26, 4);
  shape(c, "#e0a93b", [[800, 176], [812, 146], [824, 176]]);
  line(c, "#2b2230", 3, [[610, 0], [610, 26]]);
  shape(c, "#e9c46a", [[592, 46], [600, 26], [620, 26], [628, 46]]);
  c.save();
  c.translate(340, 36);
  slab(c, "#0004", 4, 5, 120, 173);
  r.poster(c);
  c.restore();
  for (const [x, y] of [[346, 40], [454, 40]] as const) disc(c, "#e2574c", x, y, 4);
  disc(c, "#8c5a7a", 640, 300, 52, 17);
  disc(c, "#a8708f", 640, 295, 46, 14);
  // Lanterne : elle change l'affiche
  slab(c, "#6d4a31", 338, 292, 84, 44, 5);
  line(c, "#4e3422", 4, [[338, 314], [422, 314]]);
  slab(c, "#33414f", 362, 246, 36, 46, 6);
  slab(c, r.lamp > 12 ? "#fff3b0" : (r.clock >> 2) % 3 ? "#ffd166" : "#ffc648", 367, 252, 26, 32, 5);
  line(c, "#33414f", 4, [[366, 246], [380, 234], [394, 246]]);
  c.save();
  c.translate(-50, -10);
  r.guest(c);
  c.restore();
}

/** Trappe ronde posée au bord de l'écran. `door` : 9 ouverte, sinon fermée. */
function hatch(c: Ctx, up: number, door: number): void {
  c.save();
  c.translate(0, 340);
  c.scale(1, up);
  c.translate(0, -340);
  slab(c, "#3f4d5a", 796, 172, 90, 170, 40);
  slab(c, "#161c26", 806, 184, 80, 158, 34);
  const w = door === 9 ? 18 : 80;
  slab(c, "#e0a93b", 806, 184, w, 158, Math.min(34, w / 2));
  if (w > 20) {
    slab(c, "#c78f28", 816, 262, 60, 66, 10);
    disc(c, "#3f4d5a", 846, 222, 21);
    disc(c, "#9fd3e6", 846, 222, 15);
    line(c, "#3f4d5a", 6, [[818, 280], [818, 300]]);
  }
  c.restore();
}

const ease = (k: number) => { const v = Math.max(0, Math.min(1, k)); return v * v * (3 - 2 * v); };

/** Le vol : décollage, attente en l'air, puis descente en parachute. `frame` va de 1 à 353, l'attente est à 148. */
export function drawFlight(c: Ctx, who: Drawn, frame: number, blink: boolean, clock: number, cut: Cut | null = null): void {
  const gone = ease((frame - 318) / 34), base = GROUND + 130 * Math.max(gone, 1 - ease(frame / 22));
  slab(c, "#46535f", 160, base - 14, 180, 40, 8); // pas de tir
  for (let i = 0; i < 6; i++) shape(c, i % 2 ? "#2c353e" : "#f2c14e", [[168 + i * 28, base - 14], [182 + i * 28, base - 14], [190 + i * 28, base - 4], [176 + i * 28, base - 4]]);
  slab(c, "#46535f", 422, base - 80, 20, 90, 4); // pupitre
  slab(c, "#5d6c79", 386, base - 164, 92, 94, 14);
  disc(c, "#2c353e", 432, base - 117, 31);
  disc(c, blink ? "#ff5a4d" : "#a8322b", 432, base - 117, 24);
  if (blink) disc(c, "#ffc4bd", 425, base - 125, 6);

  const flying = frame >= 60 && frame < 166, hop = ease((frame - 34) / 14);
  const height = frame < 60 ? 0 : (GROUND - 14 - PEAK) * ease((frame - 60) / 86);
  const bob = frame >= 146 && frame < 166 ? 5 * Math.sin(clock / 4) : 0;
  const nose = GROUND - 14 - height + bob;
  if (frame < 166) {
    const rise = 260 * (1 - ease((frame - 2) / 24));
    if (frame < 48) companion(c, who, 250, GROUND - 74 * hop - 60 * Math.sin(hop * Math.PI), "ia", hop > 0 && hop < 1 ? "jump" : "stand", hop ? 16 : 1, clock);
    c.save();
    c.beginPath();
    c.rect(0, 0, 700, base - 14 + (flying ? 60 : 0));
    c.clip();
    rocket(c, who, 250, nose + rise, frame >= 48, flying, clock);
    c.restore();
    if (frame >= 56 && frame < 100) for (let i = 0; i < 7; i++) {
      const k = Math.min(1, (frame - 56 - i) / 34);
      if (k > 0) { c.save(); c.globalAlpha *= 0.7 * (1 - k); disc(c, "#dfe5ea", 250 + (i - 3) * 60 * k, GROUND - 26, 16 + 30 * k); c.restore(); }
    }
    return;
  }
  // La fusée repart seule, il descend en parachute.
  const since = cut ? cut.from + cut.age : frame;
  if (since < 200) rocket(c, who, 250, nose - (since - 166) ** 2 * 1.2, false, true, clock);
  if (cut) return severed(c, who, frame, clock, cut);
  const y = descent(frame), x = sway(frame), folded = ease((frame - 300) / 16);
  if (folded < 1) {
    const top = y - 190 + 150 * folded, wide = 74 * ease((frame - 168) / 10) * (1 + 0.5 * folded);
    c.save();
    c.globalAlpha *= 1 - folded;
    for (const s of [-1, -0.4, 0.4, 1]) line(c, "#59636d", 2, [[x + s * wide, top], [x, y - 62]]);
    c.beginPath();
    c.ellipse(x, top, Math.max(1, wide), 58 * (1 - 0.7 * folded), 0, Math.PI, 0);
    c.fillStyle = "#3fa7d6";
    c.fill();
    c.beginPath();
    c.ellipse(x, top, Math.max(1, wide * 0.45), 58 * (1 - 0.7 * folded), 0, Math.PI, 0);
    c.fillStyle = "#fff6e9";
    c.fill();
    c.restore();
  }
  if (frame < 300) companion(c, who, x, y, "ia", "drag", 1, clock);
  else companion(c, who, 250, GROUND, "sourire2", "main", Math.min(28, 6 + ((frame - 300) >> 1)), clock);
}

/** Balancement au bout du parachute. */
export const sway = (frame: number) => 250 + 24 * Math.sin((frame - 166) / 11) * (1 - Math.min(1, (frame - 166) / 134));

/** Parachute coupé : la toile s'envole en se chiffonnant, lui tombe, s'aplatit, voit des étoiles, puis se relève. */
function severed(c: Ctx, who: Drawn, frame: number, clock: number, cut: Cut): void {
  const gone = cut.age / 26, from = sway(cut.from), start = descent(cut.from), landed = frame - 300;
  if (gone < 1) {
    c.save();
    c.globalAlpha *= 1 - gone * gone;
    c.translate(from - 5 * cut.age, start - 190 - 7 * cut.age);
    c.rotate(-0.045 * cut.age);
    for (const s of [-1, -0.4, 0.4, 1]) line(c, "#59636d", 2, [[s * 74, 0], [s * 60 + 9 * Math.sin(clock / 2 + s * 3), 46], [s * 66 + 14 * Math.sin(clock / 2 + s * 3 + 1), 84]]); // suspentes tranchées
    const puff = 1 - 0.45 * gone + 0.06 * Math.sin(clock);
    for (const [k, color] of [[1, "#3fa7d6"], [0.45, "#fff6e9"]] as const) {
      c.beginPath();
      c.ellipse(0, 0, 74 * k * puff, 58 * (1.3 - 0.5 * puff), 0, Math.PI, 0);
      c.fillStyle = color;
      c.fill();
    }
    c.restore();
  }
  const y = plunge(cut), x = from + (250 - from) * ((y - start) / Math.max(1, GROUND - start));
  if (landed < 0) {
    for (const [dx, long] of [[-26, 40], [0, 62], [26, 40]] as const) line(c, "#9fb0bf", 3, [[x + dx, y - 104], [x + dx, y - 104 - Math.min(long, cut.age * 9)]]); // la vitesse
    return companion(c, who, x, y, "ia", "drag", 1, clock * 2);
  }
  if (landed < 10) for (let i = 0; i < 6; i++) { // poussière
    const k = landed / 10, dx = (i - 2.5) * 26 * (0.4 + k);
    c.save();
    c.globalAlpha *= 0.7 * (1 - k);
    disc(c, "#dfe5ea", 250 + dx, GROUND - 6 - 10 * k, 7 + 9 * k);
    c.restore();
  }
  if (landed < 9) companion(c, who, 250, GROUND, "ia", "drag", 29 + Math.max(0, landed - 2), clock);
  else if (landed < 30) {
    companion(c, who, 250, GROUND, "se_fait_gronder", "main", 9 + (landed - 9), clock);
    for (let i = 0; i < 4; i++) { // des étoiles tournent au-dessus de sa tête
      const a = landed * 0.35 + (i * Math.PI) / 2, px = 254 + 34 * Math.cos(a), py = GROUND - 104 + 9 * Math.sin(a);
      shape(c, i % 2 ? "#ffd166" : "#9fd3e6", [[px, py - 8], [px + 3, py - 2], [px + 8, py], [px + 3, py + 2], [px, py + 8], [px - 3, py + 2], [px - 8, py], [px - 3, py - 2]]);
    }
  } else companion(c, who, 250, GROUND, "sourire2", "main", Math.min(28, 6 + (landed - 30)), clock);
}

function companion(c: Ctx, who: Drawn, x: number, y: number, name: string, state: string, frame: number, clock: number): void {
  c.save();
  c.translate(x, y);
  c.scale(0.45, 0.45);
  drawCompanion(c, who, poseFor(name, state, frame, 0, clock, isStick(who)));
  c.restore();
}

/** `y` : bas de la fusée. */
function rocket(c: Ctx, who: Drawn, x: number, y: number, aboard: boolean, fire: boolean, clock: number): void {
  c.save();
  c.translate(x, y);
  if (fire) {
    const f = 46 + 14 * Math.sin(clock * 1.7);
    shape(c, "#ff8c42", [[-22, -8], [22, -8], [0, f]]);
    shape(c, "#ffe066", [[-11, -8], [11, -8], [0, f * 0.6]]);
  }
  shape(c, "#c8453c", [[-36, -60], [-70, -4], [-32, -14]]);
  shape(c, "#c8453c", [[36, -60], [70, -4], [32, -14]]);
  slab(c, "#4a5662", -24, -16, 48, 12, 4);
  c.beginPath();
  c.moveTo(-34, -12);
  c.quadraticCurveTo(-56, -120, 0, -206);
  c.quadraticCurveTo(56, -120, 34, -12);
  c.closePath();
  c.fillStyle = "#eef1ec";
  c.fill();
  c.beginPath();
  c.moveTo(-28, -160);
  c.quadraticCurveTo(-16, -186, 0, -206);
  c.quadraticCurveTo(16, -186, 28, -160);
  c.closePath();
  c.fillStyle = "#c8453c";
  c.fill();
  disc(c, "#4a5662", 0, -98, 33);
  disc(c, "#a9dcec", 0, -98, 27);
  if (aboard) {
    c.save();
    c.beginPath();
    c.arc(0, -98, 27, 0, Math.PI * 2);
    c.clip();
    companion(c, who, 0, -38, "ia", "stand", 1, clock);
    c.restore();
  }
  c.restore();
}
