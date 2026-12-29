// Passage d'un écran à l'autre. Aucune dépendance au système.
import type { Point, Rect } from "./compagnon.ts";

export type Screen = { area: Rect; full: boolean };

/** Écran qui contient ce point, ou à défaut le plus proche. */
export function screenAt(screens: Screen[], p: Point): number {
  let best = 0, distance = Infinity;
  screens.forEach(({ area }, i) => {
    const dx = Math.max(area.left - p.x, 0, p.x - area.right), dy = Math.max(area.top - p.y, 0, p.y - area.bottom);
    if (dx + dy < distance) [best, distance] = [i, dx + dy];
  });
  return best;
}

/** Par où sortir d'un écran pour rejoindre l'autre, et par où y entrer. */
export function passage(from: Rect, to: Rect): { exit: number; entry: number } {
  if (to.left >= from.right - 1) return { exit: from.right, entry: to.left };
  if (to.right <= from.left + 1) return { exit: from.left, entry: to.right };
  // L'un au-dessus de l'autre : il sort et rentre par le même côté.
  const rightmost = to.right <= from.right;
  return rightmost ? { exit: from.right, entry: to.right } : { exit: from.left, entry: to.left };
}
