import assert from "node:assert/strict";
import { test } from "node:test";
import { quillBack, quillFront, QUILL_HITS, QUILL_TOTAL, skyBack, skyFront, SKY_HITS, SKY_TOTAL } from "../src/companions/battles.ts";
import { duelBack, duelFront, HITS } from "../src/companions/duel.ts";
import { drawFlight, drawRoom } from "../src/companions/decor.ts";
import { drawCompanion, isStick, type Ctx } from "../src/companions/draw.ts";
import { poseFor } from "../src/companions/pose.ts";
import { notesFor } from "../src/companions/voice.ts";
import { ANIMS } from "../src/core/anims.ts";
import { CLIPS } from "../src/core/compagnon.ts";
import { normalize } from "../src/settings.ts";

/** Faux canevas : refuse les nombres absurdes et compte les dessins. */
function fake(): { ctx: Ctx; count: () => number } {
  let drawn = 0, depth = 0;
  const ctx = new Proxy({ globalAlpha: 1 } as Record<string, unknown>, {
    get: (o, key: string) => key in o ? o[key] : (...args: unknown[]) => {
      for (const a of args) if (typeof a === "number") assert.ok(Number.isFinite(a), `${key}(${args})`);
      if (key === "save") depth++;
      if (key === "restore") assert.ok(--depth >= 0);
      if (key === "fill" || key === "stroke") drawn++;
    },
  });
  return { ctx: ctx as unknown as Ctx, count: () => { assert.equal(depth, 0); return drawn; } };
}

test("les compagnons savent dessiner chaque image de chaque animation", () => {
  const all: [string, string, number][] = [...Object.entries(CLIPS).map(([s, c]): [string, string, number] => ["ia", s, c.total]), ...Object.entries(ANIMS).map(([n, a]): [string, string, number] => [n, "main", a.total])];
  for (const who of ["robot", "renard", "gribouille", "virgule"] as const) for (const [name, state, total] of all) for (let f = 1; f <= total; f++) {
    const { ctx, count } = fake();
    drawCompanion(ctx, who, poseFor(name, state, f, 5, f, isStick(who)));
    assert.ok(count() > 10, `${who} ${name} ${state} ${f}`);
  }
});

test("chaque animation a sa propre gestuelle", () => {
  const still = JSON.stringify({ ...poseFor("inconnue", "main", 1, 0, 0), t: 0 });
  for (const [name, { total }] of Object.entries(ANIMS)) {
    const poses = new Set(Array.from({ length: total }, (_, i) => JSON.stringify({ ...poseFor(name, "main", i + 1, 0, 0), t: 0 })));
    assert.ok(poses.size > 5 && !poses.has(still), name);
  }
});

test("le grenier et la fusée se dessinent du début à la fin", () => {
  for (let frame = 1; frame <= 27; frame++) for (const closet of [1, 11, 40]) {
    const { ctx, count } = fake();
    drawRoom(ctx, { frame, walls: 1 + (frame % 4), door: 9, closet, lamp: 1, clock: frame, poster: () => {}, guest: () => {} });
    if (frame > 3) assert.ok(count() > 0);
    count();
  }
  for (const who of ["robot", "renard", "gribouille", "virgule"] as const) for (let f = 1; f <= 353; f++) {
    const { ctx, count } = fake();
    drawFlight(ctx, who, f, f === 148, f);
    assert.ok(count() > 0);
  }
});

test("chaque son demandé existe", () => {
  const cues = Object.values(ANIMS).flatMap((a) => (a.cues ?? []).map((c) => c.sound));
  for (const name of ["cris", "reveil", ...cues, ...[67, 147, 151, 268].map((n) => `tower_${n}`)])
    for (let i = 0; i < 10; i++) assert.ok(notesFor(name).length && notesFor(name).flat().every(Number.isFinite), name);
});

test("un compagnon inconnu est remplacé", () => {
  assert.equal(normalize({ companion: "renard" }).companion, "renard");
  assert.equal(normalize({ companion: "dragon" }).companion, "perso");
});

test("le duel des comètes se dessine en entier, sons calés sur les coups", () => {
  const { total, cues } = ANIMS.duel_cometes!;
  for (let f = 1; f <= total; f++) { const { ctx, count } = fake(); duelBack(ctx, f); duelFront(ctx, f); count(); }
  assert.deepEqual(cues!.filter((c) => c.sound.endsWith("coup")).map((c) => c.frame), HITS);
});

test("les batailles se dessinent en entier, sons calés sur les coups", () => {
  for (const [name, total, hits, back, front, sounds] of [["duel_vaisseaux", SKY_TOTAL, SKY_HITS, skyBack, skyFront, /boum$/], ["duel_plumes", QUILL_TOTAL, QUILL_HITS, quillBack, quillFront, /croise$|casse$/]] as const) {
    const anim = ANIMS[name]!;
    assert.equal(anim.total, total);
    for (let f = 1; f <= total; f++) { const { ctx, count } = fake(); back(ctx, f); front(ctx, f); count(); }
    assert.deepEqual(anim.cues!.filter((c) => sounds.test(c.sound)).map((c) => c.frame), hits);
  }
});

test("les mises à jour sont annoncées, sauf si on les coupe", () => {
  assert.equal(normalize({}).updates, true);
  assert.equal(normalize({ updates: false }).updates, false);
});
