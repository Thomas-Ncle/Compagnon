// Menu du compagnon. Un personnage personnel apporte ses dessins et ses libellés ; les autres ont des icônes simples.
import type { Point, Rect } from "./core/compagnon.ts";
import type { Personal } from "./companions/index.ts";
import type { Companion } from "./settings.ts";

export type Order = "show" | "reward" | "blame" | "settings" | "sound" | "info" | "tower" | "room" | "pause" | "lien1" | "lien2" | "quit";
const ICONS: [number, Order, string][] = [
  [0, "lien1", ""],
  [1, "sound", "Activer / Désactiver les sons"],
  [2, "pause", "Dans ta chambre ! (pause)"],
  [4, "lien2", ""],
  [5, "quit", "Quitter"],
];
const DRAWN: Partial<Record<Order, string>> = {
  sound: '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9q2.5 3 0 6M18.5 6.5q5 5.5 0 11"/>',
  pause: '<path d="M4 12 12 4.5 20 12M6.5 10.5V19h11v-8.5M12 19v-5"/>',
  quit: '<path d="m6 6 12 12M18 6 6 18"/>',
};
const ITEMS: [Order, string][] = [["reward", "Féliciter"], ["blame", "Gronder"], ["show", "Fais ton show"], ["tower", "Tour en fusée"], ["info", "L'info du jour"],
  ["room", "Montre ta chambre"], ["settings", "Réglages…"]];
const LINGER = 600; // délai avant fermeture quand la souris s'éloigne, en ms
const MARGIN = 25;

export class Menu {
  readonly root = document.querySelector<HTMLElement>("#menu")!;
  private caption = document.createElement("p");
  private gauge = document.createElement("div");
  private tower: HTMLButtonElement;
  private timer = 0;
  private onClose: () => void;

  constructor(who: Companion, own: Personal | null, onOrder: (o: Order) => void, onClose: () => void) {
    this.onClose = onClose;
    this.root.classList.add(who);
    const icons = document.createElement("div");
    icons.className = "icons";
    for (const [n, order, name] of ICONS) {
      if (!own && !DRAWN[order]) continue;
      const label = name || own!.liens[order === "lien1" ? 0 : 1].nom;
      const b = this.button(order, onOrder);
      b.ariaLabel = label;
      b.innerHTML = own ? `<img src="menu/picto${n}.svg" alt="">`
        : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${DRAWN[order]}</svg>`;
      b.addEventListener("mouseenter", () => { this.caption.textContent = label; });
      b.addEventListener("mouseleave", () => { this.caption.textContent = ""; });
      icons.append(b);
    }
    this.root.append(this.caption, icons);
    for (const [order, label] of ITEMS) {
      const b = this.button(order, onOrder);
      b.className = "item";
      b.textContent = order === "tower" && own ? own.tour : label;
      this.root.append(b);
    }
    this.gauge.className = "gauge";
    this.gauge.innerHTML = "<span>Coquin</span><i><b></b></i><span>Gentil</span>";
    this.root.append(this.gauge);
    this.tower = this.root.querySelector("[data-order=tower]")!;
    document.documentElement.addEventListener("mouseleave", () => this.away(true));
    document.documentElement.addEventListener("mouseenter", () => this.away(false));
  }

  private button(order: Order, onOrder: (o: Order) => void): HTMLButtonElement {
    const b = document.createElement("button");
    b.dataset.order = order;
    b.addEventListener("click", () => onOrder(order));
    return b;
  }

  private away(isAway: boolean): void {
    if (isAway && !this.timer) this.timer = window.setTimeout(() => this.close(), LINGER);
    else if (!isAway) {
      clearTimeout(this.timer);
      this.timer = 0;
    }
  }

  /** WebKitGTK ne signale pas toujours la sortie de la souris : on vérifie sa position quand on la connaît. */
  watch(mouse: Point, body: Rect): void {
    this.away(![this.rect, body].some((r) =>
      mouse.x > r.left - MARGIN && mouse.x < r.right + MARGIN && mouse.y > r.top - MARGIN && mouse.y < r.bottom + MARGIN));
  }

  get isOpen(): boolean { return !this.root.hidden; }
  get rect(): Rect {
    const { left, top, right, bottom } = this.root.getBoundingClientRect();
    return { left, top, right, bottom };
  }

  /** `screen` : l'écran, en coordonnées de la fenêtre ; le menu y reste en entier. */
  open(screen: Rect, kindness: number, muted: boolean, grounded: boolean): void {
    this.tower.disabled = !grounded; // la Tour part du sol
    this.update(kindness, muted);
    this.caption.textContent = "";
    this.root.hidden = false;
    const { offsetWidth: width, offsetHeight: height } = this.root;
    this.root.style.top = `${Math.max(screen.top, 0, 300 - height)}px`;
    this.root.style.left = `${Math.max(screen.left, 0, Math.min(225 - width / 2, screen.right - width, 450 - width))}px`;
  }

  /** `kindness` : de 0, coquin, à 1, gentil. */
  update(kindness: number, muted: boolean): void {
    this.gauge.querySelector("b")!.style.left = `${Math.round(kindness * 100)}%`;
    this.root.classList.toggle("muted", muted);
  }

  close(): void {
    this.away(false);
    if (!this.isOpen) return;
    this.root.hidden = true;
    this.onClose();
  }
}
