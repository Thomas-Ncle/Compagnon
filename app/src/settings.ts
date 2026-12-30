// Réglages et caractère, tels qu'enregistrés. Aucune dépendance.
export const QUIET = ["hide", "room", "sleep", "ignore"] as const;
export type Quiet = (typeof QUIET)[number];
export const TRICKS = ["walls", "screen", "jump", "mouse", "window"] as const;
export type Trick = (typeof TRICKS)[number];

/** Boulon le robot, Pliou le renard en papier plié, Gribouille et Virgule les bonshommes bâtons, et un personnage personnel si ses fichiers sont présents. */
export const COMPANIONS = ["perso", "robot", "renard", "gribouille", "virgule"] as const;
export type Companion = (typeof COMPANIONS)[number];

export type Settings = {
  companion: Companion;
  playful: number;
  nasty: number;
  sound: boolean;
  volume: number;
  size: number;
  /** Fréquence des bêtises : 0 jamais, 1 normale. */
  mischief: number;
  tricks: Record<Trick, boolean>;
  /** Que faire quand une fenêtre est en plein écran, ou pendant « Ne pas déranger ». */
  fullscreen: Quiet;
  dnd: Quiet;
  night: boolean;
  dance: boolean;
  greet: boolean;
  follow: boolean;
  walls: number;
  /** Mode bataille : une scène de combat remplace le show, pour Gribouille et Virgule seulement. */
  duel: boolean;
  /** Demander une fois par jour à GitHub s'il existe une version plus récente. */
  updates: boolean;
};

const number = (v: unknown, lo: number, hi: number, other: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : other;
const flag = (v: unknown, other: boolean) => (typeof v === "boolean" ? v : other);
const choice = <T extends string>(v: unknown, all: readonly T[], other: T) => (all.includes(v as T) ? (v as T) : other);

/** Complète une sauvegarde ancienne, incomplète ou abîmée. */
export function normalize(raw: unknown): Settings {
  const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const tricks = (s.tricks && typeof s.tricks === "object" ? s.tricks : {}) as Record<string, unknown>;
  const control = flag(s.control, false); // ancien réglage « Grosses bêtises »
  return {
    companion: choice(s.companion, COMPANIONS, "perso"),
    playful: number(s.playful, 1, 10, 5),
    nasty: number(s.nasty, 1, 10, 5),
    sound: flag(s.sound, true),
    volume: number(s.volume, 0, 1, 0.7),
    size: number(s.size, 0.6, 1.5, 1),
    mischief: number(s.mischief, 0, 2, 1),
    tricks: {
      walls: flag(tricks.walls, true),
      screen: flag(tricks.screen, true),
      jump: flag(tricks.jump, true),
      mouse: flag(tricks.mouse, control),
      window: flag(tricks.window, control),
    },
    fullscreen: choice(s.fullscreen, QUIET, "hide"),
    dnd: choice(s.dnd, QUIET, "sleep"),
    night: flag(s.night, true),
    dance: flag(s.dance, true),
    greet: flag(s.greet, true),
    follow: flag(s.follow, true),
    duel: flag(s.duel, false),
    updates: flag(s.updates, true),
    walls: Math.round(number(s.walls, 0, 3, 0)),
  };
}
