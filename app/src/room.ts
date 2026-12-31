// La porte et la chambre, dans leur propre fenêtre en bas à droite de l'écran.
import { every, TICK } from "./clock.ts";
import { Compagnon, type Point, type Rect } from "./core/compagnon.ts";
import { load as loadDrawer } from "./companions/index.ts";
import type { Drawer } from "./player.ts";
import type { Companion } from "./settings.ts";
import { emit, invoke, listen } from "./tauri.ts";

const SIZE = { width: 870, height: 340 };
// Étapes de la ligne de temps d'origine
const HIDDEN = 3, DOOR = 12, ROOM = 27;
// Éléments du décor de la chambre
const WALLS = 10, POSTER_FADE = 19, POSTER = 18, WC = 44, HOLDER = 45, PASSAGE = 50, FRONT_DOOR = 58, PROJECTOR = 62,
  RECORDS = 86, LAMP = 97, CONTENTS = 98;
const CLOSED = 1, OPEN = 9, LEAVING = 16;
const WC_OPEN = 11, WC_INSIDE = 20, WC_END = 81, WC_X = 599;
/** Affiches du domaine public, voir web/affiches/SOURCES.md. */
const FREE_POSTERS = ["tourbillons-de-naruto", "lever-de-terre", "otaries-savantes", "meduses", "voyage-dans-la-lune", "zoo-de-berlin", "orchidees", "cirque-ringling"];
const POSTER_SIZE = { width: 120, height: 173 }, POSTER_TICKS = 250;
const INSIDE: Rect = { left: 320, top: 0, right: 700, bottom: 320 }; // où le compagnon se promène
const ORIGIN: Point = { x: -50, y: -10 }; // chambre dépliée, dans la fenêtre

const box = (left: number, top: number, right: number, bottom: number): Rect => ({ left, top, right, bottom });
const HIT_DOOR_ONLY = box(815, 150, 870, 340);
const HIT_ROOM = box(75, 0, 870, 340);
const TARGETS = { door: box(75, 110, 232, 340), wc: box(474, 90, 582, 238), projector: box(320, 232, 440, 340) };
const inside = (p: Point, r: Rect) => p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom;

const canvas = document.querySelector("canvas")!;
const ctx = canvas.getContext("2d")!;
const dpr = window.devicePixelRatio;
canvas.width = SIZE.width * dpr;
canvas.height = SIZE.height * dpr;

async function decode(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** Affiches de l'utilisateur, puis celles du projet. Une image illisible est ignorée. */
async function loadPosters(): Promise<HTMLImageElement[]> {
  const mine = (await invoke<string[]>("posters"))
    .map((name) => invoke<ArrayBuffer>("poster", { name }).then((data) => decode(URL.createObjectURL(new Blob([data])))));
  const free = FREE_POSTERS.map((name) => decode(`affiches/${name}.jpg`));
  return (await Promise.allSettled([...mine, ...free])).flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
}

async function start() {
  let player: Drawer | null = null, sprite: Drawer | null = null, compagnon: Compagnon | null = null;
  let frame = HIDDEN, goal = HIDDEN, shown = false, paused = false, entered = false;
  let area: Rect = { left: 0, top: 0, right: 0, bottom: 0 };
  let wc = 1, hiddenInWc = false, clock = 0, poster = 0, posterAge = 0, hit = "";
  let mouse: Point = { x: 400, y: 300 }, corner: Point = { x: 0, y: 0 };
  let still = false, personal = false; // still : personne devant l'écran
  let images: HTMLImageElement[] = [], put = false; // put : rangée le temps d'un plein écran

  const drawCompagnon = (c: CanvasRenderingContext2D) => {
    if (!compagnon || hiddenInWc) return;
    const { x, y } = compagnon.pos;
    c.translate(x, y - 60 * (x / INSIDE.right)); // le sol monte vers le fond
    c.scale(compagnon.direction * 0.45, 0.45);
    c.translate(-300, -310);
    sprite!.draw(c, compagnon.state, compagnon.frame, compagnon.headAngle, clock >> 1, compagnon.direction < 0, compagnon.exact(clock));
  };
  const drawPoster = (c: CanvasRenderingContext2D) => {
    c.globalAlpha *= Math.min(1, posterAge / 20);
    const image = images[poster]!, { width, height } = POSTER_SIZE;
    // Remplit le cadre sans se déformer.
    const k = Math.max(width / image.width, height / image.height), w = width / k, h = height / k;
    c.drawImage(image, (image.width - w) / 2, (image.height - h) / 2, w, h, 0, 0, width, height);
  };
  const load = async (who: Companion) => {
    if (player) return;
    const [room, body] = await Promise.all([loadDrawer(who, "room"), loadDrawer(who, "ia")]);
    for (const id of [RECORDS, LAMP, CONTENTS, FRONT_DOOR]) room.pins.set(id, 1);
    room.pins.set(POSTER_FADE, 10);
    room.hooks.set(HOLDER, drawCompagnon);
    room.hooks.set(POSTER, drawPoster);
    sprite = body;
    player = room;
  };
  const nextPoster = () => {
    poster = (poster + 1) % images.length;
    posterAge = 0;
  };

  type Open = { paused: boolean; area: Rect; walls: number; companion: Companion };
  await listen<Open>("room:open", async ({ payload }) => {
    paused = payload.paused;
    area = payload.area;
    entered = false;
    images = await loadPosters();
    poster = 0;
    personal = payload.companion === "perso";
    await load(payload.companion);
    player!.pins.set(WALLS, payload.walls + 1);
    player!.pins.set(FRONT_DOOR, OPEN);
    goal = DOOR;
  });
  await listen("room:entered", () => {
    entered = true;
    player?.pins.set(FRONT_DOOR, CLOSED);
    if (paused) return;
    goal = ROOM;
    compagnon = new Compagnon({ area: INSIDE, mouse, windows: [] }, Math.random, true);
    compagnon.pos = { x: INSIDE.left, y: INSIDE.bottom };
    wc = 1;
    hiddenInWc = false;
  });
  await listen("room:close", () => {
    player?.pins.set(FRONT_DOOR, CLOSED);
    goal = HIDDEN;
  });

  const leave = () => {
    player!.pins.set(FRONT_DOOR, entered ? LEAVING : CLOSED);
    entered = false;
    goal = DOOR;
    if (frame <= DOOR) void emit("room:left"); // sinon, à la fin du repli
  };
  await listen("room:recall", () => { if (goal !== HIDDEN) leave(); });
  await listen<boolean>("room:still", ({ payload }) => { still = payload; });
  await listen<boolean>("room:quiet", ({ payload }) => {
    put = payload;
    if (put) void invoke("set_visible", { visible: false });
    else shown = false;
    hit = "";
  });
  const useWc = () => {
    if (wc >= WC_INSIDE) return; // occupé
    if (wc === WC_OPEN) {
      wc = 1;
      compagnon!.cancelErrand();
      return;
    }
    wc = WC_OPEN;
    compagnon!.goTo(WC_X, "toilet", () => {
      hiddenInWc = true;
      wc = WC_INSIDE;
    });
  };

  canvas.addEventListener("mousemove", (e) => { mouse = { x: e.clientX - ORIGIN.x, y: e.clientY - ORIGIN.y }; });
  window.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("click", (e) => {
    const p = { x: e.clientX, y: e.clientY };
    if (frame === DOOR && goal === DOOR) return leave();
    if (frame !== ROOM || goal !== ROOM) return;
    if (inside(p, TARGETS.door)) leave();
    else if (inside(p, TARGETS.wc)) useWc();
    else if (inside(p, TARGETS.projector)) nextPoster();
  });

  await emit("room:ready");
  await every(TICK, async () => {
    if (!player || (frame === HIDDEN && goal === HIDDEN)) {
      if (shown) {
        shown = false;
        compagnon = null;
        await emit("room:gone");
        await invoke("close_window");
      }
      return;
    }
    if (put || (still && shown && frame === goal)) return;
    clock++;
    if (!shown || clock % 25 === 0) {
      const next = { x: area.right - SIZE.width, y: area.bottom - SIZE.height };
      if (next.x !== corner.x || next.y !== corner.y || !shown) await invoke("place", corner = next);
    }
    if (!shown) {
      shown = true;
      await invoke("set_visible", { visible: true });
      await invoke("place", corner);
    }
    if (frame !== goal) {
      frame += Math.sign(goal - frame);
      if (frame === DOOR && goal === DOOR && compagnon) { // chambre repliée : il ressort
        compagnon = null;
        void emit("room:left");
      }
    }
    const zone = frame === ROOM ? HIT_ROOM : frame === DOOR ? HIT_DOOR_ONLY : null, shape = JSON.stringify(zone);
    if (shape !== hit) {
      hit = shape;
      await invoke("set_hit_area", { rects: zone ? [zone] : [] });
    }
    if (compagnon) {
      if (!hiddenInWc) compagnon.tick({ area: INSIDE, mouse: { x: Math.min(INSIDE.right, Math.max(INSIDE.left, mouse.x)), y: INSIDE.bottom }, windows: [] });
      if (wc >= WC_INSIDE && clock % 2 && ++wc > WC_END) {
        wc = 1;
        hiddenInWc = false;
      }
      if (++posterAge > POSTER_TICKS) nextPoster();
    }
    // Rien ne bouge que la lanterne et les étoiles : 4 images par seconde suffisent.
    if (!personal && compagnon?.resting && frame === goal && wc === 1 && posterAge > 20 && clock % 6) return;
    player.pins.set(WC, wc);
    player.pins.set(PASSAGE, frame > DOOR ? 2 : 1);
    player.pins.set(PROJECTOR, posterAge < 14 ? 13 + (posterAge >> 1) : 1 + (clock >> 1) % 3);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, SIZE.width, SIZE.height);
    player.draw(ctx, "main", frame, 0, clock >> 1, false, [frame, clock / 2]);
  });
}
start().catch((e) => { document.title = String(e); console.error(e); });
