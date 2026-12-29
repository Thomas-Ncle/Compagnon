// Dessin des compagnons originaux : Boulon le robot, Pliou le renard en papier plié, Gribouille et Virgule les bonshommes bâtons.
// Pieds en (0, 0), tournés vers la droite.
import { quill } from "./battles.ts";
import type { Pose, Prop, Sketch } from "./pose.ts";

export type Ctx = CanvasRenderingContext2D;
type P = [number, number];
/** Vrai pendant la première passe des bonshommes : un liseré blanc les garde visibles sur un fond sombre. */
let halo = false;
const HALO = 7;
function edge(c: Ctx): void {
  c.strokeStyle = "#fff";
  c.lineWidth = HALO;
  c.lineJoin = "round";
  c.stroke();
}
const rad = (deg: number) => (deg * Math.PI) / 180;
export function shape(c: Ctx, fill: string, points: P[]): void {
  c.fillStyle = fill;
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  if (halo) edge(c);
  c.fill();
}
export function disc(c: Ctx, fill: string, x: number, y: number, rx: number, ry = rx): void {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (halo) edge(c);
  c.fill();
}
export function slab(c: Ctx, fill: string, x: number, y: number, w: number, h: number, r = 0): void {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
export function line(c: Ctx, color: string, width: number, points: P[]): void {
  c.strokeStyle = halo ? "#fff" : color;
  c.lineWidth = halo ? width + HALO : width;
  c.lineCap = c.lineJoin = "round";
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}
const at = ([x, y]: P, length: number, angle: number): P => [x + length * Math.sin(rad(angle)), y + length * Math.cos(rad(angle))];

type Skin = {
  back: (c: Ctx, p: Pose) => void;
  leg: (c: Ctx, hip: P, angle: number, far: boolean) => void;
  arm: (c: Ctx, shoulder: P, angle: number, far: boolean) => P;
  body: (c: Ctx, p: Pose) => void;
  head: (c: Ctx, p: Pose) => void;
  snack: (c: Ctx, at: P) => void;
};

const COPPER = "#d9804a", COPPER_DARK = "#a9552b", STEEL = "#5b6b7a", STEEL_DARK = "#3e4a57", SCREEN = "#1d2b33", GLOW = "#b8f26b";
const robot: Skin = {
  back: () => {},
  leg(c, hip, angle, far) {
    const foot = at(hip, 34, angle);
    line(c, far ? STEEL_DARK : STEEL, 11, [hip, foot]);
    slab(c, far ? COPPER_DARK : COPPER, foot[0] - 13, foot[1] - 7, 34, 15, 7);
  },
  arm(c, shoulder, angle, far) {
    const elbow = at(shoulder, 38, angle - 10), hand = at(elbow, 38, angle + 10);
    line(c, far ? STEEL_DARK : STEEL, 10, [shoulder, elbow, hand]);
    disc(c, far ? COPPER_DARK : COPPER, elbow[0], elbow[1], 7);
    line(c, far ? COPPER_DARK : COPPER, 7, [at(hand, 12, angle - 35), hand, at(hand, 12, angle + 35)]);
    return at(hand, 8, angle);
  },
  body(c, p) {
    slab(c, COPPER_DARK, -36, -104, 72, 68, 20);
    slab(c, COPPER, -36, -104, 66, 64, 19);
    slab(c, "#f3e3c8", -8, -88, 32, 32, 8);
    // Aiguille de pression : elle suit son humeur.
    line(c, "#c9b48f", 3, [[-2, -64], [18, -64]]);
    line(c, "#b3402a", 3, [[8, -65], at([8, -65], 14, 180 - 55 * p.mouth)]);
    for (const x of [-27, -18]) disc(c, COPPER_DARK, x, -48, 2.6);
  },
  head(c, p) {
    line(c, STEEL, 4, [[-4, -170], [-10 - p.tail * 0.3, -186], [-3 - p.tail * 0.6, -197]]);
    disc(c, p.eyes === "sad" ? "#7fa7e8" : p.eyes === "wide" ? "#ffb13d" : GLOW, -3 - p.tail * 0.6, -198, 7);
    slab(c, COPPER_DARK, -52, -172, 104, 72, 26);
    slab(c, COPPER, -52, -172, 98, 68, 25);
    shape(c, STEEL, [0, 1, 2, 3, 4, 5].map((i): P => [-48 + 13 * Math.cos((i * Math.PI) / 3), -136 + 13 * Math.sin((i * Math.PI) / 3)]));
    disc(c, STEEL_DARK, -48, -136, 5);
    slab(c, SCREEN, -26, -160, 70, 48, 14);
    const y = -140;
    for (const x of [-7, 25]) {
      if (p.eyes === "shut") line(c, GLOW, 4, [[x - 6, y], [x + 6, y]]);
      else if (p.eyes === "happy") line(c, GLOW, 4, [[x - 7, y + 3], [x, y - 5], [x + 7, y + 3]]);
      else if (p.eyes === "sad") { slab(c, GLOW, x - 5, y - 3, 10, 9, 3); line(c, SCREEN, 5, [[x - 8, x < 0 ? y - 1 : y - 7], [x + 8, x < 0 ? y - 7 : y - 1]]); }
      else slab(c, GLOW, x - 5, p.eyes === "wide" ? y - 9 : y - 7, 10, p.eyes === "wide" ? 18 : 14, 4);
    }
    if (p.talk > 0.15) slab(c, GLOW, 1, -126, 16, 3 + 8 * p.talk, 3);
    else line(c, GLOW, 3, [[0, -122 - 3 * p.mouth], [9, -122 + 3 * p.mouth], [18, -122 - 3 * p.mouth]]);
  },
  snack(c, [x, y]) { // une pile
    slab(c, "#3aa76d", x - 9, y - 26, 18, 32, 4);
    slab(c, "#f3e3c8", x - 9, y - 26, 18, 9, 4);
    slab(c, STEEL, x - 4, y - 31, 8, 6, 2);
  },
};

const RUST = "#e2632f", RUST_LIGHT = "#f58a4b", RUST_DARK = "#b9451e", PAPER = "#fff6e9", PAPER_DARK = "#e6d5bf", INK = "#3a2b3f";
const fox: Skin = {
  back(c, p) {
    c.save();
    c.translate(-20, -48);
    c.rotate(rad(-p.tail));
    shape(c, RUST_DARK, [[4, 8], [-40, 2], [-62, -44]]);
    shape(c, RUST, [[4, 8], [4, -8], [-62, -44]]);
    shape(c, PAPER, [[-62, -44], [-40, 2], [-88, -84]]);
    shape(c, PAPER_DARK, [[-62, -44], [-34, -29], [-88, -84]]);
    c.restore();
  },
  leg(c, hip, angle, far) {
    const foot = at(hip, 38, angle);
    shape(c, far ? RUST_DARK : RUST, [[hip[0] - 13, hip[1] - 4], [hip[0] + 11, hip[1] - 4], [foot[0] + 5, foot[1] - 6], [foot[0] - 7, foot[1] - 6]]);
    shape(c, far ? "#2a1f2e" : INK, [[foot[0] - 9, foot[1] - 12], [foot[0] + 6, foot[1] - 12], [foot[0] + 22, foot[1] + 4], [foot[0] - 9, foot[1] + 4]]);
  },
  arm(c, shoulder, angle, far) {
    const wrist = at(shoulder, 52, angle), hand = at(shoulder, 82, angle), side = (from: P, w: number): P => at(from, w, angle + 90);
    shape(c, far ? RUST_DARK : RUST_LIGHT, [side(shoulder, 10), side(shoulder, -10), side(wrist, -6), side(wrist, 6)]);
    shape(c, far ? "#2a1f2e" : INK, [side(wrist, 8), side(wrist, -8), hand]);
    return hand;
  },
  body(c) {
    shape(c, RUST, [[-34, -34], [-20, -108], [20, -108], [32, -34]]);
    shape(c, RUST_DARK, [[-34, -34], [-20, -108], [-6, -60]]);
    shape(c, PAPER, [[20, -108], [-4, -84], [12, -40], [32, -34]]);
    shape(c, PAPER_DARK, [[-4, -84], [12, -40], [22, -76]]);
  },
  head(c, p) {
    shape(c, RUST_DARK, [[-44, -140], [-40, -204], [-10, -160]]);
    shape(c, INK, [[-38, -158], [-37, -190], [-20, -160]]);
    shape(c, RUST, [[8, -162], [30, -204], [40, -146]]);
    shape(c, INK, [[17, -164], [29, -190], [33, -156]]);
    shape(c, RUST, [[-48, -142], [-14, -164], [34, -160], [48, -134], [6, -96]]);
    shape(c, RUST_LIGHT, [[-14, -164], [34, -160], [14, -128]]);
    shape(c, RUST_DARK, [[-48, -142], [-14, -164], [-8, -126]]);
    shape(c, PAPER, [[-48, -142], [-8, -126], [6, -96], [-30, -110]]);
    shape(c, PAPER, [[14, -128], [48, -134], [66, -112], [6, -96]]);
    shape(c, PAPER_DARK, [[6, -96], [66, -112], [30, -100 + 10 * p.talk]]);
    shape(c, INK, [[56, -122], [70, -114], [58, -108]]);
    for (const [x, y] of [[-12, -134], [26, -138]] as P[]) {
      if (p.eyes === "shut") line(c, INK, 4, [[x - 7, y], [x + 6, y + 2]]);
      else if (p.eyes === "happy") line(c, INK, 4, [[x - 7, y + 3], [x, y - 5], [x + 7, y + 3]]);
      else if (p.eyes === "sad") { shape(c, INK, [[x - 6, y], [x + 6, y], [x, y + 9]]); line(c, INK, 3, [[x - 8, x < 0 ? y - 4 : y - 10], [x + 8, x < 0 ? y - 10 : y - 4]]); }
      else { const k = p.eyes === "wide" ? 1.35 : 1; shape(c, INK, [[x, y - 9 * k], [x + 6 * k, y], [x, y + 9 * k], [x - 6 * k, y]]); shape(c, "#fff", [[x, y - 5], [x + 3, y - 2], [x, y]]); }
    }
    if (p.talk > 0.15) shape(c, "#8c2f3b", [[20, -108], [46, -112], [30, -103 + 9 * p.talk]]);
    else line(c, INK, 2.5, [[18, -106 - 3 * p.mouth], [32, -106 + 2 * p.mouth], [46, -112 - 2 * p.mouth]]);
  },
  snack(c, [x, y]) { // une pomme pliée
    shape(c, "#c8323c", [[x - 14, y - 16], [x, y - 22], [x + 14, y - 16], [x + 10, y + 4], [x - 10, y + 4]]);
    shape(c, "#e8606a", [[x, y - 22], [x + 14, y - 16], [x + 2, y - 6]]);
    shape(c, "#4d9a55", [[x, y - 22], [x + 12, y - 34], [x + 4, y - 20]]);
  },
};
/** Un bonhomme bâton : `ink` pour le trait, `far` pour les membres du fond, `accent` pour l'écharpe ou la jupe. */
function stick(ink: string, far: string, accent: string, girl: boolean): Skin {
  const eye = (c: Ctx, x: number, y: number, p: Pose) => {
    if (p.eyes === "shut") line(c, ink, 4, [[x - 5, y], [x + 5, y]]);
    else if (p.eyes === "happy") line(c, ink, 4, [[x - 6, y + 3], [x, y - 4], [x + 6, y + 3]]);
    else if (p.eyes === "sad") { disc(c, ink, x, y + 2, 4); line(c, ink, 3, [[x - 7, x < 8 ? y - 5 : y - 11], [x + 7, x < 8 ? y - 11 : y - 5]]); }
    else disc(c, ink, x, y, p.eyes === "wide" ? 5.5 : 4, p.eyes === "wide" ? 8 : 6);
  };
  return {
    back(c, p) {
      if (!girl) return;
      line(c, far, 11, [[-22, -160], [-44 - p.tail * 0.3, -158], [-56 - p.tail * 0.8, -132 + Math.abs(p.tail) * 0.4]]);
    },
    leg(c, hip, angle, isFar) {
      const start: P = [hip[0] / 3, -56], knee = at(start, 28, angle + 12), foot = at(knee, 28, angle - 10);
      line(c, isFar ? far : ink, 10, [start, knee, foot, [foot[0] + 11, foot[1] + 1]]);
    },
    arm(c, shoulder, angle, isFar) {
      const start: P = [shoulder[0] / 6, -98], elbow = at(start, 42, angle - 12), hand = at(elbow, 42, angle + 12);
      line(c, isFar ? far : ink, 9, [start, elbow, hand]);
      return hand;
    },
    body(c, p) {
      line(c, ink, 11, [[0, -108], [0, -56]]);
      if (girl) shape(c, accent, [[-7, -80], [7, -80], [25, -45], [-25, -45]]);
      else { // écharpe
        line(c, accent, 11, [[-9, -107], [10, -105]]);
        line(c, accent, 9, [[-7, -105], [-24 - p.tail * 0.5, -99], [-36 - p.tail, -88 + p.tail * 0.3]]);
      }
    },
    head(c, p) {
      disc(c, ink, 2, -146, 37);
      if (!halo) disc(c, "#fffdf6", 3, -146, 29);
      if (girl) {
        shape(c, ink, [[-30, -164], [-8, -183], [26, -178], [34, -160], [10, -166]]);
        disc(c, accent, -26, -165, 8);
      } else for (const [x, y] of [[-16, -192], [2, -199], [17, -191]] as P[]) line(c, ink, 7, [[x * 0.6, -176], [x, y]]);
      if (halo) return;
      eye(c, -2, -146, p);
      eye(c, 19, -146, p);
      if (p.talk > 0.15) disc(c, accent, 9, -129, 6, 2 + 5 * p.talk);
      else line(c, ink, 3, [[1, -129 - 3 * p.mouth], [9, -129 + 3 * p.mouth], [17, -129 - 3 * p.mouth]]);
    },
    snack(c, [x, y]) { // un cornet
      shape(c, "#d99a4e", [[x - 9, y - 12], [x + 9, y - 12], [x, y + 14]]);
      disc(c, girl ? "#f6b8d0" : "#a8dcc5", x, y - 18, 12);
    },
  };
}
const SKINS = {
  robot, renard: fox,
  gribouille: stick("#22447e", "#5b7db5", "#f0b429", false),
  virgule: stick("#7a2d63", "#b0709b", "#2bb3a3", true),
};
export type Drawn = keyof typeof SKINS;
export const SIGN_TEXT = 16; // élément où l'appelant écrit le texte du panneau

const has = (p: Pose, prop: Prop) => p.props.includes(prop);

function extras(c: Ctx, skin: Skin, p: Pose, hand: P): void {
  if (has(p, "snack")) skin.snack(c, hand);
  if (has(p, "mic")) { line(c, "#2d2d35", 7, [[hand[0], hand[1] + 14], hand]); disc(c, "#9aa4ae", hand[0], hand[1] - 5, 9); }
  if (has(p, "accordion")) {
    const open = 26 + 14 * Math.sin((p.t * Math.PI) / 5);
    for (let i = 0; i < 5; i++) shape(c, i % 2 ? "#f0c869" : "#cf4a4a", [[14 + (i * open) / 5, -96], [14 + ((i + 1) * open) / 5, -92], [14 + ((i + 1) * open) / 5, -54], [14 + (i * open) / 5, -50]]);
    slab(c, "#6b2737", 4, -100, 12, 54, 4);
    slab(c, "#6b2737", 14 + open, -100, 12, 54, 4);
  }
  if (has(p, "balls")) for (let i = 0; i < 3; i++) {
    const k = ((p.t / 24 + i / 3) % 1) * Math.PI * 2;
    disc(c, ["#e8505b", "#3fa7d6", "#f2c14e"][i]!, 46 + 40 * Math.cos(k), -150 - 62 * Math.sin(k), 11);
  }
  if (has(p, "quill")) quill(c, hand, p.arms[0] + 34, "#ffc94d");
  if (has(p, "shield")) { // un croissant de lune
    c.save();
    c.translate(hand[0] + 6, hand[1]);
    c.beginPath();
    c.arc(-14, 0, 38, -1.25, 1.25);
    c.quadraticCurveTo(12, 0, -14 + 38 * Math.cos(-1.25), 38 * Math.sin(-1.25));
    c.closePath();
    c.fillStyle = "#cfe6ff";
    c.fill();
    c.strokeStyle = "#6f9fd8";
    c.lineWidth = 4;
    c.stroke();
    c.restore();
  }
  if (has(p, "helmet")) { // une bulle de verre
    c.beginPath();
    c.ellipse(2, -148, 66, 62, 0, 0, Math.PI * 2);
    c.fillStyle = "#bfe8ff38";
    c.fill();
    c.strokeStyle = "#8fc3e0";
    c.lineWidth = 4;
    c.stroke();
    line(c, "#ffffffb0", 6, [[-38, -178], [-24, -194], [-6, -202]]);
  }
  if (has(p, "pencil")) { line(c, "#f0b429", 8, [[hand[0] - 12, hand[1] - 16], [hand[0] + 6, hand[1] + 6]]); line(c, "#3a2b3f", 5, [[hand[0] + 8, hand[1] + 8], [hand[0] + 11, hand[1] + 12]]); }
  if (has(p, "ribbon")) line(c, "#e04f86", 6, Array.from({ length: 16 }, (_, i): P => [hand[0] + i * 7, hand[1] - 4 + 14 * Math.sin(i / 2 - p.t / 2)]));
}

const ring = (x: number, y: number, rx: number, ry: number, n = 18): P[] => Array.from({ length: n + 1 }, (_, i) => [x + rx * Math.cos((i / n) * Math.PI * 2), y + ry * Math.sin((i / n) * Math.PI * 2)]);
/** Traits de chaque dessin, dans l'ordre où ils sont tracés ; `y` suit le personnage pour ce qu'il emporte. */
const SKETCHES: Record<Sketch, (p: Pose) => P[][]> = {
  skate: (p) => [[[-52 + p.x, -12 + p.y], [-38 + p.x, -5 + p.y], [44 + p.x, -5 + p.y], [58 + p.x, -12 + p.y]], ring(-26 + p.x, 3 + p.y, 6, 6, 8), ring(32 + p.x, 3 + p.y, 6, 6, 8)],
  trampoline: (p) => { const dip = p.y > -34 ? 10 : 0; return [[[-68, -26], [0, -26 + dip], [68, -26]], [[-60, -26], [-66, 4]], [[60, -26], [66, 4]], [[-28, -24], [-30, 4]], [[28, -24], [30, 4]]]; },
  rope: (p) => { const k = Math.cos((p.t * Math.PI) / 6); return [Array.from({ length: 13 }, (_, i): P => { const a = (i / 12) * Math.PI; return [-72 * Math.cos(a), -72 + p.y / 2 - (k > 0 ? 150 : 74) * -Math.abs(k) * Math.sin(a) * (k > 0 ? -1 : 1)]; })]; },
  drum: () => [ring(66, -52, 34, 9), [[32, -52], [36, 0], [96, 0], [100, -52]], [[34, -34], [50, -2], [66, -40], [82, -2], [98, -34]]],
  flower: (p) => [[[86, 0], [84 + 3 * Math.sin(p.t / 9), -40], [88 + 5 * Math.sin(p.t / 9), -70]], ...[0, 1, 2, 3, 4].map((i) => ring(88 + 5 * Math.sin(p.t / 9) + 13 * Math.cos(i * 1.257), -84 + 13 * Math.sin(i * 1.257), 9, 9, 8)), [[84, -34], [102, -46], [86, -26]]],
  cloud: (p) => [[[-52, -222], [-66, -238], [-46, -256], [-24, -268], [4, -262], [26, -272], [50, -256], [62, -236], [48, -222], [-52, -222]],
    ...(p.t < 26 ? [] : [-36, -12, 14, 38].map((x, i): P[] => { const y = -212 + ((p.t * 7 + i * 47) % 200); return [[x, y], [x - 3, y + 12]]; }))],
  spiral: () => [Array.from({ length: 40 }, (_, i): P => [92 + i * 0.95 * Math.cos(i / 3.2), -110 + i * 0.95 * Math.sin(i / 3.2)])],
};
/** Trace la part `done` du dessin, au crayon. */
function sketch(c: Ctx, p: Pose): void {
  if (!p.sketch) return;
  const strokes = SKETCHES[p.sketch.kind](p), total = strokes.reduce((n, s) => n + s.length, 0);
  let left = Math.ceil(total * Math.min(1, p.sketch.done));
  c.save();
  c.globalAlpha *= Math.min(1, p.fade ?? 1);
  for (const s of strokes) {
    const part = s.slice(0, left);
    if (part.length > 1) { line(c, "#fff", 10, part); line(c, "#e2574c", 5, part); }
    left -= part.length;
  }
  c.restore();
}

function floating(c: Ctx, p: Pose): void {
  if (has(p, "tears")) for (let i = 0; i < 3; i++) { const k = (p.t / 16 + i / 3) % 1; disc(c, "#5fb4ef", -14 + 26 * i, -128 + 118 * k, 4, 6); }
  if (has(p, "notes")) for (let i = 0; i < 2; i++) {
    const k = (p.t / 34 + i / 2) % 1, x = (i ? 74 : -78) + 8 * Math.sin(k * 9), y = -120 - 70 * k;
    c.save();
    c.globalAlpha *= 1 - k;
    line(c, "#f2c14e", 4, [[x + 6, y], [x + 6, y - 24], [x + 16, y - 20]]);
    disc(c, "#f2c14e", x, y, 7, 5);
    c.restore();
  }
}

export const isStick = (who: Drawn): boolean => who === "gribouille" || who === "virgule";

export function drawCompanion(c: Ctx, who: Drawn, p: Pose): void {
  if (isStick(who)) {
    sketch(c, p);
    halo = true;
    try { figure(c, SKINS[who], p); } finally { halo = false; }
  }
  figure(c, SKINS[who], p);
}

function figure(c: Ctx, skin: Skin, p: Pose): void {
  c.save();
  c.translate(p.x, p.y);
  c.scale(p.turn < 0 ? Math.min(p.turn, -0.12) : Math.max(p.turn, 0.12), 1);
  c.scale(p.zoom * (2 - p.squash), p.zoom * p.squash);
  if (p.lie) { // couché sur le côté, la tête vers l'avant
    c.translate(-70 * p.lie, -34 * p.lie);
    c.rotate(rad(84 * p.lie));
  }
  c.save();
  c.translate(0, -60);
  c.rotate(rad(p.tilt));
  c.translate(0, 60);
  skin.back(c, p);
  skin.arm(c, [-20, -94], p.arms[1], true);
  skin.leg(c, [-14, -42], p.legs[1], true);
  skin.leg(c, [14, -42], p.legs[0], false);
  skin.body(c, p);
  c.save();
  c.translate(0, -104);
  c.rotate(rad(p.head));
  c.translate(0, 104);
  skin.head(c, p);
  c.restore();
  const hand = skin.arm(c, [18, -92], p.arms[0], false);
  if (!halo) extras(c, skin, p, hand);
  c.restore();
  if (!halo) floating(c, p);
  c.restore();
  if (halo) return;
  if (has(p, "zzz")) for (let i = 0; i < 3; i++) {
    const k = (p.t / 60 + i / 3) % 1, s = 8 + 9 * k, x = 112 + 34 * k, y = -80 - 90 * k;
    c.save();
    c.globalAlpha *= 1 - k;
    line(c, "#8fa3d9", 4, [[x, y - s], [x + s, y - s], [x, y], [x + s, y]]);
    c.restore();
  }
}
