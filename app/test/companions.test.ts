import assert from "node:assert/strict";
import { test } from "node:test";
import { quillBack, quillFront, QUILL_HITS, QUILL_TOTAL, skyBack, skyFront, SKY_HITS, SKY_TOTAL } from "../src/companions/battles.ts";
import { duelBack, duelFront, HITS } from "../src/companions/duel.ts";
import { drawFlight, drawRoom } from "../src/companions/decor.ts";
import { drawCompanion, isStick, type Ctx } from "../src/companions/draw.ts";
import { load } from "../src/companions/index.ts";
import { blend, poseFor } from "../src/companions/pose.ts";
import { notesFor } from "../src/companions/voice.ts";
import { ANIMS } from "../src/core/anims.ts";
import { CLIPS, Compagnon } from "../src/core/compagnon.ts";
import { GROUND, plunge, Tower } from "../src/core/tower.ts";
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

test("tout se dessine aussi entre deux images", async () => {
  for (const who of ["robot", "renard", "gribouille", "virgule"] as const) {
    for (const [name, state, total] of [...Object.entries(CLIPS).map(([s, c]) => ["ia", s, c.total] as const), ...Object.entries(ANIMS).map(([n, a]) => [n, "main", a.total] as const)]) {
      const drawer = await load(who, name);
      for (let f = 1; f <= total; f += 0.5) {
        const { ctx, count } = fake();
        drawer.draw(ctx, state, Math.floor(f), 5, Math.floor(f), false, [Math.min(f, total), f]);
        assert.ok(count() > 10, `${who} ${name} ${state} ${f}`);
      }
    }
    for (let f = 1; f <= 353; f += 0.3) { const { ctx, count } = fake(); drawFlight(ctx, who, f, false, f); assert.ok(count() > 0); }
  }
});

test("la marche avance d'une demi-image par pas, sans changer de vitesse", () => {
  const area = { left: 0, top: 0, right: 2000, bottom: 1000 }, world = { area, mouse: { x: 1800, y: 990 }, windows: [] };
  const c = new Compagnon(world, () => 0.5);
  c.goTo(1500, "run", () => {});
  const seen: number[] = [];
  for (let t = 0; t < 30; t++) { c.tick(world); if (c.state === "run") seen.push(c.exact(t)[0]); }
  const steps = seen.slice(1).map((f, i) => f - seen[i]!).filter((d) => d > 0);
  assert.ok(seen.some((f) => f % 1 === 0.5) && steps.length > 20 && steps.every((d) => d === 0.5), String(seen));
});

test("la fusée ne recule jamais, et attend sans trembler", () => {
  const t = new Tower(() => 0.5);
  let before = 0, waited = 0;
  while (!t.done) {
    for (const k of [0, 0.2, 0.5, 0.99]) {
      const [frame] = t.exact(k);
      assert.ok(frame >= before && frame <= 353, `${before} puis ${frame}`);
      before = frame;
      if (t.waiting) { waited++; assert.equal(frame, 148); }
    }
    t.tick();
  }
  assert.ok(waited > 100);
});

test("un changement de geste part de l'ancienne pose et finit sur la nouvelle", () => {
  const a = poseFor("ia", "run", 3, 0, 3), b = poseFor("ia", "stand", 1, 0, 3);
  assert.deepEqual(blend(a, b, 0).arms, a.arms);
  assert.deepEqual(blend(a, b, 1), b);
  const half = blend(a, b, 0.5).tilt;
  assert.ok(half > Math.min(a.tilt, b.tilt) && half < Math.max(a.tilt, b.tilt));
});

test("le parachute se coupe seulement en vol, et la chute finit au sol", () => {
  for (const at of [176, 200, 240, 299]) {
    const t = new Tower(() => 0.5), sounds: string[] = [];
    let steps = 0, height = 0;
    while (!t.done) {
      if (t.frame < 176) assert.equal(t.cut(), false);
      if (t.frame === at && !t.plunging) { assert.equal(t.cut(), true); assert.equal(t.cut(), false); }
      t.tick();
      if (t.sound) sounds.push(t.sound);
      if (t.plunging) { steps++; const y = plunge(t.severed(0.5)!); assert.ok(y >= height && y <= GROUND); height = y; }
      for (const who of ["robot", "gribouille"] as const) { const { ctx, count } = fake(), [f, clock] = t.exact(0.5); drawFlight(ctx, who, f, false, clock, t.severed(0.5)); assert.ok(count() > 0); }
    }
    assert.ok(steps <= 15 && sounds.includes("tower_268"), `${at} : ${steps} pas, ${sounds}`);
    assert.equal(t.cut(), false);
  }
});

test("au repos il se redessine 4 fois par seconde, et 3 quand il dort", () => {
  const area = { left: 0, top: 0, right: 2000, bottom: 1000 }, c = new Compagnon({ area, mouse: null, windows: [] }, () => 0.5);
  c.calm = true;
  const world = { area, mouse: { x: c.pos.x, y: 990 }, windows: [] }, seen = { stand: new Set<string>(), sleep: new Set<string>() }, spent = { stand: 0, sleep: 0 };
  for (let t = 0; t < 2000; t++) {
    c.tick(world);
    if (!c.resting) continue;
    assert.ok(c.state === "stand" || c.state === "sleep");
    seen[c.state].add(c.exact(t).join());
    spent[c.state]++;
  }
  assert.ok(spent.sleep > 1000, JSON.stringify(spent));
  for (const [state, most] of [["stand", 4.5], ["sleep", 3.5]] as const) assert.ok(seen[state].size <= (spent[state] / 25) * most + 2, `${state} : ${seen[state].size} dessins en ${spent[state]} pas`);
  c.goTo(1500, "run", () => {});
  c.tick(world);
  assert.equal(c.resting, false);
});
