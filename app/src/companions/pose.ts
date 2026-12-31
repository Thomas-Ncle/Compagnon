// Gestuelle des compagnons dessinés par le code : une pose par état et par image. Aucune dépendance au DOM.
import { quillPose, skyPose } from "./battles.ts";
import { duelPose } from "./duel.ts";
import { ANIMS } from "../core/anims.ts";
import { CLIPS, type State } from "../core/compagnon.ts";

export type Eyes = "open" | "shut" | "happy" | "sad" | "wide";
export type Sketch = "skate" | "trampoline" | "rope" | "drum" | "flower" | "cloud" | "spiral";
export type Prop = "pencil" | "quill" | "shield" | "helmet" | "snack" | "mic" | "accordion" | "balls" | "sign" | "ribbon" | "tears" | "notes" | "zzz";
/** Angles en degrés ; bras : 0 le long du corps, 90 devant, 180 en l'air. Longueurs dans le repère du dessin (200 de haut). */
export type Pose = {
  x: number; y: number; tilt: number; turn: number; zoom: number; squash: number;
  legs: [number, number]; arms: [number, number]; head: number;
  eyes: Eyes; mouth: number; // de -1, triste, à 1, sourire
  talk: number; tail: number; lie: number; props: Prop[]; t: number;
  /** Dessin que les bonshommes tracent au crayon : quoi, et quelle part est déjà tracée (de 0 à 1). */
  sketch?: { kind: Sketch; done: number };
  /** Le dessin s'efface à la fin. */
  fade?: number;
};

const TURN = Math.PI * 2;
const wave = (t: number, period: number) => Math.sin((t * TURN) / period);
const mix = (a: number, b: number, k: number) => a + (b - a) * Math.max(0, Math.min(1, k));
const rest = (t: number): Pose => ({
  x: 0, y: 0, tilt: 0, turn: 1, zoom: 1, squash: 1 + 0.012 * wave(t, 19), legs: [0, 0], arms: [8, -8], head: 0,
  eyes: "open", mouth: 0.4, talk: 0, tail: 6 * wave(t, 19), lie: 0, props: [], t,
});
const stride = (t: number, period: number, legs: number, arms: number): Partial<Pose> => {
  const s = wave(t, period);
  return { legs: [legs * s, -legs * s], arms: [-arms * s, arms * s], y: -6 * Math.abs(s), tail: 14 * s };
};
const HANG: Partial<Pose> = { arms: [176, 184], eyes: "wide", mouth: 0 };

const STATES: Record<State, (f: number, clock: number) => Partial<Pose>> = {
  stand: (f, clock) => ({ eyes: clock % 57 < 2 ? "shut" : "open" }),
  walk: (f) => stride(f, 12, 26, 24),
  run: (f) => ({ ...stride(f, 11, 48, 58), tilt: 11, mouth: 0.8, y: -12 * Math.abs(wave(f, 11)) }),
  climb: (f) => ({ ...stride(f, 8, 40, 0), squash: 0.88, tilt: 16, arms: [80 + 30 * wave(f, 8), 80 - 30 * wave(f, 8)] }),
  drag: (f, clock) => f >= 29
    ? { squash: mix(0.55, 1, (f - 29) / 7), eyes: f < 34 ? "shut" : "open", arms: [60, -60], mouth: -0.4 }
    : { arms: [140 + 14 * wave(clock, 7), 220 + 14 * wave(clock, 9)], legs: [22 * wave(clock, 8), 22 * wave(clock, 11)], eyes: "wide", mouth: -0.6, tilt: 5 * wave(clock, 13), tail: 25 * wave(clock, 8) },
  sleep: (f, clock) => {
    const down = f >= 120 ? 1 - (f - 119) / 8 : Math.min(1, f / 26);
    return { lie: down, eyes: f > 8 && f < 121 ? "shut" : "open", mouth: 0.2, squash: 1 + 0.035 * wave(clock, 30), props: f > 40 && f < 118 ? ["zzz"] : [] };
  },
  sadwalk: (f) => ({ ...stride(f, 16, 15, 5), head: 14, eyes: "sad", mouth: -0.8, tail: -20 }),
  jump: (f) => f < 14 ? { squash: mix(1, 0.72, f / 11), arms: [-30, -40], eyes: "wide" }
    : f < 23 ? { squash: 1.06, arms: [176, 184], legs: [-20, 20], eyes: "wide" }
      : f < 59 ? { ...HANG, legs: [16 * wave(f, 9), 16 * wave(f, 9)], mouth: 0.8 } : { squash: mix(0.8, 1, (f - 58) / 4) },
  climbScreen: (f, clock) => f < 7 ? { squash: mix(1, 0.8, f / 6), arms: [90, 90] }
    : f < 16 ? { arms: [150 + 28 * wave(f, 8), 150 - 28 * wave(f, 8)], legs: [24 * wave(f, 8), -24 * wave(f, 8)], zoom: 1.08 }
      : f < 27 ? { arms: [165, 195], eyes: "wide", mouth: -0.5, zoom: 1.08, legs: [6 * wave(clock, 4), -6 * wave(clock, 4)] }
        : { squash: mix(0.6, 1, (f - 27) / 8), eyes: f < 32 ? "shut" : "open" },
  catchWindow: (f) => {
    if (f < 10) return { squash: mix(1, 0.7, f / 8), arms: [-30, -40] };
    const pulled = (f >= 33 ? 13 : 0) + (f >= 39 ? 29 : 0) + (f >= 44 ? 14 : 0);
    if (f < 49) return { ...HANG, y: f < 15 ? mix(0, -235, (f - 9) / 6) : -235 + pulled, legs: [18 * wave(f, 7), 18 * wave(f, 7)], mouth: 0.8 };
    return f < 55 ? { ...HANG, y: mix(-179, 0, ((f - 48) / 6) ** 2) } : { squash: mix(0.6, 1, (f - 54) / 6), eyes: "shut" };
  },
  eatmouse: (f, clock) => f < 6 ? { squash: 0.78, arms: [-30, -30] }
    : f < 16 ? { arms: [170, 180], squash: 1.05, eyes: "wide", talk: 1 }
      : f < 86 ? { arms: [118, 112], talk: clock % 4 < 2 ? 1 : 0.2, eyes: "happy" } : { arms: [mix(110, 20, (f - 86) / 6), 60], mouth: 1 },
  toilet: (f) => f <= 7 ? { ...stride(f, 7, 34, 0), arms: [30, 34], eyes: "wide", mouth: -0.3 } : {},
};

type Move = (f: number, total: number) => Partial<Pose>;
const beat = (f: number, period: number) => Math.abs(wave(f, period * 2));
const MOVES: Record<string, Move> = {
  assis_debout: (f) => ({ squash: 1 + 0.07 * beat(f, 47), arms: [172 * beat(f, 47), 188 * beat(f, 47)], eyes: beat(f, 47) > 0.6 ? "shut" : "open", talk: beat(f, 47) > 0.7 ? 0.8 : 0 }),
  sourire: (f) => ({ arms: [8, 150 + 24 * wave(f, 8)], eyes: "happy", mouth: 1, tilt: 4 }),
  sourire2: (f) => ({ y: -16 * beat(f, 8), eyes: "happy", mouth: 1, head: 8 * wave(f, 16) }),
  attends: (f) => ({ legs: [f % 6 < 3 ? 12 : 0, 0], arms: [40, 44], head: 9 * wave(f, 68), eyes: f % 40 < 2 ? "shut" : "open", mouth: -0.2 }),
  gratte_fesses: (f) => ({ tilt: 6 * wave(f, 4), arms: [100 + 26 * wave(f, 4), -100 - 26 * wave(f, 4)], eyes: "shut", tail: 40 * wave(f, 4) }),
  lechelavitre: (f) => ({ zoom: 1.22, arms: [130, 230], head: 12 * wave(f, 20), eyes: "happy", talk: beat(f, 5) }),
  main_vitre: (f) => ({ zoom: 1.2, arms: [20, 120 + (f % 12 < 6 ? 22 * wave(f, 3) : 0)], eyes: "wide" }),
  colle_vitre: (f, n) => ({ zoom: 1.32, y: mix(0, 26, (f - 40) / 30), arms: [145, 215], eyes: f % 30 < 3 ? "shut" : "wide", mouth: f > n / 2 ? 0.9 : 0 }),
  solo_de_guitare: (f) => ({ props: ["accordion", "notes"], arms: [62 + 16 * wave(f, 10), 62 - 16 * wave(f, 10)], tilt: 7 * wave(f, 20), eyes: "happy", mouth: 1 }),
  danse_vahinee: (f) => ({ props: ["ribbon"], turn: Math.cos((f * TURN) / 32), arms: [110 + 40 * wave(f, 16), 60], y: -8 * beat(f, 8), eyes: "happy", mouth: 1 }),
  chante_rap: (f) => ({ props: ["mic", "notes"], arms: [112, 90 + 60 * wave(f, 12)], y: -7 * beat(f, 6), head: 6 * wave(f, 12), talk: beat(f, 3), eyes: f % 24 < 12 ? "shut" : "open" }),
  balltrap: (f) => ({ props: ["balls"], arms: [88 + 22 * wave(f, 8), 88 - 22 * wave(f, 8)], head: -10, eyes: "wide" }),
  pompom: (f) => ({ arms: [172 * beat(f, 12), -172 * beat(f, 12)], legs: [26 * beat(f, 12), -26 * beat(f, 12)], y: -26 * beat(f, 6), eyes: "happy", mouth: 1, turn: f % 96 > 72 ? Math.cos(((f - 72) * TURN) / 24) : 1 }),
  tecktonique: (f) => {
    const step = Math.floor(f / 6) % 8, a = [0, 90, 180, 90, 45, 135, 90, 0][step]!, b = [90, 0, 90, 180, 135, 45, 90, 180][step]!;
    return { arms: [a, b], legs: step % 2 ? [22, -8] : [-8, 22], tilt: step % 4 < 2 ? 5 : -5, y: -10 * beat(f, 6), eyes: f % 48 < 8 ? "happy" : "open", mouth: 0.8, props: ["notes"] };
  },
  ris_content: (f) => ({ y: -7 * beat(f, 4), arms: [50, 52], head: -9, eyes: "happy", talk: beat(f, 4), mouth: 1 }),
  danse_content: (f) => ({ y: -14 * beat(f, 8), tilt: 9 * wave(f, 16), arms: [120 + 40 * wave(f, 16), 120 - 40 * wave(f, 16)], legs: [16 * wave(f, 16), 16 * wave(f, 16)], eyes: "happy", mouth: 1 }),
  danse_content2: (f) => ({ turn: Math.cos((f * TURN) / 42), y: -12 * beat(f, 7), arms: [90, -90], eyes: "happy", mouth: 1, legs: [20 * wave(f, 14), -20 * wave(f, 14)] }),
  mange_une_friandise: (f, n) => ({ props: f < n * 0.75 ? ["snack"] : [], arms: [f < 14 ? mix(8, 112, f / 12) : 112, 100], talk: f > 14 && f < n * 0.75 ? beat(f, 3) : 0, eyes: f > n * 0.75 ? "happy" : "wide", mouth: 1 }),
  mange_une_friandise2: (f, n) => ({ props: f < n * 0.8 ? ["snack"] : [], arms: [112 + 8 * wave(f, 10), 40], talk: f > 14 && f < n * 0.8 ? beat(f, 4) : 0, y: f > n * 0.8 ? -14 * beat(f, 6) : 0, eyes: "happy", mouth: 1 }),
  se_fait_gronder: (f) => ({ head: 16, squash: 0.93, arms: [28, 32], eyes: "sad", mouth: -1, legs: [4 * wave(f, 9), 0], tail: -28 }),
  boude_pleure: (f) => ({ squash: 0.86, head: 18, eyes: f % 34 < 8 ? "shut" : "sad", mouth: -1, props: ["tears"], y: 2 * wave(f, 5), arms: [60, 64], tail: -30 }),
  duel_vaisseaux: (f) => ({ ...skyPose(f), props: ["helmet"] }),
  duel_plumes: (f) => ({ ...quillPose(f), props: ["quill"] }),
  duel_cometes: (f) => ({ ...duelPose(f), props: ["shield", "helmet"] }),
  panneau: (f) => ({ props: ["sign"], arms: [170, 190], eyes: "happy", mouth: 1, head: 4 * wave(f, 28) }),
};

/** Un tour complet entre les images `from` et `to`, puis retour à zéro. */
const flip = (f: number, from: number, to: number, turns = 1) => (f < from || f >= to ? 0 : ((f - from) / (to - from)) * 360 * turns);
/** Un saut en cloche entre deux images. */
const hop = (f: number, from: number, to: number, height: number) => (f < from || f > to ? 0 : -height * Math.sin(((f - from) / (to - from)) * Math.PI));
const TRACE = 20; // images passées à dessiner avant de s'en servir
const trace = (f: number, kind: Sketch): Partial<Pose> => ({ props: ["pencil"], arms: [75 + 35 * wave(f, 5), -14], sketch: { kind, done: f / TRACE }, head: 6, eyes: "open" });

/** Les bonshommes bâtons : acrobaties, et dessins qui servent aussitôt tracés. */
const STICK_MOVES: Record<string, Move> = {
  sourire2: (f) => ({ y: hop(f, 8, 22, 90), tilt: -flip(f, 8, 22), arms: [120, 120], legs: f > 8 && f < 22 ? [45, 60] : [0, 0], squash: f > 4 && f <= 8 ? 0.8 : 1, eyes: "happy", mouth: 1 }),
  attends: (f) => f < 60 ? { ...trace(f / 3, "flower") } : { sketch: { kind: "flower", done: 1 }, arms: [30, 20], head: 10 + 4 * wave(f, 30), eyes: f % 40 < 2 ? "shut" : "happy", mouth: 0.8 },
  gratte_fesses: (f) => ({ y: hop(f, 10, 28, 70), tilt: flip(f, 10, 28), legs: [50 * wave(f, 9), -50 * wave(f, 9)], arms: [178, 182], eyes: "wide", mouth: 0.8 }),
  lechelavitre: (f) => ({ zoom: 1.2, ...trace(f / 2, "spiral"), mouth: 1 }),
  solo_de_guitare: (f) => f < 9 ? trace(f * 2.3, "drum") : { sketch: { kind: "drum", done: 1 }, props: ["notes"], arms: [70 + 28 * wave(f, 4), 70 - 28 * wave(f, 4)], y: -5 * beat(f, 4), head: 7 * wave(f, 8), eyes: "happy", mouth: 1 },
  danse_vahinee: (f) => {
    if (f < TRACE) return trace(f, "skate");
    const k = f - TRACE, lift = hop(f, 58, 74, 95);
    return { sketch: { kind: "skate", done: 1 }, x: 85 * wave(k, 54), y: lift, tilt: 9 * wave(k + 13, 54) + flip(f, 58, 74), squash: 0.94, arms: [95, -95], legs: [16, -16], eyes: lift ? "wide" : "happy", mouth: 1 };
  },
  balltrap: (f) => { // enchaînement de boxe et coup de pied sauté contre personne
    const step = Math.floor(f / 7) % 5, k = Math.sin(((f % 7) / 7) * Math.PI);
    return step === 4 ? { y: -46 * k, legs: [96 * k, -30 * k], arms: [40, -60], tilt: -14 * k, eyes: "wide", talk: 0.8 }
      : { arms: step % 2 ? [40, 40 + 52 * k] : [40 + 52 * k, 40], x: 9 * k, legs: [22, -22], squash: 0.93, tilt: 7 * k, mouth: 0 };
  },
  pompom: (f) => f < TRACE ? trace(f, "rope") : { sketch: { kind: "rope", done: 1 }, arms: [58, -58], y: -34 * beat(f, 6), legs: f % 72 > 36 ? [18, -18] : [0, 0], turn: f % 72 > 60 ? Math.cos(((f - 60) * TURN) / 12) : 1, eyes: "happy", mouth: 1 },
  tecktonique: (f) => {
    const part = Math.floor(f / 36) % 4, k = f % 36, s = wave(f, 12);
    if (part === 0) return { x: 26 * wave(f, 24), y: -9 * beat(f, 6), legs: [34 * s, -34 * s], arms: [90 + 50 * s, 90 - 50 * s], eyes: "happy", mouth: 1, props: ["notes"] };
    if (part === 1) { // en équilibre sur les mains
      const up = Math.min(1, k / 7, (35 - k) / 7);
      return { tilt: 180 * up, y: -62 * up, arms: [mix(20, 172, up), mix(-20, 188, up)], legs: [38 * s * up, -38 * s * up], eyes: "wide", mouth: 1 };
    }
    if (part === 2) return { turn: Math.cos((k * TURN) / 12), arms: [90, -90], legs: [12, -12], squash: 0.95, eyes: "shut", mouth: 1, props: ["notes"] };
    return { y: hop(k, 6, 26, 105), tilt: flip(k, 6, 26, k > 40 ? 2 : 1), arms: [130, 130], legs: k > 6 && k < 26 ? [55, 70] : [20, -20], eyes: "wide", mouth: 1 };
  },
  danse_content: (f) => ({ x: 60 * wave(f, 62), tilt: flip(f, 8, 28) - flip(f, 32, 52), y: -30 * beat(f, 10), arms: [176, 184], legs: [32, -32], eyes: "happy", mouth: 1 }), // roue
  danse_content2: (f) => {
    if (f < TRACE) return trace(f, "trampoline");
    const k = (f - TRACE) % 20, round = Math.floor((f - TRACE) / 20);
    return { sketch: { kind: "trampoline", done: 1 }, y: -26 + hop(k, 0, 20, 100 + 12 * round), tilt: round === 1 ? flip(k, 3, 18) : round === 2 ? -flip(k, 3, 18) : 0, arms: [150, 210], legs: [14 * wave(f, 10), -14 * wave(f, 10)], squash: k < 2 ? 0.85 : 1, eyes: "happy", mouth: 1 };
  },
  boude_pleure: (f) => ({ sketch: { kind: "cloud", done: f / TRACE }, squash: 0.92, head: 16, eyes: "sad", mouth: -1, props: f < TRACE ? ["pencil"] : [], arms: f < TRACE ? [150 + 20 * wave(f, 5), 0] : [14, 10] }),
};

/** Au début et à la fin d'une animation, la pose part du repos et y revient. */
function soften(p: Pose, base: Pose, k: number): Pose {
  if (k >= 1) return p;
  const pair = (a: [number, number], b: [number, number]): [number, number] => [mix(b[0], a[0], k), mix(b[1], a[1], k)];
  return { ...p, x: mix(0, p.x, k), y: mix(0, p.y, k), tilt: mix(0, p.tilt, k), turn: mix(1, p.turn, k), zoom: mix(1, p.zoom, k), squash: mix(base.squash, p.squash, k),
    legs: pair(p.legs, base.legs), arms: pair(p.arms, base.arms), head: mix(0, p.head, k), tail: mix(base.tail, p.tail, k) };
}

/** Passage d'un geste à l'autre : `k` va de 0, l'ancien, à 1, le nouveau. La hauteur saute avec la position : elle n'est pas adoucie. */
export function blend(from: Pose, to: Pose, k: number): Pose {
  if (k >= 1) return to;
  const s = k * k * (3 - 2 * k), pair = (a: [number, number], b: [number, number]): [number, number] => [mix(a[0], b[0], s), mix(a[1], b[1], s)];
  return { ...to, tilt: mix(from.tilt, to.tilt, s), zoom: mix(from.zoom, to.zoom, s), squash: mix(from.squash, to.squash, s), head: mix(from.head, to.head, s),
    tail: mix(from.tail, to.tail, s), lie: mix(from.lie, to.lie, s), legs: pair(from.legs, to.legs), arms: pair(from.arms, to.arms) };
}

export function poseFor(name: string, state: string, frame: number, headAngle: number, clock: number, stick = false): Pose {
  if (name === "ia") {
    const base = rest(clock), known = state in CLIPS ? (state as State) : "stand";
    return { ...base, head: headAngle, ...STATES[known](frame, clock) };
  }
  const base = rest(frame), total = ANIMS[name]?.total ?? 1;
  return soften({ ...base, fade: Math.min(1, (total - frame) / 8), ...((stick && STICK_MOVES[name]) || MOVES[name])?.(frame, total) }, base, Math.min(frame, total - frame + 1) / 8);
}
