import { normalize } from "../src/settings.ts";
import { passage, screenAt } from "../src/core/screens.ts";
import { Tower } from "../src/core/tower.ts";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { ANIMS, LISTS } from "../src/core/anims.ts";
import { CLIPS, Compagnon, type Point, type Win, type World } from "../src/core/compagnon.ts";

const area = { left: 0, top: 30, right: 1600, bottom: 1000 };
const world = (mouseX: number | null, windows: Win[] = []): World =>
  ({ area, mouse: mouseX === null ? null : { x: mouseX, y: 990 }, windows });
const win = (id: number, left: number, top: number, right: number, bottom: number): Win =>
  ({ id, left, top, right, bottom, movable: true });
/** Générateur reproductible (mulberry32). */
const seeded = (a: number) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const run = (s: Compagnon, w: World, n: number) => { for (let i = 0; i < n; i++) s.tick(w); };
/** Prend le compagnon à la souris et le lâche en (x, y). */
function drop(s: Compagnon, w: World, x: number, y: number) {
  s.mouseDown({ ...s.pos });
  const held = { ...w, mouse: { x, y } };
  s.tick(held); s.tick(held);
  s.mouseUp();
  if (s.hanging) s.tick({ ...held, mouse: null }); // il lâche aussitôt
}

// Les fichiers d'un personnage personnel ne sont pas dans le dépôt.
const sansPerso = { skip: !existsSync(new URL("../web/anims/ia.json", import.meta.url)) && "pas de personnage personnel" };

test("les images-clés correspondent aux animations converties", sansPerso, () => {
  const data = JSON.parse(readFileSync(new URL("../web/anims/ia.json", import.meta.url), "utf8"));
  for (const [state, clip] of Object.entries(CLIPS))
    assert.equal(data.chars[data.states[state]].frames.length, clip.total, state);
});

test("il rejoint une souris éloignée, puis s'arrête", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const s = new Compagnon(world(1200), seeded(seed));
    let arrived = false;
    for (let i = 0; i < 25 * 30 && !arrived; i++) {
      s.tick(world(1200));
      arrived = Math.abs(s.pos.x - 1200) < 60 && s.state === "stand" && s.pos.y === area.bottom;
    }
    assert.ok(arrived, `graine ${seed} : x=${s.pos.x}`);
  }
});

test("lâché au-dessus d'une fenêtre, il se pose dessus et y reste", () => {
  const w = world(800, [win(1, 600, 500, 1000, 900)]);
  const s = new Compagnon(w, seeded(1));
  drop(s, w, 800, 200);
  run(s, w, 200);
  assert.equal(s.pos.y, 500);
  assert.equal(s.falling, false);
  assert.equal(s.state, "stand");
});

test("il ne se pose pas sur un bord caché par une autre fenêtre", () => {
  const w = world(800, [win(2, 500, 400, 1100, 950), win(1, 600, 500, 1000, 900)]);
  const s = new Compagnon(w, seeded(1));
  drop(s, w, 800, 450);
  run(s, w, 100);
  assert.equal(s.pos.y, area.bottom);
});

test("il tombe quand sa fenêtre disparaît", () => {
  const w = world(800, [win(1, 600, 500, 1000, 900)]);
  const s = new Compagnon(w, seeded(1));
  drop(s, w, 800, 200);
  run(s, w, 200);
  assert.equal(s.pos.y, 500);
  run(s, world(800), 100);
  assert.equal(s.pos.y, area.bottom);
});

test("il tombe du bord en suivant la souris", () => {
  const w = world(800, [win(1, 600, 500, 1000, 900)]);
  const s = new Compagnon(w, seeded(3));
  drop(s, w, 800, 200);
  run(s, w, 100);
  assert.ok(waitFor(s, { ...w, mouse: { x: 1300, y: 990 } }, () => s.pos.y === area.bottom && s.pos.x > 1000, 24));
});

test("il ne pousse la fenêtre que si les grosses bêtises sont permises", () => {
  for (const push of [false, true]) {
    const w = world(800, [win(1, 600, 500, 1000, 900)]);
    const s = new Compagnon(w, seeded(1));
    s.allowed.mouse = s.allowed.window = push;
    drop(s, w, 800, 200);
    let moves = 0;
    for (let i = 0; i < 100; i++) { s.tick(w); moves += s.effects.filter((e) => e.type === "moveWindow").length; }
    assert.equal(moves, push ? 1 : 0);
    assert.equal(s.pos.y, w.windows[0]!.top);
  }
});

test("il s'endort quand il s'ennuie, puis se réveille", () => {
  const w = world(100);
  const s = new Compagnon(w, seeded(1));
  s.playful = 3;
  let slept = -1, woke = -1;
  for (let i = 0; i < 25 * 3600 && woke < 0; i++) {
    s.tick(w);
    if (slept < 0 && s.state === "sleep") slept = i;
    if (slept >= 0 && s.state === "stand") woke = i;
  }
  assert.ok(slept > 0, "ne dort jamais");
  assert.ok(woke > slept, "ne se réveille jamais");
});

test("sans souris globale, il se promène en restant dans l'écran", () => {
  const w = world(null);
  const s = new Compagnon(w, seeded(5));
  const seen = new Set<number>();
  for (let i = 0; i < 25 * 120; i++) {
    s.tick(w);
    seen.add(Math.round(s.pos.x / 100));
    assert.ok(s.pos.x >= 0 && s.pos.x <= area.right && s.pos.y <= area.bottom);
  }
  assert.ok(seen.size > 3);
});

test("animations et sons : images, repères et fichiers concordent", sansPerso, () => {
  const json = (f: string) => JSON.parse(readFileSync(new URL(`../web/${f}`, import.meta.url), "utf8"));
  const sounds = json("sounds/sounds.json");
  for (const [name, anim] of Object.entries(ANIMS)) {
    if (name.startsWith("duel_")) continue; // dessiné par le code
    const movie = json(`anims/${name}.json`);
    assert.equal(movie.chars[movie.states.main].frames.length, anim.total, name);
    for (const cue of anim.cues ?? []) assert.ok(cue.frame <= anim.total && sounds[cue.sound]?.length, `${name} : ${cue.sound}`);
  }
  for (const c of ["cris", "reveil"]) assert.ok(sounds[c].length);
  for (const f of Object.values(sounds).flat()) assert.ok(f === null || existsSync(new URL(`../web/sounds/${f}`, import.meta.url)), `${f}`);
  for (const n of Object.values(LISTS).flat()) assert.ok(ANIMS[n], n);
});

test("caractère : effet des félicitations et des gronderies", () => {
  const mood = (kind: "good" | "bad" | null, order: "reward" | "blame") => {
    const s = new Compagnon(world(100), seeded(1));
    s.playful = s.nasty = 5;
    if (kind) s.play("happy", kind);
    s.command(order);
    return [s.playful, s.nasty];
  };
  assert.deepEqual(mood("bad", "reward"), [6, 6]);
  assert.deepEqual(mood("bad", "blame"), [5, 3]);
  assert.deepEqual(mood("good", "reward"), [6, 4]);
  assert.deepEqual(mood("good", "blame"), [4, 6]);
  assert.deepEqual(mood(null, "reward"), [5, 5]);
  assert.deepEqual(mood(null, "blame"), [4, 6]);
});

test("un spectacle joue tous ses sons, puis le compagnon se relève", () => {
  for (const name of Object.keys(ANIMS).filter((name) => !name.startsWith("duel_"))) {
    const w = world(110), s = new Compagnon(w, () => 0);
    s.anim = { name, frame: 1 };
    const heard: string[] = [];
    let n = 0;
    while (s.anim && ++n < 25 * 40) {
      s.tick(w);
      for (const e of s.effects) if (e.type === "sound") heard.push(e.category);
    }
    assert.equal(s.anim, null, `${name} ne finit pas`);
    assert.equal(s.state, "stand");
    const expected = (ANIMS[name]!.cues ?? []).length * (name === "solo_de_guitare" ? 3 : 1);
    assert.equal(heard.length, expected, name);
  }
});

const idleWorld = (mouse: Point, windows: Win[] = []): World => ({ area, mouse, windows });
/** Le laisse vivre jusqu'à ce que `until` soit vrai. */
function waitFor(s: Compagnon, w: World, until: () => boolean, seconds: number) {
  for (let i = 0; i < 25 * seconds; i++) { s.tick(w); if (until()) return true; }
  return false;
}

test("il saute sur la souris et s'y accroche, on s'en défait en la secouant", () => {
  const w = idleWorld({ x: 300, y: 500 });
  let caught = false;
  for (let seed = 1; seed <= 40 && !caught; seed++) {
    const s = new Compagnon(w, seeded(seed));
    s.nasty = 10;
    caught = waitFor(s, w, () => s.state === "jump" && s.pos.x === 300 && s.pos.y === 585, 200);
    if (!caught) continue;
    assert.ok(s.tracksMouse);
    s.tick(idleWorld({ x: 700, y: 300 }));
    assert.equal(s.falling, true);
    assert.ok(waitFor(s, w, () => s.pos.y === area.bottom && s.state === "stand", 10));
  }
  assert.ok(caught);
});

test("sans autorisation, il ne touche jamais à la souris ni aux fenêtres", () => {
  const seen = { false: 0, true: 0 };
  for (const control of [false, true])
    for (let seed = 1; seed <= 12; seed++) {
      const w = idleWorld({ x: 300, y: 500 }, [win(1, 100, 600, 1500, 900)]);
      const s = new Compagnon(w, seeded(seed));
      s.nasty = 10;
      s.allowed.mouse = s.allowed.window = control;
      for (let i = 0; i < 25 * 300; i++) {
        s.tick(w);
        seen[`${control}`] += s.effects.filter((e) => e.type === "moveMouse" || e.type === "moveWindow").length;
      }
    }
  assert.equal(seen.false, 0);
  assert.ok(seen.true > 0);
});

test("menu ouvert, il reste sur place", () => {
  const w = world(1200), s = new Compagnon(w, seeded(2));
  s.menuOpen = true;
  run(s, w, 25 * 120);
  assert.equal(s.pos.x, 100);
  assert.equal(s.state, "stand");
});

test("longue vie : il fait de tout, sans se bloquer ni sortir de l'écran", () => {
  const seen = new Map<string, number>();
  for (let seed = 1; seed <= 24; seed++) {
    const rnd = seeded(seed * 77), s = new Compagnon(world(300), seeded(seed));
    s.nasty = 1 + (seed % 10);
    s.playful = 1 + (seed * 3) % 10;
    s.allowed.mouse = s.allowed.window = seed % 2 === 0;
    let mouse: Point = { x: 300, y: 500 }, windows = [win(1, 600, 500, 1100, 900)], since = 0, label = "";
    for (let i = 0; i < 25 * 60 * 20; i++) {
      if (rnd() < 0.002) mouse = { x: rnd() * 1600, y: 30 + rnd() * 960 };
      if (rnd() < 0.0005) windows = rnd() < 0.3 ? [] : [win(1, rnd() * 900, 100 + rnd() * 600, 1000 + rnd() * 500, 950)];
      if (rnd() < 0.0003) { s.mouseDown(mouse); s.tick(idleWorld({ x: mouse.x + 30, y: mouse.y }, windows)); s.mouseUp(); }
      if (rnd() < 0.0003) s.command((["show", "reward", "blame"] as const)[Math.floor(rnd() * 3)]!);
      s.tick(idleWorld(mouse, windows));
      for (const e of s.effects) if (e.type === "moveMouse") mouse = { x: e.x, y: e.y };
      const now = s.anim?.name ?? s.state;
      seen.set(now, (seen.get(now) ?? 0) + 1);
      since = now === label ? since + 1 : 0;
      label = now;
      assert.ok(now === "stand" || now === "sleep" || since < 25 * 60, `graine ${seed} : bloqué dans ${now}, y=${s.pos.y}`);
      assert.ok(s.pos.x > -300 && s.pos.x < 1900 && s.pos.y >= -900 && s.pos.y <= area.bottom + 100 && Number.isFinite(s.pos.x),
        `graine ${seed} : hors de l'écran ${s.pos.x},${s.pos.y} (${now})`);
    }
  }
  const missing = [...Object.keys(CLIPS), ...Object.keys(ANIMS).filter((name) => !name.startsWith("duel_"))].filter((n) => n !== "toilet" && !seen.has(n));
  assert.deepEqual(missing, []);
});

test("il part vers sa chambre, même dérangé en route, puis revient", () => {
  const w = idleWorld({ x: 300, y: 500 }, [win(1, 0, 600, 500, 900)]);
  for (let seed = 1; seed <= 20; seed++) {
    const s = new Compagnon(w, seeded(seed));
    s.pos.y = 600; // posé sur une fenêtre
    let arrived = false;
    s.goTo(1700, "run", () => { arrived = true; });
    run(s, w, 60);
    s.mouseDown(s.pos); s.tick(w); s.mouseUp();
    assert.ok(waitFor(s, w, () => arrived, 20), `graine ${seed} : ${s.state} ${s.pos.x}`);
    assert.equal(s.pos.x, 1700);
    s.comeBack(1700);
    assert.ok(waitFor(s, w, () => s.pos.x < 1500, 10));
  }
});

test("dans sa chambre, il ne sort pas de la pièce et ne fait pas de bêtises", () => {
  const room = { left: 320, top: 0, right: 700, bottom: 320 }, rnd = seeded(9), seen = new Set<string>();
  const s = new Compagnon({ area: room, mouse: { x: 400, y: 320 }, windows: [] }, seeded(3), true);
  let x = 400;
  for (let i = 0; i < 25 * 1200; i++) {
    if (rnd() < 0.01) x = 320 + rnd() * 380;
    s.tick({ area: room, mouse: { x, y: 320 }, windows: [] });
    seen.add(s.anim?.name ?? s.state);
    assert.ok(s.pos.x >= 320 && s.pos.x <= 700 && s.pos.y === 320);
  }
  assert.deepEqual([...seen].sort(), ["run", "stand", "walk"].filter((n) => seen.has(n)));
  let there = false;
  s.goTo(599, "toilet", () => { there = true; });
  assert.ok(waitFor(s, { area: room, mouse: { x, y: 320 }, windows: [] }, () => there, 10));
});

test("l'info du jour s'affiche à l'endroit", () => {
  const s = new Compagnon(world(20), seeded(1));
  s.direction = -1;
  s.command("info");
  assert.equal(s.anim?.name, "panneau");
  assert.equal(s.direction, 1);
});

test("la Tour attend le clic, puis va au bout ; sans clic, elle repart seule", () => {
  for (const click of [true, false]) {
    const t = new Tower(seeded(2)), sounds: string[] = [];
    let ticks = 0, waited = 0;
    t.press(); // trop tôt : sans effet
    assert.equal(t.frame, 1);
    while (!t.done && ticks++ < 2000) {
      t.tick();
      if (t.sound) sounds.push(t.sound);
      if (t.waiting && ++waited === 20 && click) t.press();
      assert.ok(t.switchFrame >= 1 && t.switchFrame <= 25 && t.sparkFrame >= 0 && t.sparkFrame <= 11);
      assert.ok(t.nested(143, 98) < 79 && t.nested(214, 236) < 40);
    }
    assert.ok(t.done);
    assert.deepEqual(sounds, ["tower_67", "tower_147", "tower_151", "tower_268"]);
    assert.ok(click ? waited === 20 : waited > 100 && waited < 112);
  }
});

test("la Tour compte comme une bonne action", () => {
  const w = world(20), s = new Compagnon(w, seeded(1));
  s.playful = s.nasty = 5;
  s.command("tower");
  assert.equal(s.anim, null);
  s.command("reward");
  assert.deepEqual([s.playful, s.nasty], [6, 4]);
});

test("au calme, il dort et ne se réveille qu'après", () => {
  for (let seed = 1; seed <= 10; seed++) {
    const w = world(700), s = new Compagnon(w, seeded(seed));
    s.nasty = 10;
    s.calm = true;
    assert.ok(waitFor(s, w, () => s.state === "sleep", 60), `graine ${seed} : ${s.state}`);
    for (let i = 0; i < 25 * 300; i++) { s.tick(w); assert.equal(s.state, "sleep"); }
    s.calm = false;
    assert.ok(waitFor(s, w, () => s.state !== "sleep", 60));
  }
});

test("il ne fait que les bêtises permises", () => {
  const banned = new Set(["jump", "climbScreen", "catchWindow", "eatmouse"]);
  for (const mode of ["never", "none"]) {
    const w = world(20), s = new Compagnon(w, seeded(4));
    s.nasty = 10;
    if (mode === "never") s.mischief = 0;
    else for (const k of Object.keys(s.allowed) as (keyof typeof s.allowed)[]) s.allowed[k] = false;
    for (let i = 0; i < 25 * 1800; i++) {
      s.tick(w);
      assert.ok(!banned.has(s.state), s.state);
      assert.equal(s.pos.y, w.area.bottom);
    }
  }
});

test("il danse quand de la musique joue, et salue au retour", () => {
  const w = world(20), s = new Compagnon(w, seeded(2));
  let dances = 0;
  s.music = true;
  for (let i = 0; i < 25 * 300; i++) { s.tick(w); if (s.anim?.name.startsWith("danse") && s.anim.frame === 1) dances++; }
  assert.ok(dances > 5, `${dances} danses`);
  const t = new Compagnon(w, seeded(2));
  t.greet();
  assert.ok(["assis_debout", "sourire"].includes(t.anim!.name));
});

test("il passe d'un écran à l'autre par le bon côté", () => {
  const a = { left: 0, top: 32, right: 1920, bottom: 1080 }, b = { left: 1920, top: 0, right: 3200, bottom: 1024 };
  const above = { left: 200, top: -900, right: 1500, bottom: 0 }, screens = [a, b, above].map((area) => ({ area, full: false }));
  assert.deepEqual(passage(a, b), { exit: 1920, entry: 1920 });
  assert.deepEqual(passage(b, a), { exit: 1920, entry: 1920 });
  assert.deepEqual(passage(a, above), { exit: 1920, entry: 1500 });
  assert.equal(screenAt(screens, { x: 2000, y: 500 }), 1);
  assert.equal(screenAt(screens, { x: 500, y: -300 }), 2);
  assert.equal(screenAt(screens, { x: 5000, y: 1500 }), 1);
});

test("des réglages anciens ou abîmés sont complétés", () => {
  const old = normalize({ playful: 4, nasty: 7, sound: false, control: true });
  assert.deepEqual([old.playful, old.nasty, old.sound, old.tricks.mouse, old.tricks.window, old.tricks.walls], [4, 7, false, true, true, true]);
  for (const bad of [null, 3, "x", [], { size: "grand", volume: 9, fullscreen: "boum", tricks: 4, walls: -2 }]) {
    const s = normalize(bad);
    assert.deepEqual([s.playful, s.nasty], [5, 5]);
    assert.ok(s.size === 1 && s.volume <= 1 && s.fullscreen === "hide" && s.walls === 0 && s.tricks.mouse === false);
  }
});

test("le mode bataille remplace le show, et lui seul", () => {
  const s = new Compagnon({ area: { left: 0, top: 0, right: 1000, bottom: 800 }, mouse: null, windows: [] });
  s.duel = true;
  s.command("show");
  assert.match(s.anim!.name, /^duel_/);
  s.command("info");
  assert.equal(s.anim?.name, "panneau");
  s.duel = false;
  s.command("show");
  assert.doesNotMatch(s.anim!.name, /^duel_/);
});

/** Le tient en l'air en (600, 400), immobile, puis relâche le bouton. */
function hang() {
  const w = (x: number, y: number): World => ({ area: { left: 0, top: 0, right: 1600, bottom: 1000 }, mouse: { x, y }, windows: [] });
  const s = new Compagnon(w(600, 400), seeded(1));
  s.mouseDown({ ...s.pos });
  s.tick(w(600, 400)); s.tick(w(600, 400));
  s.mouseUp();
  return { s, w };
}

test("relâché en l'air, il reste accroché à la souris et la suit", () => {
  const { s, w } = hang();
  assert.ok(s.hanging);
  for (let i = 0; i < 100; i++) s.tick(w(600 + i * 3, 400));
  assert.ok(s.hanging);
  assert.equal(s.pos.x, 897);
  assert.ok(!s.effects.some((e) => e.type === "moveMouse")); // il ne tire pas la souris sans permission
});

test("secoué, il lâche la souris et retombe", () => {
  const { s, w } = hang();
  for (let i = 0; i < 30 && s.hanging; i++) s.tick(w(600 + (Math.floor(i / 3) % 2 ? 1 : -1) * 40, 400));
  assert.ok(!s.hanging);
  assert.ok(waitFor(s, w(600, 100), () => s.pos.y === 1000, 5));
});

test("fatigué, il finit par lâcher tout seul", () => {
  const { s, w } = hang();
  run(s, w(600, 400), 252);
  assert.ok(!s.hanging);
});

test("posé juste au-dessus d'une fenêtre ou lancé, il ne s'accroche pas", () => {
  const area = { left: 0, top: 0, right: 1600, bottom: 1000 };
  const held = new Compagnon({ area, mouse: { x: 600, y: 400 }, windows: [] }, seeded(1));
  held.mouseDown({ ...held.pos });
  const near = { area, mouse: { x: 600, y: 400 }, windows: [win(1, 300, 430, 900, 900)] };
  held.tick(near); held.tick(near);
  held.mouseUp();
  assert.ok(!held.hanging);
  const thrown = new Compagnon({ area, mouse: { x: 600, y: 400 }, windows: [] }, seeded(1));
  thrown.mouseDown({ ...thrown.pos });
  thrown.tick({ area, mouse: { x: 600, y: 400 }, windows: [] });
  thrown.tick({ area, mouse: { x: 660, y: 380 }, windows: [] });
  thrown.mouseUp();
  assert.ok(!thrown.hanging);
});

test("il s'écarte du bord pour que son panneau reste lisible", () => {
  const w = world(5), s = new Compagnon(w, seeded(3));
  s.mischief = 0;
  s.pos.x = 5;
  let shown = false;
  for (let i = 0; i < 400 && !shown; i++) {
    s.tick(w);
    s.tell();
    shown = s.anim?.name === "panneau";
  }
  assert.ok(shown);
  assert.ok(s.pos.x >= 90, `x = ${s.pos.x}`);
});
