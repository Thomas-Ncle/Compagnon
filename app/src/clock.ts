import { invoke } from "./tauri.ts";

export const TICK = 40; // ms : 25 images par seconde

/** Horloge sans dérive : la musique des danses reste calée. Après un long arrêt, on ne rattrape pas. */
export async function every(ms: number, step: () => Promise<void>): Promise<never> {
  let next = performance.now();
  for (;;) {
    await step().catch(console.error);
    next = Math.max(next + ms, performance.now() - 5 * ms);
    await new Promise((r) => setTimeout(r, Math.max(0, next - performance.now())));
    // Vu en test sous forte charge : setTimeout peut revenir aussitôt, et le compagnon s'emballe. Rust prend alors le relais.
    while (performance.now() < next - 2) await invoke("nap", { ms: Math.ceil(next - performance.now()) });
  }
}
