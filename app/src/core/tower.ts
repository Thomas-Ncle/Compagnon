// Déroulé de la grande attraction, à 12 images par seconde.
export const TOWER_FPS = 12;
export const SWITCH = 33, SPARK = 21; // éléments : interrupteur et son éclair
const WAIT = 148, FALL = 166, END = 353;
/** Descente en parachute, dans le repère du dessin : hauteurs de départ et du sol, image où il se pose. */
export const PEAK = 650, GROUND = 1200, LANDED = 300;
const OPENED = 176; // la toile est déployée
/** Hauteur de ses pieds pendant la descente. */
export const descent = (frame: number) => PEAK + (GROUND - PEAK) * Math.min(1, (frame - FALL) / (LANDED - FALL));
/** Parachute coupé à l'image `from`, il y a `age` images. */
export type Cut = { from: number; age: number };
/** Hauteur de ses pieds quand il tombe sans parachute, de plus en plus vite. */
export const plunge = ({ from, age }: Cut) => Math.min(GROUND, descent(from) + 3 * age * age);
const PATIENCE = 9 * TOWER_FPS; // sans clic, il appuie tout seul
const SWITCH_CLOSED = 15, SWITCH_LAST = 25, SWITCH_PRESSED = 13;
const SPARK_LAST = 11;
const SOUNDS: Record<number, number> = { 23: 67, 119: 147, 167: 151, 302: 268 };
/** Éléments imbriqués : dernière image, puis image de reprise (la même s'ils s'arrêtent). */
const NESTED: Record<number, [number, number]> = { 116: [21, 1], 143: [79, 35], 146: [17, 17], 150: [2, 1], 214: [40, 40], 215: [20, 20] };

export class Tower {
  frame = 1;
  done = false;
  /** Son à lancer à cette image, s'il y en a un. */
  sound: string | null = null;
  switchFrame = SWITCH_CLOSED;
  sparkFrame = 0; // 0 : éclair caché
  private cutAt: Cut | null = null;
  private ticks = 0;
  private waited = 0;
  private sparkPause = 0;
  private pressed = false;
  private births = new Map<string, number>();
  private rnd: () => number;

  constructor(rnd: () => number = Math.random) { this.rnd = rnd; }

  get waiting(): boolean { return this.frame === WAIT && !this.pressed; }

  /** Il descend doucement : on peut couper son parachute. */
  get gliding(): boolean { return this.frame >= OPENED && this.frame < LANDED && !this.cutAt; }
  /** Il tombe sans parachute. */
  get plunging(): boolean { return this.cutAt !== null && this.frame < LANDED; }

  /** Coupe le parachute ; faux si ce n'est pas le moment. */
  cut(): boolean {
    if (!this.gliding) return false;
    this.cutAt = { from: this.frame, age: 0 };
    return true;
  }
  /** Le parachute coupé, à la fraction `k` du pas en cours. */
  severed(k: number): Cut | null { return this.cutAt && { from: this.cutAt.from, age: this.cutAt.age + k }; }

  /** Image et horloge à la fraction `k` (de 0 à 1) du pas en cours, pour un dessin plus fluide que la logique. */
  exact(k: number): [number, number] {
    const held = this.frame === WAIT || this.frame === END || this.plunging;
    return [held ? this.frame : this.frame + k, this.ticks + k];
  }

  tick(): void {
    this.sound = null;
    if (this.done) return;
    this.ticks++;
    this.stepSwitch();
    if (this.frame === WAIT) {
      if (!this.waited++) {
        this.switchFrame = SWITCH_CLOSED;
        this.sparkFrame = 1;
      }
      if (this.waited > PATIENCE) this.press();
      return;
    }
    if (this.frame === END) {
      this.done = true;
      return;
    }
    if (this.cutAt) this.cutAt.age++;
    if (!this.plunging) this.goto(this.frame + 1);
    else if (plunge(this.cutAt!) >= GROUND) this.goto(LANDED); // la chute remplace le reste de la descente
  }

  press(): void {
    if (!this.waiting) return;
    this.pressed = true;
    this.switchFrame = 2;
    this.goto(FALL);
  }

  /** Image (à partir de 0) d'un élément imbriqué : il avance même quand l'image principale attend. */
  nested(id: number, born: number): number {
    const key = `${id}:${born}`;
    let birth = this.births.get(key);
    if (birth === undefined) this.births.set(key, (birth = this.ticks));
    const age = this.ticks - birth, [last, back] = NESTED[id] ?? [1, 1];
    return age < last ? age : back - 1 + ((age - last) % (last - back + 1));
  }

  private goto(frame: number): void {
    this.frame = frame;
    this.sound = SOUNDS[frame] ? `tower_${SOUNDS[frame]}` : null;
  }

  private stepSwitch(): void {
    if (this.pressed) {
      if (this.switchFrame < SWITCH_PRESSED) this.switchFrame++;
      else if (this.switchFrame === SWITCH_PRESSED) {
        this.switchFrame = SWITCH_CLOSED;
        this.sparkFrame = 0;
      }
    } else if (this.sparkFrame && this.switchFrame > 1) this.switchFrame = this.switchFrame === SWITCH_LAST ? 1 : this.switchFrame + 1;
    if (!this.sparkFrame) return;
    if (this.sparkFrame < SPARK_LAST) {
      if (++this.sparkFrame === SPARK_LAST) this.sparkPause = Math.floor(this.rnd() * 3 * TOWER_FPS);
    } else if (this.sparkPause-- <= 0) this.sparkFrame = 1;
  }
}
