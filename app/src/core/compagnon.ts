// Comportement du compagnon. Aucune dépendance au DOM ni au système.
import { ANIMS, LISTS, type ListName } from "./anims.ts";
import type { Trick } from "../settings.ts";

export type Point = { x: number; y: number };
export type Rect = { left: number; top: number; right: number; bottom: number };
/** Fenêtres triées du premier plan vers l'arrière-plan. */
export type Win = Rect & { id: number; movable: boolean };
export type World = { area: Rect; mouse: Point | null; windows: Win[] };
export type State = "stand" | "walk" | "run" | "climb" | "drag" | "sleep" | "sadwalk"
  | "jump" | "climbScreen" | "catchWindow" | "eatmouse" | "toilet";
export type Effect =
  | { type: "moveWindow"; id: number; x: number; y: number }
  | { type: "moveMouse"; x: number; y: number }
  | { type: "sound"; category: string }
  | { type: "mood" }; // le caractère a changé : à sauvegarder

type Event = "jump" | "climb" | "catch" | "throw" | "wake" | { drag: number };
type Action = { goto?: number; loop?: true; tolerance?: number; event?: Event };
type Clip = { total: number; labels: Record<string, number>; actions: Record<number, Action> };

// Images-clés et actions ("climb" est la course à quatre pattes).
export const CLIPS: Record<State, Clip> = {
  stand: { total: 19, labels: {}, actions: { 10: { loop: true } } },
  walk: { total: 12, labels: {}, actions: {} },
  run: { total: 16, labels: { walk: 12 }, actions: { 11: { goto: 1, loop: true }, 16: { loop: true } } },
  climb: { total: 15, labels: { walk: 4, up: 12 }, actions: { 11: { goto: 4, loop: true, tolerance: 64 } } },
  drag: { total: 36, labels: { floor: 29 }, actions: { 21: { goto: 1 }, 36: { loop: true } } },
  sleep: { total: 127, labels: { loop: 71, stand: 120 }, actions: { 7: { event: "wake" }, 114: { goto: 71, loop: true } } },
  sadwalk: { total: 16, labels: {}, actions: {} },
  jump: { total: 62, labels: { catch: 23, up: 59 }, actions: { 14: { event: "jump" }, 31: { goto: 30 } } },
  climbScreen: {
    total: 36, labels: { glisse: 16, floor: 27 },
    actions: { 6: { event: "climb" }, 15: { goto: 7 }, 21: { goto: 20 } },
  },
  catchWindow: {
    total: 60, labels: { fall: 49 },
    actions: { 15: { event: "catch" }, 33: { event: { drag: 5.85 } }, 39: { event: { drag: 13.05 } }, 44: { event: { drag: 6.3 } } },
  },
  eatmouse: { total: 93, labels: { catch: 16 }, actions: { 5: { event: "jump" }, 86: { event: "throw" } } },
  toilet: { total: 26, labels: {}, actions: { 7: { goto: 1 } } },
};

const TIRED_MAX = 4000;
const BORED_MAX = 10;
const CATCH_Y = 85; // de ses mains à ses pieds quand il tient la souris
const INFO_EVERY = 15 * 60 * 25; // pas plus d'une info spontanée par quart d'heure
const MEMORY = 30 * 25; // il relie une félicitation à une action pendant 30 s
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class Compagnon {
  pos: Point;
  direction: 1 | -1 = 1;
  state: State = "stand";
  frame = 1;
  headAngle = 0;
  /** Inclinaison en degrés, quand il grimpe. */
  rotation = 0;
  /** Animation en cours, prioritaire sur l'état. */
  anim: { name: string; frame: number } | null = null;
  playful = 5;
  nasty = 5;
  /** Bêtises permises ; « mouse » et « window » déplacent vraiment la souris et les fenêtres. */
  allowed: Record<Trick, boolean> = { walls: true, screen: true, jump: true, mouse: false, window: false };
  /** Fréquence des bêtises : 0 jamais, 1 normale. */
  mischief = 1;
  /** Taille à l'écran, 1 normale. */
  size = 1;
  /** « Fais ton show » devient une scène de bataille (bonshommes bâtons seulement). */
  duel = false;
  /** Il reste couché : la nuit, ou pour ne pas déranger. */
  calm = false;
  /** De la musique joue : il a envie de danser. */
  music = false;
  menuOpen = false;
  /** Répond faux tant que l'animation n'est pas chargée. */
  ready: (anim: string) => boolean = () => true;
  tired = 0;
  sleepy = 0;
  bored = 0;
  falling = false;
  pressing = false;
  dragging = false;
  private shakes = 0;
  private shakeSide = 0; // sens du dernier geste vif
  private shakeAge = 0; // depuis combien d'images
  effects: Effect[] = [];

  private speedX = 3;
  private speedY = 0;
  private moving: -1 | 0 | 1 = 0;
  private destX: number;
  private wasMoving = false;
  private frameCount = 0;
  private playCount = 1;
  private shown: State = "stand";
  private steady = 0; // pas écoulés depuis le dernier changement d'état
  private press: Point = { x: 0, y: 0 };
  private wanderX: number;
  private world: World;
  private rnd: () => number;
  /** Dans sa chambre : il suit la souris, sans s'ennuyer ni faire de bêtises. */
  private indoors: boolean;
  private errand: { x: number; state: "run" | "toilet"; done: () => void } | null = null;
  private lastInfo = 0;

  private pending: Effect[] = []; // demandés entre deux images, par le menu
  private animClock = 0;
  private animRepeats = 0;
  private lastPlayed: Partial<Record<ListName, string>> = {};
  private ticks = 0;
  private lastAction: { kind: "good" | "bad"; at: number } | null = null;
  private uselessRewards = 0;

  /** Murs et plafond : 0 vers le mur, 1 montée, 2 plafond, 3 descente. Écran : -1 élan, -2 montée, -3 glissade. */
  private climbing: number | null = null;
  private climbAngle = 0;
  private destY = 0;

  private jumping = false;
  private jumpStarted = false;
  private jumpCaught = false;
  private jumpWon = false;
  private jumpK = 0;
  private jumpCount = 0;
  private throwing = false;
  private caught: Win | null = null;

  constructor(world: World, rnd: () => number = Math.random, indoors = false) {
    this.indoors = indoors;
    this.world = world;
    this.rnd = rnd;
    this.pos = { x: world.area.left + 100, y: world.area.bottom };
    this.destX = this.pos.x;
    this.wanderX = this.pos.x;
  }

  private get hands(): number { return CATCH_Y * this.size; }

  /** Il lui faut alors une position de souris fraîche à chaque image. */
  get tracksMouse(): boolean {
    return this.pressing || this.jumping;
  }

  /** Immobile ou endormi depuis un moment. */
  get resting(): boolean {
    return this.steady > 5 && !this.anim && !this.moving && (this.state === "stand" || (this.state === "sleep" && this.frame > 26 && this.frame < 119));
  }

  /**
   * Image et horloge avec leur fraction, pour dessiner entre deux images. `ticks` : pas écoulés.
   * Au repos il respire à 4 images par seconde, endormi à 3 : inutile de redessiner plus souvent.
   */
  exact(ticks: number): [number, number] {
    if (this.anim) return [Math.min(ANIMS[this.anim.name]!.total, this.anim.frame + this.animClock), ticks / 2];
    if (this.resting) return this.state === "stand" ? [1, Math.floor(ticks / 6) * 3] : [this.frame > 40 ? 60 : 30, Math.floor(ticks / 8) * 4];
    const held = CLIPS[this.state].actions[this.frame + 1]?.goto === this.frame; // il attend sur cette image
    return [this.frame + (held || this.playCount % 2 === 0 ? 0 : 0.5), ticks / 2];
  }

  /** À appeler 25 fois par seconde. */
  tick(world: World): void {
    this.world = world;
    this.effects = this.pending;
    this.pending = [];
    this.ticks++;
    if (this.indoors) this.bored = this.tired = this.sleepy = 0;
    const free = !this.pressing && !this.falling && !this.jumping && this.climbing === null;
    if (this.errand && free && !this.moving && !this.menuOpen) this.startErrand();
    if (++this.frameCount % 5 === 0 && free) this.checkSupport();
    if (this.moving) this.stepMove();
    else if (this.climbing !== null) this.stepScreen();
    else if (this.pressing) this.stepDrag();
    else if (this.falling) this.stepFall();
    else if (this.jumping) this.stepJump();
    if (this.climbing === null && this.rotation) this.rotation = Math.abs(this.rotation) < 2 ? 0 : this.rotation * 0.7;
    this.updateHead();
    this.steady = this.state === this.shown ? this.steady + 1 : 0;
    this.shown = this.state;
    if (this.falling) return;
    if (this.anim) this.stepAnim();
    else this.stepClip();
  }

  /** Va en courant à un endroit précis, même hors de l'écran ; repart s'il est interrompu. */
  goTo(x: number, state: "run" | "toilet", done: () => void): void {
    if (!this.falling && !this.pressing) this.stopTricks();
    this.errand = { x, state, done };
  }

  cancelErrand(): void {
    this.errand = null;
    if (this.moving) this.reset();
  }

  /** Réapparaît au sol et rejoint la souris. */
  comeBack(x: number): void {
    this.errand = null;
    this.stopTricks();
    this.tired = this.sleepy = 0;
    this.pos = { x, y: this.world.area.bottom };
    this.setState("stand");
    this.runTo(this.target());
  }

  private startErrand(): void {
    const { x, state } = this.errand!;
    this.anim = null;
    this.speedX = 8;
    this.setState(state);
    this.destX = x;
    this.direction = this.moving = x < this.pos.x ? -1 : 1;
  }

  mouseDown(p: Point): void {
    this.pressing = true;
    this.dragging = this.wasMoving = false;
    this.press = { ...p };
    this.stopTricks();
    this.setState("stand");
  }

  /** Joue une animation de la liste, sans répéter la précédente. */
  play(list: ListName, kind?: "good" | "bad"): void {
    const names = LISTS[list];
    let name: string;
    do name = names[this.random(names.length)]!; while (names.length > 1 && name === this.lastPlayed[list]);
    this.lastPlayed[list] = name;
    this.moving = 0;
    this.setState("stand");
    this.bored = 0;
    this.anim = { name, frame: 1 };
    this.animClock = this.animRepeats = 0;
    if (kind) this.remember(kind);
  }

  /** S'arrête sur place, à l'ouverture du menu. */
  halt(): void {
    if (this.falling || this.pressing || this.jumping || this.climbing !== null) return;
    this.anim = null;
    this.moving = 0;
    this.setState("stand");
  }

  /** Ordre du menu : « Fais ton show », « Féliciter » ou « Gronder ». */
  command(order: "show" | "reward" | "blame" | "info" | "tower"): void {
    this.menuOpen = false;
    if (this.falling || this.pressing) return;
    this.stopTricks();
    if (this.pos.y > this.world.area.bottom) this.pos.y = this.world.area.bottom;
    if (order === "show") return this.play(this.duel ? "duel" : "show", "good");
    if (order === "info") return this.showInfo();
    if (order === "tower") { // jouée ailleurs ; il est félicité au retour
      this.halt();
      return this.remember("good");
    }
    this.judge(order);
    this.play(order);
  }

  /** Il s'étire et sourit au retour de l'utilisateur, s'il n'a rien de mieux à faire. */
  greet(): void {
    if (this.calm || this.menuOpen || this.errand || this.anim || !["stand", "sleep"].includes(this.state)) return;
    this.tired = this.sleepy = 0;
    this.play("greet");
  }

  /** Il a une nouvelle à annoncer : il attend d'être libre. Le panneau la reprend sinon à la prochaine info. */
  tell(): void {
    if (this.calm || this.menuOpen || this.errand || this.anim || this.pressing || this.falling || this.hanging || this.state !== "stand") return;
    const { left, right } = this.world.area, margin = 110 * this.size, x = clamp(this.pos.x, left + margin, right - margin);
    if (Math.abs(x - this.pos.x) < 1) this.showInfo();
    else this.goTo(x, "run", () => this.showInfo()); // au bord, le panneau dépasserait de l'écran
  }

  private showInfo(): void {
    this.lastInfo = this.ticks;
    this.play("info", "good");
    this.direction = 1; // sinon le texte serait à l'envers
  }

  private judge(order: "reward" | "blame"): void {
    const last = this.lastAction;
    this.lastAction = null;
    if (last && this.ticks - last.at < MEMORY) {
      if (last.kind === "bad") order === "reward" ? this.changeMood(1, 1) : this.changeMood(0, -2);
      else order === "reward" ? this.changeMood(1, -1) : this.changeMood(-1, 1);
    } else if (order === "blame") this.changeMood(-1, 1); // grondé sans raison
    else if (++this.uselessRewards && this.playful < 4) this.changeMood(1, -1);
    else if (this.uselessRewards > 2) { // félicité pour rien : il se lasse
      this.uselessRewards = 0;
      this.changeMood(-1, 0);
    }
  }

  private changeMood(playful: number, nasty: number): void {
    this.playful = clamp(this.playful + playful, 1, 10);
    this.nasty = clamp(this.nasty + nasty, 1, 10);
    this.pending.push({ type: "mood" });
  }

  private remember(kind: "good" | "bad"): void {
    this.lastAction = { kind, at: this.ticks };
  }

  private stopTricks(): void {
    this.jumping = this.jumpCaught = this.jumpStarted = this.jumpWon = this.throwing = this.falling = false;
    this.climbing = null;
    this.rotation = 0;
    this.moving = 0;
    this.speedX = this.speedY = 0;
    this.anim = null;
  }

  mouseUp(): void {
    if (!this.pressing) return;
    if (this.dragging && this.staysOnMouse()) this.grabMouse();
    else this.setFalling();
  }

  /** Il pend à la souris : la page laisse alors passer les clics à travers lui. */
  get hanging(): boolean { return this.jumping && this.jumpCaught && this.state === "jump"; }

  /** Relâché en l'air, il reste accroché ; lancé d'un geste vif ou posé juste au-dessus d'un appui, il tombe. */
  private staysOnMouse(): boolean {
    const m = this.world.mouse, { bottom } = this.world.area, { x, y } = this.pos;
    if (!m || this.calm || m.y >= bottom - 150 || Math.hypot(this.speedX, this.speedY) > 25) return false;
    const below = (top: number) => top >= y - 10 && top - y < 60;
    return !below(bottom) && !this.world.windows.some((w, i) => x > w.left && x < w.right && w.top > 60 && below(w.top) && this.topVisibleAt(i, x));
  }

  private grabMouse(): void {
    this.pressing = this.dragging = this.falling = false;
    this.jumping = this.jumpStarted = this.jumpCaught = true;
    this.jumpWon = this.throwing = false;
    this.jumpCount = this.speedX = this.speedY = 0;
    this.shakes = this.shakeSide = this.shakeAge = 0;
    this.setState("jump");
    this.gotoFrame("catch");
    const m = this.world.mouse!;
    this.pos = { x: m.x, y: m.y + this.hands };
  }

  /** Trois allers-retours vifs de suite : on le secoue. */
  private shaken(dx: number): boolean {
    if (++this.shakeAge > 12) this.shakes = this.shakeSide = 0;
    const side = Math.abs(dx) > 12 ? Math.sign(dx) : 0;
    if (side && side !== this.shakeSide) {
      if (this.shakeSide) this.shakes++;
      this.shakeSide = side;
      this.shakeAge = 0;
    }
    return this.shakes >= 3;
  }

  private random(n: number): number {
    return Math.floor(this.rnd() * n);
  }

  /** Sans souris globale (pas d'extension), le compagnon suit un point de promenade aléatoire. */
  private get mouse(): Point {
    return this.world.mouse ?? { x: this.wanderX, y: this.world.area.bottom };
  }

  private topVisibleAt(index: number, x: number): boolean {
    const y = this.world.windows[index]!.top;
    return !this.world.windows.slice(0, index)
      .some((w) => x > w.left && x < w.right && y >= w.top && y < w.bottom);
  }

  private checkSupport(): void {
    if (this.pos.y === this.world.area.bottom) return;
    const { x, y } = this.pos;
    const held = this.world.windows.some((w, i) =>
      x > w.left - 10 && x < w.right + 10 && Math.abs(y - w.top) < 2 && w.top > 30 && this.topVisibleAt(i, x));
    if (held) return;
    this.wasMoving = this.moving !== 0;
    this.speedX = this.speedX * 2 * this.moving;
    this.speedY = -60;
    this.moving = 0;
    this.setState("drag");
    this.setFalling();
  }

  private stepMove(): void {
    this.tired += this.speedX;
    const reachedX = Math.abs(this.pos.x - this.destX) < this.speedX;
    this.pos.x += this.speedX * this.moving;
    // Sa dernière foulée peut dépasser l'arrivée : dans la chambre, il traverserait le mur.
    if (this.indoors && !this.errand) this.pos.x = clamp(this.pos.x, this.world.area.left, this.world.area.right);
    if (this.climbing !== null) this.stepWalls(reachedX);
    else if (this.errand && reachedX) {
      const { x, done } = this.errand;
      this.pos.x = x;
      this.errand = null;
      this.reset();
      done();
    }
  }

  /** Tour de l'écran : mur, plafond, puis l'autre mur, ou chute depuis le plafond. */
  private stepWalls(reachedX: boolean): void {
    const { left, right, top, bottom } = this.world.area;
    const onLeft = this.pos.x < (left + right) / 2;
    const gripWall = (y: number, destY: number) => {
      this.speedX = 0;
      this.speedY = 8;
      this.pos = { x: onLeft ? left : right, y };
      this.destY = destY;
      this.rotation = onLeft ? 90 : -90;
    };
    if (this.climbing === 0 && reachedX) {
      this.climbing = 1;
      gripWall(bottom - 40, top + 40);
      this.direction = this.moving = onLeft ? -1 : 1;
    } else if (this.climbing === 2 && reachedX) {
      if (this.pos.x <= left + 50 || this.pos.x >= right - 50) {
        this.climbing = 3;
        gripWall(top + 40, bottom - 40);
      } else {
        this.climbing = null;
        this.moving = 0;
        this.speedX = this.speedY = 0;
        this.setState("drag");
        this.setFalling();
      }
    } else if (this.climbing === 1 || this.climbing === 3) {
      this.tired += this.speedY;
      this.pos.y += Math.sign(this.destY - this.pos.y) * this.speedY;
      if (Math.abs(this.pos.y - this.destY) >= this.speedY) return;
      if (this.climbing === 1) {
        this.climbing = 2;
        this.speedY = 0;
        this.speedX = 8;
        this.moving = onLeft ? 1 : -1;
        this.pos = { x: onLeft ? left + 40 : right - 40, y: top };
        this.destX = onLeft ? right - 40 : left + 40;
        this.rotation = onLeft ? 180 : -180;
        const m = this.world.mouse;
        if (m && this.random(10) < this.nasty && m.x > left + 100 && m.x < right - 100) this.destX = m.x;
        else if (this.random(10) < this.playful) this.destX = left + 100 + this.random(right - left - 200);
        if ((this.destX - this.pos.x) * this.moving < 0) this.destX = onLeft ? right - 40 : left + 40;
      } else {
        this.climbing = null;
        this.speedY = 0;
        this.rotation = 0;
        this.pos = { x: onLeft ? left + 40 : right - 40, y: bottom };
        this.runTo(this.mouse.x);
        this.gotoFrame("walk");
      }
    }
  }

  /** Il grimpe sur la vitre de l'écran, puis glisse. */
  private stepScreen(): void {
    const { top, bottom } = this.world.area;
    if (this.climbing === -3) {
      this.rotation *= 0.7;
      if (this.speedY < 8) this.speedY += 0.1;
      this.pos.y += this.speedY;
      if (this.pos.y < bottom) return;
      this.pos.y = bottom;
      this.climbing = null;
      this.speedY = 0;
      this.gotoFrame("floor");
    } else if (this.pos.y < top + 100) {
      this.climbing = -3;
      this.speedY = 0;
      this.gotoFrame("glisse");
    } else if (this.climbing === -2) {
      const swing = Math.sin(((this.climbAngle += 3) * Math.PI) / 180);
      this.pos.y -= 5;
      this.pos.x += swing;
      this.rotation = 10 * swing;
    }
  }

  private climbToWalls(): void {
    const { left, right } = this.world.area;
    if (this.pos.x < left + 40 || this.pos.x > right - 40) return;
    this.climbing = 0;
    this.speedX = 8;
    this.setState("climb");
    this.moveTo(this.pos.x < (left + right) / 2 ? left + 40 : right - 40);
  }

  private climbToScreen(): void {
    if (this.mouse.y > this.world.area.bottom - 150) return;
    this.moving = 0;
    this.climbing = -1;
    this.setState("climbScreen");
  }

  private jumpToMouse(mode: "jump" | "eatmouse"): void {
    const m = this.world.mouse!, y = m.y + this.hands;
    if (y > this.world.area.bottom - 150 || Math.abs(m.x - this.pos.x) > 300) return;
    this.destX = m.x;
    this.destY = y;
    this.direction = m.x < this.pos.x ? -1 : 1;
    this.jumping = true;
    this.jumpStarted = this.jumpCaught = this.jumpWon = this.throwing = false;
    this.jumpK = 0.2;
    this.jumpCount = 0;
    this.speedX = (m.x - this.pos.x) / 14;
    this.setState(mode);
  }

  private mouseIsAt(x: number, y: number): boolean {
    const m = this.world.mouse;
    return !!m && Math.abs(x - m.x) < 15 && Math.abs(y - this.hands - m.y) < 10;
  }

  private stepJump(): void {
    if (this.jumpCaught) return this.state === "eatmouse" ? this.eatMouse() : this.hangOnMouse();
    if (!this.jumpStarted) return;
    if (this.jumpK < 0.9) this.jumpK += 0.02;
    this.speedY = (this.destY - this.pos.y) * this.jumpK;
    this.pos.x += this.speedX;
    this.pos.y += this.speedY;
    if (Math.abs(this.destY - this.pos.y) >= 1) return;
    if (this.mouseIsAt(this.pos.x, this.pos.y)) {
      this.jumpCaught = true;
      this.gotoFrame("catch");
      this.remember("bad");
      if (this.state === "eatmouse") this.speedY = 0;
    } else this.letGo(this.speedX, this.speedY);
  }

  private letGo(speedX: number, speedY: number): void {
    this.jumping = this.jumpCaught = false;
    this.falling = true;
    this.speedX = speedX;
    this.speedY = speedY;
    this.setState("drag");
  }

  /** Il pend à la souris et la tire vers le bas ; on s'en défait en la secouant. */
  private hangOnMouse(): void {
    const { bottom } = this.world.area, m = this.world.mouse;
    if (!m) return this.letGo(0, 0);
    if (m.y >= bottom - 120) {
      this.jumpWon = true;
      return this.letGo(0, 0);
    }
    const dx = m.x - this.pos.x, dy = m.y + this.hands - this.pos.y, moved = Math.hypot(dx, dy);
    if (moved > 100 || this.shaken(dx) || ++this.jumpCount > 250) return this.letGo(clamp(dx / 3, -60, 60), clamp(dy / 3, -60, 60));
    if (Math.abs(dx) > 20) {
      this.direction = dx < 0 ? -1 : 1;
      this.gotoFrame("catch");
    } else if (moved < 5 && this.allowed.mouse) {
      this.speedX = Math.abs(this.speedX) < 1 ? 0 : this.speedX * 0.9;
      this.effects.push({ type: "moveMouse", x: m.x + this.speedX, y: m.y + 3 });
    }
    this.pos = { x: m.x, y: m.y + this.hands };
  }

  private eatMouse(): void {
    const { bottom } = this.world.area;
    if (this.pos.y + this.speedY >= bottom) {
      this.pos.y = bottom;
      this.throwing = true;
    } else {
      this.pos.y += this.speedY;
      this.speedY += 2;
      this.gotoFrame("catch");
    }
    this.effects.push({ type: "moveMouse", x: this.pos.x, y: this.pos.y - this.hands + 30 });
  }

  private onEvent(event: Event): void {
    if (event === "wake") {
      if (this.random(2)) this.effects.push({ type: "sound", category: "reveil" });
    } else if (event === "climb") {
      this.climbing = -2;
      this.climbAngle = this.random(2) * 180;
    } else if (event === "jump") {
      if (!this.jumping || this.jumpStarted) return;
      if (this.mouseIsAt(this.destX, this.destY)) this.jumpStarted = true;
      else { // la souris a bougé : il renonce
        this.jumping = false;
        if (this.state === "jump") this.gotoFrame("up");
        else this.reset();
      }
    } else if (event === "throw") {
      if (!this.throwing) return;
      this.effects.push({ type: "moveMouse", x: this.pos.x + 50 * this.direction, y: this.pos.y - this.hands + 10 });
      this.jumping = this.jumpCaught = this.throwing = false;
    } else if (event === "catch") {
      const x = this.pos.x, y = this.pos.y - 190;
      this.caught = this.world.windows.find((w) => w.left < x && w.right > x && w.top < y && w.bottom > y) ?? null;
      if (!this.caught?.movable || this.caught.top <= 0) {
        this.caught = null;
        this.gotoFrame("fall");
      }
    } else {
      const w = this.world.windows.find((v) => v.id === this.caught?.id);
      if (!w) return;
      const dy = Math.round(event.drag);
      w.top += dy;
      w.bottom += dy;
      this.effects.push({ type: "moveWindow", id: w.id, x: w.left, y: w.top });
    }
  }

  private stepAnim(): void {
    const { name } = this.anim!;
    if (!this.ready(name)) return;
    const anim = ANIMS[name]!;
    this.animClock += (anim.fps ?? 12.5) / 25;
    if (this.animClock < 1) return;
    this.animClock -= 1;
    if (this.anim!.frame >= anim.total) {
      this.anim = null;
      return this.reset();
    }
    const frame = ++this.anim!.frame;
    for (const cue of anim.cues ?? [])
      if (cue.frame === frame && this.rnd() < (cue.chance ?? 1)) this.effects.push({ type: "sound", category: cue.sound });
    if (anim.repeat?.at === frame && this.animRepeats < anim.repeat.times) {
      this.animRepeats++;
      this.anim!.frame = anim.repeat.to;
    }
    if (anim.loops?.includes(frame)) this.chase(this.target());
  }

  private stepDrag(): void {
    const m = this.mouse;
    const dx = m.x - this.press.x, dy = m.y - this.press.y;
    if (!this.dragging) {
      if (Math.abs(dx) <= 4 && Math.abs(dy) <= 4) return;
      this.dragging = true;
      this.setState("drag");
      this.effects.push({ type: "sound", category: "cris" });
    }
    // Sans cela, l'élan serait gardé même souris immobile : il partait au loin quand on le posait.
    this.speedX = dx;
    this.speedY = dy;
    this.pos.x += dx;
    this.pos.y += dy;
    this.press = { ...m };
  }

  private stepFall(): void {
    const { area, windows } = this.world;
    const prevY = this.pos.y;
    this.speedX *= 0.95;
    this.speedY += 8;
    this.pos.x = clamp(this.pos.x + this.speedX, area.left, area.right);
    this.pos.y += this.speedY;
    const candidates = windows
      .map((w, i) => ({ w, i }))
      .filter(({ w, i }) => this.pos.x > w.left && this.pos.x < w.right && w.top > 60 && w.top < area.bottom
        && prevY < w.top && this.pos.y >= w.top && this.topVisibleAt(i, this.pos.x))
      .sort((a, b) => a.w.top - b.w.top);
    const hit = candidates[0]?.w;
    if (hit) {
      let top = hit.top;
      if (this.allowed.window && hit.movable) {
        top += Math.trunc(this.speedY / 4);
        this.effects.push({ type: "moveWindow", id: hit.id, x: hit.left, y: top });
        hit.bottom += top - hit.top;
        hit.top = top;
      }
      this.land(top);
    } else if (this.pos.y > area.bottom) {
      this.land(area.bottom);
      if (this.jumpWon) {
        this.jumpWon = false;
        this.play("trick", "bad");
      }
    } else if (this.allowed.mouse) this.grabMouseInFall(prevY);
  }

  /** Une fois sur deux, il se rattrape à la souris au passage. */
  private grabMouseInFall(prevY: number): void {
    const m = this.world.mouse;
    if (!m || this.random(2) || m.y >= this.world.area.bottom - 150) return;
    const y = m.y + this.hands;
    if (Math.abs(m.x - this.pos.x) >= 30 || Math.abs(prevY - y) >= this.speedY || this.pos.y <= m.y) return;
    this.grabMouse();
    this.remember("bad");
  }

  private land(y: number): void {
    this.pos.y = y;
    this.pos.x = clamp(this.pos.x, this.world.area.left, this.world.area.right);
    this.falling = false;
    if (this.speedY > 40) this.gotoFrame("floor");
    else this.reset();
    this.speedY = 0;
    if (this.state === "stand" && this.wasMoving) {
      this.wasMoving = false;
      if (Math.abs(this.destX - this.pos.x) > 200) this.runTo(this.destX);
      else this.walkTo(this.destX);
    }
  }

  private updateHead(): void {
    if (this.state !== "stand" || this.anim) { this.headAngle = 0; return; }
    const m = this.mouse;
    let a = (Math.atan2(m.y - this.pos.y + 100, m.x - this.pos.x) * 180) / Math.PI;
    if (this.direction < 0) {
      a = 180 - a;
      if (a > 180) a -= 360;
    }
    this.headAngle = clamp(a, -80, 60) / 9;
  }

  /** Les animations avancent une fois sur deux (12,5 images/s). */
  private stepClip(): void {
    if (this.playCount++ % 2 === 0) return;
    const clip = CLIPS[this.state];
    if (this.frame < clip.total) {
      this.frame++;
      const action = clip.actions[this.frame];
      if (action?.goto) this.frame = action.goto;
      if (action?.event) this.onEvent(action.event);
      if (action?.loop) this.onLoop(action.tolerance);
      return;
    }
    const { state, frame } = this;
    this.onLoop();
    if (this.state !== state || this.frame !== frame) return;
    if (state === "sleep") this.reset();
    else this.frame = 1;
  }

  private onLoop(tolerance?: number): void {
    if (this.pressing || this.falling || this.jumping || this.climbing !== null) return;
    const atEnd = this.frame === CLIPS[this.state].total;
    switch (this.state) {
      case "stand":
        this.tired = Math.max(this.tired - 200, 0);
        this.bored++;
        if (this.menuOpen || this.errand) return;
        if (this.calm) {
          if (this.bored > 1) this.setState("sleep");
          return;
        }
        if (!this.world.mouse && this.bored === 6) {
          const { left, right } = this.world.area;
          this.wanderX = left + 50 + this.random(right - left - 250);
        }
        if (this.idle()) return;
        break;
      case "sleep":
        if (this.calm && !this.menuOpen && !this.errand) return;
        this.sleepy = Math.max(this.sleepy - 0.1, 0);
        this.tired = Math.max(this.tired - 400, 0);
        if (this.menuOpen || (this.tired <= 0 && this.sleepy <= 2)) this.reset();
        return;
      case "run":
        this.sleepy += 0.1;
        break;
      case "climb":
        this.sleepy += 0.1;
        if (atEnd) this.reset();
        break;
      case "drag":
      case "jump":
      case "eatmouse":
      case "climbScreen":
      case "catchWindow":
        if (atEnd) this.reset();
        break;
    }
    if (this.errand) return;
    const target = this.target();
    if (this.moving) this.followTarget(target, tolerance);
    else if (this.state === "stand") this.chase(target);
  }

  /** Va vers la cible s'il en a envie ; quand il boude, il part parfois en traînant les pieds. */
  private chase(target: number): void {
    const far = Math.abs(target - this.pos.x);
    if (this.menuOpen || this.calm || this.tired >= TIRED_MAX / 2 || far <= 30) return;
    const { anim } = this;
    this.anim = null;
    if (this.random(10) < this.playful) far > 300 ? this.runTo(target) : this.walkTo(target);
    else if (!anim && this.random(4) > this.playful) this.sadWalk(target);
    else this.anim = anim;
  }

  private pick(ideas: (() => void)[], kind: "good" | "bad"): boolean {
    if (!ideas.length) return false;
    this.remember(kind);
    ideas[this.random(ideas.length)]!();
    return true;
  }

  /** Ce qu'il invente quand il s'ennuie. Répond vrai s'il a trouvé à s'occuper. */
  private idle(): boolean {
    const { world, bored } = this;
    if (this.music && bored >= 2 && !this.random(3)) {
      this.play("dance", "good");
      return true;
    }
    if (bored === 2 && this.random(10) < this.playful) {
      this.play("happy", "good");
      this.bored = 5;
      return true;
    }
    if (bored === BORED_MAX) {
      if (this.random(6)) {
        if (!this.random(4)) return false;
        this.play("annoyed", "good");
        this.bored = BORED_MAX;
      } else if (this.playful < 3) this.sadWalk();
      else if (this.random(4)) this.play("show", "good");
      else return false;
      return true;
    }
    if (bored <= BORED_MAX) return false;
    this.sleepy += 0.1;
    if (this.sleepy > 5) {
      this.setState("sleep");
      return true;
    }
    if (this.pos.y !== world.area.bottom) return true; // sur une fenêtre, il reste sage
    if (!this.random(3) && this.ticks - this.lastInfo > INFO_EVERY) {
      this.showInfo();
      return true;
    }
    const { allowed } = this;
    if (this.random(10) < this.nasty * this.mischief) {
      const tricks: (() => void)[] = [];
      if (allowed.walls) tricks.push(() => this.climbToWalls());
      if (world.mouse) {
        const near = Math.abs(world.mouse.x - this.pos.x) < 200;
        if (allowed.jump) tricks.push(() => this.jumpToMouse("jump"));
        if (allowed.mouse && near) tricks.push(() => this.jumpToMouse("eatmouse"));
        if (allowed.window) tricks.push(() => this.setState("catchWindow"));
      }
      if (this.pick(tricks, "bad")) return true;
    }
    if (this.mischief && this.random(10) < this.playful) {
      const games: (() => void)[] = [];
      if (allowed.screen) games.push(() => this.climbToScreen());
      if (allowed.walls) games.push(() => this.climbToWalls());
      if (this.pick(games, "good")) return true;
    }
    return false;
  }

  /** Il ne s'approche pas trop du bord droit de l'écran, sauf dans sa chambre. */
  private get margin(): number { return this.indoors ? 0 : 200; }

  /** Il vise la souris, ou s'arrête 150 px à côté quand elle est en hauteur. */
  private target(): number {
    const { area } = this.world, m = this.mouse;
    let x = m.x;
    if (m.y <= area.bottom - 150) x += m.x < this.pos.x ? 150 : -150;
    return clamp(x, area.left + 50, area.right - this.margin);
  }

  private followTarget(target: number, tolerance?: number): void {
    if (Math.abs(target - this.destX) > 30) {
      if ((this.state === "run" || this.state === "climb") && this.speedX > 3) this.runTo(target);
      else if (this.state === "walk") this.walkTo(target);
      else if (this.state === "sadwalk") this.sadWalk(target);
    }
    this.tired += this.speedX * 2;
    const reach = tolerance ?? CLIPS[this.state].total * this.speedX + 5;
    const left = Math.abs(this.pos.x - this.destX);
    if (left < reach) {
      if (this.state === "climb") {
        this.speedX = 0;
        this.gotoFrame("up");
      } else this.reset();
    } else if (this.state === "run" && left < 300) this.walkTo(this.destX);
    else if (this.state === "walk" && left > 300) this.runTo(this.destX);
  }

  private walkTo(x: number): void {
    this.speedX = 3;
    if (this.state === "run" && this.frame < CLIPS.run.total) this.gotoFrame("walk");
    else if (this.state === "climb" && this.frame < CLIPS.climb.total) this.gotoFrame("up");
    else this.setState("walk");
    this.moveTo(x);
  }

  private runTo(x: number): void {
    this.speedX = 8;
    if (this.state !== "run" && this.state !== "climb") this.setState(this.indoors || this.random(3) ? "run" : "climb");
    this.moveTo(x);
  }

  private sadWalk(x?: number): void {
    const { left, right } = this.world.area;
    const mid = (left + right) / 2, offset = this.random((right - left) / 2 - 200);
    this.speedX = 2;
    this.setState("sadwalk");
    this.moveTo(x ?? (this.pos.x > mid ? mid - offset : mid + offset));
  }

  private moveTo(x: number): void {
    const { left, right } = this.world.area;
    this.destX = clamp(x, left + 50, this.climbing === null ? right - this.margin : right);
    this.direction = this.destX < this.pos.x ? -1 : 1;
    this.moving = this.direction;
  }

  private reset(): void {
    this.direction = this.mouse.x < this.pos.x ? -1 : 1;
    this.moving = 0;
    if (this.state === "sleep") {
      if (this.frame < CLIPS.sleep.total - 10) this.gotoFrame("stand");
      else this.setState("stand");
    } else this.setState(this.sleepy > 10 && !this.menuOpen ? "sleep" : "stand");
  }

  private setFalling(): void {
    this.pressing = this.dragging = false;
    this.falling = true;
    this.speedX *= 0.5;
    this.speedY *= 0.5;
  }

  private setState(name: State): void {
    if (this.state === name) return;
    if (name !== "stand") this.bored = 0;
    this.state = name;
    this.frame = 1;
    this.playCount = 1;
  }

  private gotoFrame(label: string): void {
    this.frame = CLIPS[this.state].labels[label] ?? 1;
  }
}
