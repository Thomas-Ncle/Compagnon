// Sons des compagnons originaux, fabriqués à la volée : des bips pour le robot, des sifflements pour le renard, une petite voix pour les bonshommes bâtons.
import type { Drawn } from "./draw.ts";

/** Départ et durée en secondes, hauteurs de début et de fin en demi-tons au-dessus du la 220. */
type Note = [start: number, length: number, from: number, to: number, volume?: number];
const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

const SHORT: Record<string, Note[][]> = {
  curieux: [[[0, 0.1, 7, 7], [0.14, 0.2, 9, 16]], [[0, 0.24, 4, 14]]],
  divers: [[[0, 0.08, 12, 12], [0.12, 0.08, 9, 9], [0.24, 0.12, 14, 14]], [[0, 0.2, 9, 5]]],
  rire: [[0, 1, 2, 3, 4].map((i): Note => [i * 0.12, 0.09, 16 - (i % 2) * 4, 12 - (i % 2) * 4])],
  mainvitre: [[0, 1, 2].map((i): Note => [i * 0.18, 0.05, -5, -12, 1.3])],
  collevitre: [[[0, 0.6, 19, 2, 0.6]]],
  grogne: [[[0, 0.4, -12, -16], [0.42, 0.25, -14, -19]]],
  triste: [[[0, 0.35, 9, 6], [0.4, 0.6, 5, 0]]],
  cris: [[[0, 0.28, 5, 24]], [[0, 0.1, 19, 24], [0.12, 0.22, 24, 12]]],
  reveil: [[[0, 0.3, 0, 4], [0.34, 0.12, 7, 7], [0.5, 0.22, 12, 12]]],
  anim_mange_une_friandise: [Array.from({ length: 9 }, (_, i): Note => [i * 0.42, 0.07, -3 + (i % 3), -10])],
  anim_mange_une_friandise2: [Array.from({ length: 8 }, (_, i): Note => [i * 0.38, 0.07, -1 + (i % 2) * 3, -8])],
  duel_debut: [[[0, 0.16, 0, 0], [0.2, 0.16, 5, 5], [0.4, 0.16, 3, 3], [0.6, 0.5, 10, 10]]],
  duel_coup: [[[0, 0.07, 19, 26], [0.08, 0.22, 26, 14]], [[0, 0.07, 21, 28], [0.08, 0.22, 28, 16]]],
  duel_grand_coup: [[[0, 0.1, 12, 31], [0.1, 0.6, 31, 7]]],
  duel_tir: [[[0, 0.05, 8, 20], [0.05, 0.1, 20, 15]], [[0, 0.05, 10, 22], [0.05, 0.1, 22, 17]]],
  duel_boum: [[[0, 0.08, 10, -4], [0.08, 0.25, -4, -14]]],
  duel_grand_boum: [[[0, 0.12, 14, -2], [0.12, 0.7, -2, -20]]],
  duel_croise: [[[0, 0.03, 31, 33], [0.03, 0.18, 28, 27]], [[0, 0.03, 33, 35], [0.03, 0.18, 30, 29]], [[0, 0.03, 28, 30], [0.03, 0.18, 25, 24]]],
  duel_casse: [[[0, 0.05, 33, 38], [0.08, 0.05, 30, 26], [0.16, 0.5, 26, 6]]],
  duel_victoire: [[[0, 0.12, 5, 5], [0.14, 0.12, 9, 9], [0.28, 0.12, 14, 14], [0.42, 0.2, 12, 12], [0.64, 0.6, 17, 17]]],
  tower_67: [[[0, 0.12, 7, 7], [0.2, 0.12, 7, 7], [0.4, 0.4, 14, 14]]],
  tower_147: [[[0, 1.6, 0, 12, 0.6]]],
  tower_151: [[[0, 0.3, 12, 24], [0.35, 2.4, 21, 2, 0.6]]],
  tower_268: [[[0, 0.12, 12, 12], [0.14, 0.12, 16, 16], [0.28, 0.4, 19, 19]]],
};
/** Airs : durée en secondes et battements par minute. La mélodie est tirée au sort, puis varie. */
const TUNES: Record<string, [seconds: number, bpm: number]> = {
  chante: [9, 126], anim_danse_vahinee: [8.5, 112], anim_chante_rap: [10, 96], anim_pompom: [15.5, 120], anim_tecktonique: [27.5, 120],
};

function tune(seconds: number, bpm: number, rnd: () => number): Note[] {
  const step = 30 / bpm, notes: Note[] = [], pick = () => Math.floor(rnd() * 8);
  const phrase = Array.from({ length: 16 }, (_, i) => (i % 4 === 0 || rnd() < 0.55 ? pick() : -1));
  const bass = [0, -3, 5, 7].map((n) => n - 12);
  for (let i = 0; i * step < seconds - step; i++) {
    const bar = Math.floor(i / 16), last = i % 16 > 11 && bar % 2 === 1;
    const n = last ? (rnd() < 0.7 ? pick() : -1) : phrase[i % 16]!;
    if (n >= 0) notes.push([i * step, step * 0.8, PENTATONIC[n]! + 5, PENTATONIC[n]! + 5]);
    if (i % 4 === 0) notes.push([i * step, step * 1.6, bass[Math.floor(i / 16) % 4]!, bass[Math.floor(i / 16) % 4]!, 0.8]);
    if (i % 4 === 2) notes.push([i * step, 0.03, 36, 24, 0.35]);
  }
  return notes;
}

const WAVES: Record<Drawn, OscillatorType> = { robot: "square", renard: "sine", gribouille: "triangle", virgule: "triangle" };
const SHIFT: Record<Drawn, number> = { robot: 0, renard: 0, gribouille: -4, virgule: 5 };

export function notesFor(category: string, rnd: () => number = Math.random): Note[] {
  const air = TUNES[category];
  if (air) return tune(...air, rnd);
  const all = SHORT[category] ?? [];
  return all[Math.floor(rnd() * all.length)] ?? [];
}

/** Programme les notes ; rend leur durée totale, en secondes. */
export function sing(context: AudioContext, out: AudioNode, who: Drawn, notes: Note[]): number {
  const start = context.currentTime + 0.03, hz = (n: number) => 220 * 2 ** ((n + SHIFT[who]) / 12);
  let end = 0;
  for (const [at, length, from, to, volume = 1] of notes) {
    const o = context.createOscillator(), g = context.createGain(), t = start + at, peak = volume * (who === "robot" ? 0.11 : 0.28);
    o.type = WAVES[who];
    o.frequency.setValueAtTime(hz(from), t);
    o.frequency.exponentialRampToValueAtTime(hz(to), t + length);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + Math.min(0.015, length / 3));
    g.gain.setValueAtTime(peak, t + length * 0.6);
    g.gain.linearRampToValueAtTime(0, t + length);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + length + 0.02);
    end = Math.max(end, at + length);
  }
  return end + 0.1;
}
