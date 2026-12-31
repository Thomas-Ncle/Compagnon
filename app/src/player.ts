// Lecteur Canvas 2D des animations vectorielles de web/anims
type Matrix = [number, number, number, number, number, number];
type Op =
  | ["f", string, number, string]
  | ["g", "l" | "r", Matrix, [number, string, number][], string]
  | ["b", number, Matrix, string]
  | ["s", string, number, number, string];
/** élément, matrice, transparence, puis au besoin : nombre d'éléments découpés par ce masque (-1 : aucun), ombrage, image d'apparition */
type Placement = [number, ...Matrix, number, number?, number?, number?];
type Char = { ops?: Op[]; frames?: Placement[][] };
import type { Cut } from "./core/tower.ts";
export type Movie = {
  states: Record<string, number>;
  offset: Matrix;
  chars: Record<string, Char>;
  images: Record<string, string>;
  /** Élément dont une image est tirée au sort à chaque lecture (la friandise). */
  pick?: number;
};

/** Ce qui sait dessiner un compagnon ou un décor : des fichiers (Player) ou du code (companions/). */
/** Image et horloge, avec leur fraction. */
export type Exact = [frame: number, clock: number];
export interface Drawer {
  /** Image imposée (à partir de 1) à un élément qui, sinon, tourne en boucle. */
  readonly pins: Map<number, number>;
  /** Dessin confié à l'appelant, dans le repère de l'élément. */
  readonly hooks: Map<number, (ctx: CanvasRenderingContext2D) => void>;
  /** Image courante (à partir de 0) d'un élément imbriqué apparu à l'image `born` de son parent. */
  timing: ((id: number, born: number) => number) | null;
  /** Fusée : le parachute a été coupé en vol. */
  cut?: Cut | null;
  /** À appeler au début d'une animation. */
  shuffle(): void;
  /**
   * Dessine l'image `frame` (à partir de 1) ; `clock` anime les éléments imbriqués.
   * `exact` : les mêmes avec leur fraction, pour qui sait dessiner entre deux images.
   */
  draw(ctx: CanvasRenderingContext2D, state: string, frame: number, headAngle: number, clock: number, mirrored: boolean, exact?: Exact): void;
}

const HEAD = 64; // élément « tete » de l'état stand
const ZZZ = 49; // bulles du sommeil, doublées en miroir

const rgba = (hex: string, a: number, shade: number) =>
  `rgba(${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * shade)).join()},${a})`;

export class Player implements Drawer {
  private paths = new Map<string, Path2D>();
  private movie: Movie;
  private images = new Map<number, HTMLImageElement>();
  private picked = 0;
  private isMain: boolean;
  private shade = 1;
  readonly pins = new Map<number, number>();
  readonly hooks = new Map<number, (ctx: CanvasRenderingContext2D) => void>();
  timing: Drawer["timing"] = null;

  private constructor(movie: Movie) {
    this.movie = movie;
    this.isMain = "stand" in movie.states;
  }

  static async load(name: string): Promise<Player> {
    const movie = await (await fetch(`anims/${name}.json`)).json() as Movie;
    const player = new Player(movie);
    for (const [id, src] of Object.entries(movie.images)) {
      const image = new Image();
      image.src = src;
      await image.decode();
      player.images.set(+id, image);
    }
    return player;
  }

  shuffle(): void { this.picked = Math.floor(Math.random() * 1000); }

  draw(ctx: CanvasRenderingContext2D, state: string, frame: number, headAngle: number, clock: number, mirrored: boolean) {
    const char = this.movie.chars[this.movie.states[state]!]!;
    ctx.transform(...this.movie.offset);
    let zzz = 0;
    const list = char.frames![frame - 1]!.filter((p) => !(this.isMain && p[0] === ZZZ && (zzz++ === 0) === mirrored));
    this.layers(ctx, list, headAngle, clock);
  }

  private layers(ctx: CanvasRenderingContext2D, list: Placement[], headAngle: number, clock: number) {
    for (let i = 0; i < list.length; i++) {
      const p = list[i]!, masked = p[8] ?? 0;
      if (masked < 0) continue;
      if (!masked) { this.place(ctx, p, headAngle, clock); continue; }
      const outline = new Path2D();
      this.outline(outline, p, new DOMMatrix());
      ctx.save();
      ctx.clip(outline);
      this.layers(ctx, list.slice(i + 1, i + 1 + masked), headAngle, clock);
      ctx.restore();
      i += masked;
    }
  }

  private outline(into: Path2D, p: Placement, parent: DOMMatrix) {
    const [id, a, b, c, d, e, f] = p, m = parent.multiply(new DOMMatrix([a, b, c, d, e, f])), char = this.movie.chars[id];
    for (const op of char?.ops ?? []) if (op[0] !== "s") into.addPath(this.path(op[op.length - 1] as string), m);
    for (const q of char?.frames?.[(this.pins.get(id) ?? 1) - 1] ?? []) this.outline(into, q, m);
  }

  private place(ctx: CanvasRenderingContext2D, p: Placement, headAngle: number, clock: number) {
    const [id, a, b, c, d, e, f, alpha] = p;
    const char = this.movie.chars[id], hook = this.hooks.get(id), shade = this.shade;
    if (!char && !hook) return;
    ctx.save();
    this.shade *= p[9] ?? 1;
    ctx.transform(a, b, c, d, e, f);
    if (this.isMain && id === HEAD) ctx.rotate((headAngle * Math.PI) / 180);
    ctx.globalAlpha *= alpha;
    if (hook) hook(ctx);
    else if (char!.ops) for (const op of char!.ops) this.paint(ctx, op);
    else if (char!.frames?.length) {
      const pin = this.pins.get(id), at = p[10] && this.timing ? this.timing(id, p[10]) : pin ? pin - 1 : id === this.movie.pick ? this.picked : clock;
      this.layers(ctx, char!.frames[at % char!.frames.length]!, headAngle, clock);
    }
    this.shade = shade;
    ctx.restore();
  }

  private path(d: string): Path2D {
    let p = this.paths.get(d);
    if (!p) this.paths.set(d, (p = new Path2D(d)));
    return p;
  }

  private paint(ctx: CanvasRenderingContext2D, op: Op) {
    if (op[0] === "f") {
      ctx.fillStyle = rgba(op[1], op[2], this.shade);
      ctx.fill(this.path(op[3]), "evenodd");
    } else if (op[0] === "s") {
      ctx.strokeStyle = rgba(op[1], op[2], this.shade);
      ctx.lineWidth = op[3];
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.stroke(this.path(op[4]));
    } else if (op[0] === "b") {
      ctx.save();
      ctx.clip(this.path(op[3]), "evenodd");
      ctx.transform(...op[2]);
      ctx.drawImage(this.images.get(op[1])!, 0, 0);
      ctx.restore();
    } else {
      const g = op[1] === "l" ? ctx.createLinearGradient(-819.2, 0, 819.2, 0) : ctx.createRadialGradient(0, 0, 0, 0, 0, 819.2);
      for (const [o, color, a] of op[3]) g.addColorStop(o, rgba(color, a, this.shade));
      ctx.save();
      ctx.clip(this.path(op[4]), "evenodd");
      ctx.transform(...op[2]);
      ctx.fillStyle = g;
      ctx.fillRect(-1e5, -1e5, 2e5, 2e5);
      ctx.restore();
    }
  }
}
