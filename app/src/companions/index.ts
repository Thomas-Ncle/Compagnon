// Choix du compagnon. Tous sont dessinés par le code, sauf « perso », un personnage facultatif dont les fichiers ne sont pas dans le dépôt.
import { SPARK } from "../core/tower.ts";
import { Player, type Drawer, type Exact } from "../player.ts";
import type { Companion } from "../settings.ts";
import { quillBack, quillFront, skyBack, skyFront } from "./battles.ts";
import { duelBack, duelFront } from "./duel.ts";
import { drawFlight, drawRoom } from "./decor.ts";
import { drawCompanion, isStick, slab, SIGN_TEXT, type Ctx, type Drawn } from "./draw.ts";
import { blend, poseFor, type Pose } from "./pose.ts";

/** Ce que dit un personnage personnel, dans `web/menu/textes.json`. */
export type Personal = { nom: string; devise: string; chambre: string; tour: string; liens: [Link, Link] };
type Link = { nom: string; url: string };
/** Rien si ses fichiers sont absents. Tauri répond alors par la page d'accueil, qui n'est pas du JSON. */
export const personal = async (): Promise<Personal | null> => {
  try { return await (await fetch("menu/textes.json")).json(); } catch { return null; }
};
export const resolve = async (wanted: Companion): Promise<Companion> => (wanted === "perso" && !(await personal()) ? "robot" : wanted);

/** Éléments de la chambre que room.ts pilote. */
const WALLS = 10, POSTER = 18, CLOSET = 44, GUEST = 45, HATCH = 58, LAMP = 62;

const SIGNS: Record<Drawn, string> = { robot: "#23424a", renard: "#5a3d63", gribouille: "#22447e", virgule: "#7a2d63" };

/** Décor des scènes du mode bataille : derrière, puis devant le compagnon. */
const SCENES: Record<string, [(c: Ctx, f: number) => void, (c: Ctx, f: number) => void]> = {
  duel_cometes: [duelBack, duelFront], duel_vaisseaux: [skyBack, skyFront], duel_plumes: [quillBack, quillFront],
};

const BLEND = 2; // durée d'un changement de geste, en images de 80 ms

class Puppet implements Drawer {
  readonly pins = new Map<number, number>();
  readonly hooks = new Map<number, (ctx: Ctx) => void>();
  timing: Drawer["timing"] = null;
  cut: Drawer["cut"] = null;
  private who: Drawn;
  private name: string;
  private last: { state: string; clock: number; pose: Pose } | null = null;
  private from: { clock: number; pose: Pose } | null = null;
  constructor(who: Drawn, name: string) { this.who = who; this.name = name; }

  shuffle(): void {}

  /** La pose du moment. Quand il change d'état, elle part de la précédente. */
  private pose(state: string, frame: number, headAngle: number, clock: number): Pose {
    const pose = poseFor(this.name, state, frame, headAngle, clock, isStick(this.who));
    if (this.name !== "ia") return pose;
    const { last } = this, since = last ? clock - last.clock : -1;
    if (since < 0 || since > 2) this.from = null; // il était ailleurs : dans une animation, ou caché
    else if (last!.state !== state) this.from = { clock: last!.clock, pose: last!.pose };
    const shown = this.from ? blend(this.from.pose, pose, (clock - this.from.clock) / BLEND) : pose;
    this.last = { state, clock, pose: shown };
    return shown;
  }

  draw(ctx: Ctx, state: string, wholeFrame: number, headAngle: number, wholeClock: number, _mirrored: boolean, [frame, clock]: Exact = [wholeFrame, wholeClock]): void {
    const pin = (id: number) => this.pins.get(id) ?? 1, hook = (id: number) => this.hooks.get(id) ?? (() => {});
    if (this.name === "room")
      return drawRoom(ctx, { frame, walls: pin(WALLS), door: pin(HATCH), closet: pin(CLOSET), lamp: pin(LAMP), clock, poster: hook(POSTER), guest: hook(GUEST) });
    // Sans éclair, tower.ts y accroche un dessin vide.
    if (this.name === "tower") return drawFlight(ctx, this.who, frame, !this.hooks.has(SPARK) && pin(SPARK) < 7, clock, this.cut);
    ctx.save();
    ctx.translate(300, 310);
    const scene = SCENES[this.name];
    scene?.[0](ctx, frame);
    drawCompanion(ctx, this.who, this.pose(state, frame, headAngle, clock));
    scene?.[1](ctx, frame);
    ctx.restore();
    if (this.name !== "panneau") return;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, frame / 6, (58 - frame) / 6);
    ctx.translate(173, 0);
    slab(ctx, "#7b5234", 0, -108, 254, 230, 14);
    slab(ctx, SIGNS[this.who], 9, -99, 236, 212, 8);
    hook(SIGN_TEXT)(ctx);
    ctx.restore();
  }
}

export const load = async (who: Companion, name: string): Promise<Drawer> => (who === "perso" ? Player.load(name) : new Puppet(who, name));
