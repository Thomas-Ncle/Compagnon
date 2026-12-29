// Animations jouées en entier, avec leurs repères sonores. Aucune dépendance.
export type Cue = { frame: number; sound: string; chance?: number };
export type Anim = {
  total: number;
  cues?: Cue[];
  /** Images où le compagnon peut interrompre l'animation pour suivre la souris. */
  loops?: number[];
  repeat?: { at: number; to: number; times: number };
  /** Images par seconde quand elles sont calées sur une musique ; sinon 12,5. */
  fps?: number;
};

const maybe = (frame: number, sound: string): Cue => ({ frame, sound, chance: 0.5 });

export const ANIMS: Record<string, Anim> = {
  assis_debout: { total: 94, cues: [maybe(2, "curieux")] },
  sourire: { total: 47 },
  sourire2: { total: 32 },
  attends: { total: 137, loops: [13, 25, 37, 49, 61, 89, 100, 115, 127] },
  gratte_fesses: { total: 38, cues: [maybe(16, "divers")] },
  lechelavitre: { total: 63, cues: [maybe(23, "rire")] },
  main_vitre: { total: 72, cues: [{ frame: 14, sound: "mainvitre" }] },
  colle_vitre: { total: 91, cues: [{ frame: 22, sound: "collevitre" }, maybe(61, "rire")] },
  solo_de_guitare: { total: 65, cues: [{ frame: 23, sound: "chante" }], repeat: { at: 57, to: 9, times: 2 } },
  danse_vahinee: { total: 129, cues: [{ frame: 17, sound: "anim_danse_vahinee" }] },
  chante_rap: { total: 145, cues: [{ frame: 9, sound: "anim_chante_rap" }] },
  balltrap: { total: 74, cues: [maybe(5, "grogne")] },
  pompom: { total: 200, cues: [{ frame: 8, sound: "anim_pompom" }], fps: 12 },
  tecktonique: { total: 346, cues: [{ frame: 8, sound: "anim_tecktonique" }], fps: 12 },
  ris_content: { total: 61, cues: [maybe(14, "rire")] },
  danse_content: { total: 62 },
  danse_content2: { total: 83 },
  mange_une_friandise: { total: 82, cues: [{ frame: 17, sound: "anim_mange_une_friandise" }] },
  mange_une_friandise2: { total: 70, cues: [{ frame: 17, sound: "anim_mange_une_friandise2" }] },
  se_fait_gronder: { total: 52, cues: [maybe(18, "triste")] },
  boude_pleure: { total: 119, cues: [maybe(27, "triste")] },
  panneau: { total: 57 },
  // Mode bataille des bonshommes bâtons, dessiné par companions/duel.ts et battles.ts.
  duel_vaisseaux: { total: 236, cues: [{ frame: 6, sound: "duel_debut" }, ...[38, 68, 98, 128, 186].map((frame) => ({ frame, sound: "duel_tir" })), ...[48, 78, 108, 138].map((frame) => ({ frame, sound: "duel_boum" })), { frame: 196, sound: "duel_grand_boum" }, { frame: 212, sound: "duel_victoire" }] },
  duel_plumes: { total: 232, cues: [{ frame: 6, sound: "duel_debut" }, ...[34, 54, 74, 94, 128, 148, 168].map((frame) => ({ frame, sound: "duel_croise" })), { frame: 188, sound: "duel_casse" }, { frame: 200, sound: "duel_victoire" }] },
  duel_cometes: { total: 230, cues: [{ frame: 6, sound: "duel_debut" }, ...[37, 63, 89, 115, 141].map((frame) => ({ frame, sound: "duel_coup" })), { frame: 172, sound: "duel_grand_coup" }, { frame: 187, sound: "duel_victoire" }] },
};

// Animations par humeur. « tecktonique » y figure deux fois : il sort plus souvent.
export const LISTS = {
  happy: ["assis_debout", "sourire", "sourire2"],
  annoyed: ["attends", "gratte_fesses", "lechelavitre", "main_vitre", "colle_vitre"],
  show: ["solo_de_guitare", "danse_vahinee", "chante_rap", "balltrap", "pompom", "tecktonique", "tecktonique"],
  trick: ["ris_content", "solo_de_guitare", "danse_content", "danse_content2"],
  reward: ["mange_une_friandise", "mange_une_friandise2"],
  blame: ["se_fait_gronder", "boude_pleure"],
  info: ["panneau"],
  duel: ["duel_vaisseaux", "duel_plumes", "duel_cometes"],
  dance: ["danse_content", "danse_content2", "danse_vahinee"],
  greet: ["assis_debout", "sourire"],
} as const;
export type ListName = keyof typeof LISTS;
