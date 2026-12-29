// La grande attraction (une tour en fusée), dans une fenêtre provisoire autour du compagnon.
import { every } from "./clock.ts";
import type { Rect } from "./core/compagnon.ts";
import { SPARK, SWITCH, Tower, TOWER_FPS } from "./core/tower.ts";
import { load } from "./companions/index.ts";
import type { Drawer } from "./player.ts";
import type { Companion } from "./settings.ts";
import { Sounds } from "./sounds.ts";
import { emit, invoke, listen } from "./tauri.ts";

const SIZE = { width: 700, height: 1200 }; // le bas de la fenêtre est le sol
const CENTER = 250, BEFORE = 330; // Le compagnon dans le dessin, et place gardée derrière lui
const BUTTON: Rect = { left: 390, top: 1040, right: 475, bottom: 1130 }; // interrupteur, dans le dessin

const canvas = document.querySelector("canvas")!;
const ctx = canvas.getContext("2d")!;
const dpr = window.devicePixelRatio;
canvas.width = SIZE.width * dpr;
canvas.height = SIZE.height * dpr;

async function start() {
  let sounds: Sounds | null = null, player: Drawer | null = null, tower: Tower | null = null;
  let size = 1, side = 1, ceiling = 0, clickable = false;

  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, SIZE.width, SIZE.height);
    if (!tower || !player) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, ceiling, SIZE.width, SIZE.height);
    ctx.clip();
    ctx.translate(side > 0 ? BEFORE : SIZE.width - BEFORE, 0);
    ctx.translate(0, SIZE.height); // grandit depuis le sol, comme le compagnon
    ctx.scale(side * size, size);
    ctx.translate(-CENTER, -SIZE.height);
    player.pins.set(SPARK, Math.max(1, tower.sparkFrame));
    if (tower.sparkFrame) player.hooks.delete(SPARK);
    else player.hooks.set(SPARK, () => {});
    player.draw(ctx, "main", tower.frame, 0, 0, false);
    ctx.restore();
  };

  const finish = async () => {
    tower = null;
    sounds?.stop();
    draw();
    await emit("tower:done");
    await emit("tower:gone");
    await invoke("close_window");
  };

  await listen<{ x: number; area: Rect; sound: boolean; volume: number; size: number; companion: Companion }>("tower:open", async ({ payload: { x, area, sound, volume, size: scale, companion } }) => {
    try {
      if (!player) {
        const loaded = await load(companion, "tower");
        loaded.timing = (id, born) =>
          id === SWITCH ? tower!.switchFrame - 1 : id === SPARK ? Math.max(1, tower!.sparkFrame) - 1 : tower!.nested(id, born);
        player = loaded;
      }
      if (!sounds) await (sounds = new Sounds(companion)).init();
      sounds.enabled = sound;
      sounds.volume = volume;
      size = scale;
      side = x < (area.left + area.right) / 2 ? 1 : -1; // la Tour s'élève du côté où il y a de la place
      ceiling = Math.max(0, SIZE.height - (area.bottom - area.top));
      tower = new Tower();
      draw();
      const corner = { x: Math.round(x - (side > 0 ? BEFORE : SIZE.width - BEFORE)), y: Math.round(area.bottom - SIZE.height) };
      await invoke("place", corner);
      await invoke("set_visible", { visible: true });
      await invoke("place", corner);
      await emit("tower:shown");
    } catch (e) {
      console.error(e);
      await finish();
    }
  });

  window.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("click", () => tower?.press()); // seul l'interrupteur reçoit les clics

  await emit("tower:ready");
  await every(1000 / TOWER_FPS, async () => {
    if (!tower) return;
    tower.tick();
    if (tower.done) return finish();
    if (tower.sound) void sounds!.play(tower.sound).catch(console.error);
    draw();
    if (tower.waiting !== clickable) {
      clickable = tower.waiting;
      const { left, top, right, bottom } = BUTTON, at = (v: number) => (side > 0 ? BEFORE : SIZE.width - BEFORE) + side * size * (v - CENTER);
      const up = (v: number) => SIZE.height + size * (v - SIZE.height);
      await invoke("set_hit_area", { rects: clickable ? [{ left: Math.min(at(left), at(right)), top: up(top), right: Math.max(at(left), at(right)), bottom: up(bottom) }] : [] });
    }
  });
}
start().catch((e) => { document.title = String(e); console.error(e); });
