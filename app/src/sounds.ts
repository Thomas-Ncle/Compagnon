// Sons du compagnon : fabriqués par companions/voice.ts, ou lus dans web/sounds pour un personnage personnel. Web Audio plutôt que <audio> : WebKitGTK ne lit pas les médias servis par Tauri.
import { notesFor, sing } from "./companions/voice.ts";
import type { Companion } from "./settings.ts";

export class Sounds {
  private who: Companion;
  constructor(who: Companion) { this.who = who; }
  enabled = true;
  volume = 0.7;
  private files: Record<string, (string | null)[]> = {};
  // Créé au premier son : la toute première fois, GStreamer peut mettre plusieurs secondes à s'initialiser.
  private lazyContext: AudioContext | null = null;
  private get context(): AudioContext { return (this.lazyContext ??= new AudioContext()); }
  private playing: { stop(): void } | null = null;
  private turn = 0;

  async init(): Promise<void> {
    if (this.who === "perso") this.files = await (await fetch("sounds/sounds.json")).json();
  }

  /** Un son au hasard dans la catégorie ; il coupe le précédent. `null` est un silence voulu. */
  async play(category: string): Promise<void> {
    this.stop();
    if (this.who !== "perso") return this.sing(this.who, category);
    const files = this.files[category];
    const file = files?.[Math.floor(Math.random() * files.length)];
    if (!this.enabled || !file) return;
    const turn = this.turn;
    const data = await (await fetch(`sounds/${file}`)).arrayBuffer();
    const buffer = await this.context.decodeAudioData(data);
    await this.context.resume();
    if (turn !== this.turn) return;
    const gain = this.context.createGain(), source = this.context.createBufferSource();
    gain.gain.value = this.volume;
    source.buffer = buffer;
    source.connect(gain).connect(this.context.destination);
    source.onended = () => { if (this.playing === source) { this.playing = null; void this.context.suspend(); } };
    source.start();
    this.playing = source;
  }

  private async sing(who: Exclude<Companion, "perso">, category: string): Promise<void> {
    const notes = notesFor(category);
    if (!this.enabled || !notes.length) return;
    const turn = this.turn;
    await this.context.resume();
    if (turn !== this.turn) return;
    const gain = this.context.createGain();
    gain.gain.value = this.volume;
    gain.connect(this.context.destination);
    const done = () => { gain.disconnect(); if (this.playing === playing) { this.playing = null; void this.context.suspend(); } };
    const timer = setTimeout(done, 1000 * sing(this.context, gain, who, notes));
    const playing = { stop: () => { clearTimeout(timer); gain.disconnect(); } };
    this.playing = playing;
  }

  stop(): void {
    this.turn++;
    this.playing?.stop();
    this.playing = null;
  }
}
