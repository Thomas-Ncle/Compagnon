import { Compagnon, type Point, type Rect, type World } from "./core/compagnon.ts";
import { Menu, type Order } from "./menu.ts";
import { load, personal, resolve } from "./companions/index.ts";
import type { Drawer, Exact } from "./player.ts";
import { every, TICK } from "./clock.ts";
import { emit, invoke, listen } from "./tauri.ts";
import { passage, screenAt, type Screen } from "./core/screens.ts";
import { normalize, type Companion, type Quiet, type Settings } from "./settings.ts";
import { Sounds } from "./sounds.ts";

type Desktop = World & { screens: Screen[]; dnd: boolean; idle: number; bridge: boolean; locked: boolean };

const SCALE = 0.45;
const FEET: Point = { x: 225, y: 410 }; // position des pieds dans la fenêtre de 450 x 510
const BODY: Rect = { left: -45, top: -100, right: 45, bottom: 5 }; // zone cliquable autour des pieds

const canvas = document.querySelector("canvas")!;
const ctx = canvas.getContext("2d")!;
const dpr = window.devicePixelRatio;
canvas.width = canvas.clientWidth * dpr;
canvas.height = canvas.clientHeight * dpr;

/** Charge les animations à la demande et garde les dernières. */
class Library {
  private players = new Map<string, Drawer | null>();
  private who: Companion;
  constructor(who: Companion) { this.who = who; }
  has(name: string): boolean {
    if (this.players.has(name)) return this.players.get(name) !== null;
    this.players.set(name, null);
    load(this.who, name).then((p) => { p.shuffle(); this.players.set(name, p); }, (e) => {
      console.error(name, e);
      this.players.delete(name);
      this.failed.add(name);
    });
    return false;
  }
  readonly failed = new Set<string>();
  get(name: string): Drawer | null { return this.players.get(name) ?? null; }
  /** Les plus grosses pèsent plusieurs Mo : seule la dernière reste en mémoire. */
  keepOnly(name: string | null): void {
    for (const key of this.players.keys()) if (key !== name && this.players.get(key)) this.players.delete(key);
  }
}

function draw(base: Drawer, library: Library, s: Compagnon, clock: number, exact: Exact) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.translate(FEET.x, FEET.y);
  ctx.rotate((s.rotation * Math.PI) / 180);
  ctx.scale(s.direction * SCALE * s.size, SCALE * s.size);
  ctx.translate(-300, -310);
  const player = s.anim && library.get(s.anim.name);
  if (player && s.anim!.name === "panneau") player.hooks.set(PANEL_TEXT, (c) => writeOnPanel(c, headline));
  if (player) player.draw(ctx, "main", s.anim!.frame, 0, clock, false, exact);
  else base.draw(ctx, s.state, s.frame, s.headAngle, clock, s.direction < 0, exact);
}

function bodyRect(rotation: number, size: number): Rect {
  const [left, top, right, bottom] = [BODY.left, BODY.top, BODY.right, BODY.bottom].map((v) => v * size) as [number, number, number, number];
  const quarter = ((Math.round(rotation / 90) % 4) + 4) % 4;
  const turned = [[left, top, right, bottom], [-bottom, left, -top, right], [-right, -bottom, -left, -top], [top, -right, bottom, -left]][quarter]!;
  return { left: FEET.x + turned[0]!, top: FEET.y + turned[1]!, right: FEET.x + turned[2]!, bottom: FEET.y + turned[3]! };
}

const PANEL_TEXT = 16; // zone de texte du panneau
let headline = "";

/** Des phrases et la date, à tour de rôle. */
class News {
  private turn = Math.floor(Math.random() * 10);
  private texts: string[];
  /** À annoncer avant tout le reste, une seule fois. */
  urgent: string | null = null;
  constructor(texts: string[]) { this.texts = texts; }
  next(): string {
    if (this.urgent) {
      const text = this.urgent;
      this.urgent = null;
      return text;
    }
    const all = [...this.texts, new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })];
    return all[this.turn++ % all.length]!;
  }
}

function writeOnPanel(c: CanvasRenderingContext2D, text: string) {
  c.font = "600 32px system-ui, sans-serif";
  c.fillStyle = "#fff";
  c.textAlign = "center";
  c.textBaseline = "middle";
  const lines = [""];
  for (const word of text.split(/\s+/)) {
    const line = `${lines[lines.length - 1]} ${word}`.trim();
    if (c.measureText(line).width > 250 && lines[lines.length - 1]) lines.push(word);
    else lines[lines.length - 1] = line;
  }
  lines.forEach((line, i) => c.fillText(line, 127, 6 + (i - (lines.length - 1) / 2) * 38));
}

/** Ouvre une fenêtre à la demande et lui parle une fois qu'elle écoute. */
class Page {
  private label: string;
  private open: Promise<void> | null = null;
  private ready = () => {};
  constructor(label: string) { this.label = label; }

  async init(): Promise<void> {
    await listen(`${this.label}:ready`, () => this.ready());
    await listen(`${this.label}:gone`, () => { this.open = null; });
  }

  async send(payload: object): Promise<void> {
    this.open ??= new Promise((resolve, reject) => {
      this.ready = resolve;
      setTimeout(() => reject(new Error(`${this.label} ne répond pas`)), 15000);
      invoke("open_window", { label: this.label }).catch(reject);
    });
    try { await this.open; } catch (e) { this.open = null; throw e; }
    await emit(`${this.label}:open`, payload);
  }
}

const PHRASES = ["Pense à boire un verre d'eau !", "Une petite pause ? Regarde au loin vingt secondes.", "Tu as enregistré ton travail ?", "Redresse-toi, tu verras mieux !"];
const NIGHT = { from: 22, to: 7 };
const AWAY = 5 * 60_000; // absence, en ms, au bout de laquelle il s'endort ; il salue le retour
const DAY = 24 * 3600_000; // entre deux recherches de mise à jour
const CHECK = 25; // le bureau est relu en entier une fois par seconde

async function start() {
  const [first, saved] = await Promise.all([invoke<Desktop>("desktop"), invoke<unknown>("load")]);
  let settings = normalize(saved), seen = first;
  const who = await resolve(settings.companion), base = await load(who, "ia");
  const own = who === "perso" ? await personal() : null;
  const news = new News(await personal() ? await (await fetch("news.json")).json() : PHRASES);
  const world: World = { area: first.area, mouse: first.mouse, windows: first.windows };
  const sounds = new Sounds(who), library = new Library(who), compagnon = new Compagnon(world);
  await sounds.init();
  compagnon.playful = settings.playful;
  compagnon.nasty = settings.nasty;
  compagnon.ready = (name) => {
    if (library.failed.delete(name)) compagnon.anim = null; // illisible : il passe à autre chose
    return library.has(name);
  };

  /** Sur le bureau, dans sa chambre, dans la Tour, ou parti le temps d'un plein écran. */
  let where: "desk" | "room" | "tower" | "hidden" = "desk";
  let screen = 0, crossing = false, elsewhere = 0;
  let quiet: Quiet = "ignore", wanted: Quiet = "ignore", sent = false, home = false; // home : dans sa chambre ou en chemin ; sent : envoyé dans sa chambre par le mode discret
  let clock = 0, last = "", area = "", drawn = "", returning = false, playing: string | null = null, wasIdle = 0;
  const room = new Page("room"), tower = new Page("tower");
  await Promise.all([room.init(), tower.init()]);

  let away = false; // personne devant l'écran
  let moved = Date.now(); // dernier mouvement de souris vu ; le lancement compte pour un
  const apply = () => {
    sounds.enabled = settings.sound && quiet !== "sleep";
    sounds.volume = settings.volume;
    if (!sounds.enabled) sounds.stop();
    Object.assign(compagnon.allowed, settings.tricks);
    compagnon.duel = settings.duel && (who === "gribouille" || who === "virgule");
    compagnon.mischief = settings.mischief;
    compagnon.size = settings.size;
    const hour = new Date().getHours();
    const gone = seen.locked || (seen.idle > AWAY && Date.now() - moved > AWAY && !compagnon.music);
    if (gone !== away) void emit("room:still", away = gone);
    const calm = away || quiet === "sleep" || (settings.night && (hour >= NIGHT.from || hour < NIGHT.to));
    if (calm && !compagnon.calm) compagnon.halt();
    compagnon.calm = calm;
  };
  const persist = () => {
    settings = { ...settings, playful: compagnon.playful, nasty: compagnon.nasty };
    return invoke("save", { data: settings }).catch(console.error);
  };
  const kindness = () => (compagnon.playful - compagnon.nasty + 9) / 18;

  let mouseStill = false;
  const refresh = async () => {
    const now = await invoke<Desktop>("desktop");
    if (now.locked) return void (seen.locked = true); // l'extension se tait alors : il garde ce qu'il savait
    seen = now;
    mouseStill = world.mouse?.x === seen.mouse?.x && world.mouse?.y === seen.mouse?.y;
    if (!mouseStill) moved = Date.now();
    world.mouse = seen.mouse;
    world.windows = seen.windows;
    if (!seen.screens.length) seen.screens = [{ area: seen.area, full: false }];
    if (compagnon.hanging && world.mouse) screen = screenAt(seen.screens, world.mouse); // il passe d'un écran à l'autre avec la souris
    else if (!settings.follow && !crossing && !compagnon.pressing) screen = 0;
    screen = Math.min(screen, seen.screens.length - 1);
    const next = seen.screens[screen]!.area, before = world.area;
    world.area = next;
    // Écran débranché ou réorganisé : il revient à pied.
    if (where === "desk" && !crossing && !compagnon.pressing && !compagnon.hanging && !returning &&
      JSON.stringify(before) !== JSON.stringify(next) && (compagnon.pos.x < next.left || compagnon.pos.x > next.right)) compagnon.comeBack(next.left);
  };

  /** Il rejoint l'écran où se trouve la souris. */
  const follow = () => {
    if (!settings.follow || !world.mouse || crossing || returning || compagnon.pressing || compagnon.hanging || compagnon.falling || compagnon.calm || compagnon.menuOpen) return;
    const goal = screenAt(seen.screens, world.mouse);
    if (goal === screen || seen.screens[goal]!.full) return void (elsewhere = 0);
    if (++elsewhere < 3) return;
    elsewhere = 0;
    crossing = true;
    const { exit } = passage(world.area, seen.screens[goal]!.area);
    compagnon.goTo(exit, "run", () => {
      crossing = false;
      const target = seen.screens[goal]?.area;
      if (!target) return; // débranché entre-temps
      const { entry } = passage(world.area, target);
      screen = goal;
      world.area = target;
      compagnon.comeBack(entry);
    });
  };

  const show = (visible: boolean) => {
    drawn = "";
    if (visible) last = "";
    else {
      area = "";
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    return invoke("set_visible", { visible });
  };
  const reappear = () => {
    where = "desk";
    compagnon.comeBack(world.area.right + 100);
    void show(true);
  };

  const updateTray = () => void invoke("update_tray", { home, sound: settings.sound }).catch(console.error);
  const goToRoom = (paused: boolean) => {
    if (home) return; // déjà en chemin
    home = true;
    updateTray();
    sounds.stop();
    crossing = returning = false;
    const opened = room.send({ paused, area: world.area, walls: settings.walls, companion: who });
    opened.catch((e) => {
      console.error(e);
      home = false;
      updateTray();
      if (where === "room") reappear();
      else compagnon.cancelErrand();
    });
    compagnon.goTo(world.area.right + 100, "run", () => {
      where = "room";
      void show(false);
      opened.then(() => emit("room:entered"), () => {});
    });
  };

  /** Plein écran ou « Ne pas déranger » : il fait ce que l'utilisateur a choisi, puis revient. */
  const updateQuiet = () => {
    const now: Quiet = seen.screens[screen]?.full && settings.fullscreen !== "ignore" ? settings.fullscreen : seen.dnd ? settings.dnd : "ignore";
    if (now !== wanted) return void (wanted = now); // confirmé à la vérification suivante
    if (now === quiet || where === "tower" || compagnon.pressing) return;
    const before = quiet;
    quiet = now;
    if (before === "hide") {
      if (where === "hidden") reappear();
      else void emit("room:quiet", false);
    }
    if (before === "room" && sent) {
      sent = false;
      void emit("room:recall");
    }
    if (now === "hide") {
      menu.close();
      sounds.stop();
      if (where === "desk") {
        where = "hidden";
        crossing = returning = false;
        void show(false);
      }
      void emit("room:quiet", true); // la chambre, si elle est ouverte
    }
    if (now === "room" && where === "desk") {
      menu.close();
      sent = true;
      goToRoom(true);
    }
  };

  const toggleSound = () => {
    settings.sound = !settings.sound;
    apply();
    updateTray();
    menu.update(kindness(), !settings.sound);
    void emit("settings:saved", settings);
    void persist();
  };
  const openSettings = () => void invoke("open_window", { label: "settings" }).catch(console.error);
  const menu = new Menu(who, own, (order: Order) => {
    if (order === "quit") return void invoke("quit");
    if (order === "sound") return toggleSound();
    menu.close();
    if (order === "settings") openSettings();
    else if (order === "pause" || order === "room") goToRoom(order === "pause");
    else if (order === "tower") {
      sounds.stop();
      compagnon.command("tower");
      where = "tower"; // il attend sur place que la Tour soit prête
      tower.send({ x: compagnon.pos.x, area: world.area, sound: sounds.enabled, volume: settings.volume, size: settings.size, companion: who })
        .catch((e) => { console.error(e); where = "desk"; });
    } else if (order === "lien1" || order === "lien2") void invoke("open_link", { url: own?.liens[order === "lien1" ? 0 : 1].url }).catch(console.error);
    else compagnon.command(order);
  }, () => { compagnon.menuOpen = false; });

  await listen<string>("tray", ({ payload }) => {
    if (payload === "sound") toggleSound();
    else if (payload === "settings") openSettings();
    else if (home) void emit("room:recall");
    else if (where === "desk" && !compagnon.pressing) {
      menu.close();
      goToRoom(true);
    }
  });
  await listen("room:left", () => { // il ressort, ou renonce à entrer
    sent = home = false;
    updateTray();
    returning = true;
    if (where === "room") reappear();
    else compagnon.cancelErrand();
  });
  await listen("tower:shown", () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    area = "";
    // Vidée mais laissée en place : l'éloigner si tôt après le clic du menu rend l'interrupteur sourd (vu en test).
    void invoke("set_hit_area", { rects: [] });
  });
  await listen("tower:done", () => {
    last = drawn = "";
    where = "desk";
    compagnon.command("reward");
    void change();
  });
  /** Un autre compagnon prend la place : la page repart de zéro, une fois l'attraction finie. */
  const change = async () => {
    if (where === "tower" || await resolve(settings.companion) === who) return;
    sounds.stop();
    await persist();
    await emit("room:close");
    location.reload();
  };
  await listen<Partial<Settings>>("settings:change", ({ payload }) => {
    settings = normalize({ ...settings, ...payload, playful: compagnon.playful, nasty: compagnon.nasty });
    apply();
    updateTray();
    void persist();
    void change();
  });

  const openMenu = () => {
    if (menu.isOpen) return menu.close();
    const { left, top, right, bottom } = world.area, dx = compagnon.pos.x - FEET.x, dy = compagnon.pos.y - FEET.y;
    menu.open({ left: left - dx, top: top - dy, right: right - dx, bottom: bottom - dy }, kindness(), !settings.sound, compagnon.pos.y >= bottom);
    compagnon.menuOpen = true;
    compagnon.halt();
  };

  let pressed: Point | null = null;
  canvas.addEventListener("mousedown", async (e) => {
    if (e.button !== 0) return;
    pressed = { x: e.screenX, y: e.screenY };
    const mouse = await invoke<Point>("cursor");
    if (!pressed) return; // déjà relâché
    menu.close();
    crossing = false;
    compagnon.mouseDown(world.mouse = mouse);
  });
  window.addEventListener("mouseup", (e) => {
    if (e.button !== 0) return;
    pressed = null;
    compagnon.mouseUp();
  });
  window.addEventListener("contextmenu", (e) => { e.preventDefault(); openMenu(); });

  /** Il annonce une nouvelle version sur son panneau. Elle ne s'installe que par un clic dans les réglages. */
  let nextUpdate = Date.now() + 30_000;
  const lookForUpdate = async () => {
    if (!settings.updates || Date.now() < nextUpdate) return;
    nextUpdate = Date.now() + DAY;
    const found = await invoke<{ version: string } | null>("check_update").catch(() => null); // sans réseau, il réessaiera demain
    if (found && settings.updates) news.urgent = `Une mise à jour est disponible ! Va voir mes réglages.`;
  };

  const check = async () => {
    apply(); // l'heure tourne
    void lookForUpdate();
    if (news.urgent && where === "desk" && quiet === "ignore") compagnon.tell();
    updateQuiet();
    if (where !== "desk") return;
    if (settings.greet && wasIdle > AWAY && seen.idle < 3000) compagnon.greet();
    wasIdle = seen.idle;
    compagnon.music = settings.dance && quiet === "ignore" && await invoke<boolean>("music").catch(() => false);
    follow();
  };

  const step = async () => {
    const checking = clock % CHECK === 0;
    if (where !== "desk") {
      clock++;
      if (!checking) return;
      await refresh();
      return check();
    }
    // Personne ne regarde : une fois endormi, ou l'écran verrouillé, il attend le retour sans rien calculer.
    if (away && !compagnon.pressing && (seen.locked || (compagnon.state === "sleep" && compagnon.resting))) {
      await new Promise((r) => setTimeout(r, 480));
      await refresh();
      return check();
    }
    if (returning && compagnon.pos.x < world.area.right - 100) {
      returning = false;
      void emit("room:close");
    }
    if (compagnon.pressing) {
      world.mouse = await invoke<Point>("cursor");
      screen = screenAt(seen.screens, world.mouse); // on peut le poser sur un autre écran
      world.area = seen.screens[screen]?.area ?? world.area;
    } else if (compagnon.tracksMouse || checking || (compagnon.resting && mouseStill && !menu.isOpen ? clock % CHECK === 12 : clock % 5 === 0)) await refresh(); // 2 fois par seconde au repos, sinon 5
    if (checking) {
      await check();
      if (where !== "desk") return void clock++;
    }
    compagnon.tick(world);
    if (where !== "desk") return; // il vient de quitter le bureau
    const name = compagnon.anim?.name ?? null;
    if (name !== playing) {
      if (playing) sounds.stop();
      library.keepOnly(playing = name);
      if (name === "panneau") headline = news.next();
    }
    const x = Math.round(compagnon.pos.x - FEET.x), y = Math.round(compagnon.pos.y - FEET.y);
    if (last !== (last = `${x},${y}`)) await invoke("place", { x, y });
    const body = bodyRect(compagnon.rotation, compagnon.size);
    if (menu.isOpen && world.mouse) menu.watch({ x: world.mouse.x - x, y: world.mouse.y - y }, body);
    const rects = [...(compagnon.hanging ? [] : [body]), ...(menu.isOpen ? [menu.rect] : [])], shape = JSON.stringify(rects);
    if (area !== shape) await invoke("set_hit_area", { rects }).then(() => { area = shape; });
    for (const e of compagnon.effects) {
      if (e.type === "mood") void persist();
      else if (e.type === "sound") {
        if (!compagnon.music || !e.category.startsWith("anim_danse")) void sounds.play(e.category).catch(console.error); // sa musique couvrirait l'autre
      } else if (e.type === "moveWindow") await invoke("move_window", { id: e.id, x: e.x, y: e.y });
      else if (e.type === "moveMouse") await invoke("move_mouse", { x: e.x, y: e.y });
    }
    const half = clock >> 1, exact = compagnon.exact(clock++);
    // Inutile de redessiner la même image.
    const look = [compagnon.state, name, compagnon.anim?.frame, name && library.has(name), compagnon.headAngle.toFixed(1),
      compagnon.rotation.toFixed(1), compagnon.direction, compagnon.size, exact, ...(who === "perso" ? [compagnon.frame, half] : [])].join();
    if (look !== drawn) draw(base, library, compagnon, half, exact);
    drawn = look;
  };

  apply();
  updateTray();
  await every(TICK, step);
}
start().catch((e) => { document.title = String(e); console.error(e); });
