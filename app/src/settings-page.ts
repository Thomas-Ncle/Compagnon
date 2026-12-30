// Page de réglages. Chaque changement est envoyé au compagnon, qui l'applique et l'enregistre.
import { PALETTES } from "./companions/decor.ts";
import { load, personal, resolve } from "./companions/index.ts";
import { normalize, type Companion, type Settings } from "./settings.ts";
import { emit, invoke, listen } from "./tauri.ts";

type Key = keyof Settings;
const form = document.querySelector("form")!;
const autostart = document.querySelector<HTMLInputElement>("#autostart")!;
const status = document.querySelector<HTMLElement>("#status")!;

function read(): Partial<Settings> {
  const out: Record<string, unknown> = { tricks: {} };
  for (const el of form.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[name]")) {
    if (el instanceof HTMLInputElement && el.type === "radio") {
      if (el.checked) out[el.name] = Number(el.value);
      continue;
    }
    const value = el instanceof HTMLInputElement && el.type === "checkbox" ? el.checked
      : el.type === "range" || "number" in el.dataset ? Number(el.value) : el.value;
    const [group, key] = el.name.split(".");
    if (key) (out[group!] as Record<string, unknown>)[key] = value;
    else out[el.name] = value;
  }
  return out as Partial<Settings>;
}

function write(s: Settings): void {
  for (const el of form.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[name]")) {
    const [group, key] = el.name.split(".");
    const value = key ? s.tricks[key as keyof Settings["tricks"]] : s[group as Key];
    if (el instanceof HTMLInputElement && el.type === "radio") el.checked = Number(el.value) === value;
    else if (el instanceof HTMLInputElement && el.type === "checkbox") el.checked = Boolean(value);
    else el.value = String(value);
  }
  label();
}

/** Ce que la page dit de chaque compagnon. Les mots entre accolades de settings.html y renvoient. */
const base = { Il: "Il", dort: "dort", nuit: "Dormir la nuit", danse: "Danser quand de la musique joue" };
const WORDS: Record<Companion, Record<string, string>> = {
  robot: { ...base, nom: "Boulon", devise: "Il bipe, il danse, il se recharge", chambre: "Grenier de Boulon", dort: "se met en veille", nuit: "Se mettre en veille la nuit" },
  renard: { ...base, nom: "Pliou", devise: "Il se plie en quatre pour toi", chambre: "Grenier de Pliou", nuit: "Se rouler en boule la nuit" },
  gribouille: { ...base, nom: "Gribouille", devise: "Il se sert de tout ce qu'il dessine", chambre: "Grenier de Gribouille", danse: "Faire des acrobaties quand de la musique joue" },
  virgule: { ...base, Il: "Elle", nom: "Virgule", devise: "Elle ne tient pas en place", chambre: "Grenier de Virgule", danse: "Faire des acrobaties quand de la musique joue" },
  perso: { ...base }, // complété par ses fichiers
};
/** Textes d'origine de la page, avec leurs accolades. */
const texts: [Text, string][] = [];
for (const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); walker.nextNode();) {
  const node = walker.currentNode as Text;
  if (/\{\w+\}/.test(node.data) && node.parentElement?.tagName !== "SCRIPT") texts.push([node, node.data]);
}

let shown: Companion | null = null;
/** Met la page aux couleurs et au vocabulaire du compagnon choisi. */
function dress(who: Companion): void {
  if (who === shown) return;
  shown = who;
  document.body.className = who;
  for (const [node, text] of texts) node.data = text.replace(/\{(\w+)\}/g, (_, word: string) => WORDS[who][word]!);
  void load(who, "ia").then((drawer) => {
    if (who !== shown) return; // il a encore changé entre-temps
    const ctx = document.querySelector<HTMLCanvasElement>("#portrait")!.getContext("2d")!;
    ctx.clearRect(0, 0, 120, 120);
    ctx.save();
    ctx.translate(60, 114);
    ctx.scale(0.5, 0.5);
    ctx.translate(-300, -310);
    drawer.draw(ctx, "stand", 5, 0, 5, false);
    ctx.restore();
  });
}

/** Le papier peint change avec le compagnon. */
function walls(): void {
  const who = form.querySelector<HTMLSelectElement>("[name=companion]")!.value as Companion, own = who !== "perso";
  dress(who);
  form.querySelector<HTMLElement>("#duel")!.style.display = who === "gribouille" || who === "virgule" ? "" : "none";
  form.querySelectorAll<HTMLImageElement>(".walls img").forEach((image, i) => {
    const [wall, stripe, dark] = PALETTES[i]!, bars = [0, 40, 80, 120].map((x) => `<path fill="${stripe}" d="M${x} 0h18v80h-18z"/>`).join("");
    const src = own ? `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 80"><path fill="${wall}" d="M0 0h150v80H0z"/>${bars}<path fill="${dark}" d="M0 72h150v8H0z"/></svg>`)}` : `walls/${i}.jpg`;
    if (image.getAttribute("src") !== src) image.src = src;
  });
}

function label(): void {
  walls();
  for (const out of form.querySelectorAll("output"))
    out.value = `${Math.round(Number(form.querySelector<HTMLInputElement>(`[name=${out.htmlFor}]`)!.value) * 100)} %`;
}

type Update = { version: string; auto: boolean };
/** Cherche une nouvelle version, puis l'installe si on clique encore. */
function updates(gnome: boolean, automatic: boolean): void {
  const button = document.querySelector<HTMLButtonElement>("#update")!, news = document.querySelector("#news")!;
  const linux = gnome || /Linux/.test(navigator.userAgent);
  let found: Update | null = null;
  const attempt = async (text: string, work: () => Promise<string>) => {
    const focused = document.activeElement === button;
    button.disabled = true;
    news.textContent = text;
    try { news.textContent = await work(); } catch (e) { news.textContent = `Impossible : ${e}.`; } finally { button.disabled = false; }
    if (focused) button.focus(); // un bouton désactivé perd la sélection du clavier
  };
  const look = () => attempt("Recherche…", async () => {
    found = await invoke<Update | null>("check_update");
    if (!found) return "Tu as la dernière version.";
    button.textContent = found.auto ? "Installer la mise à jour" : "Télécharger la mise à jour";
    return `La version ${found.version} est disponible.${found.auto && linux ? " Ton mot de passe sera demandé." : ""}`;
  });
  button.addEventListener("click", () => {
    if (!found) return void look();
    if (!found.auto) return void invoke("open_releases").catch((e) => { news.textContent = String(e); });
    void attempt("Installation en cours… Le compagnon va redémarrer.", async () => { await invoke("install_update"); return "Redémarrage…"; });
  });
  void invoke<string>("version").then((v) => { document.querySelector("#version")!.textContent = v; });
  if (automatic) void look();
}

const ANSWERS: Record<string, string> = {
  unknown: "GNOME ne la connaît pas encore. Déconnecte-toi, reconnecte-toi, puis réessaie ici.",
  off: "Toutes les extensions sont coupées dans GNOME. Rallume-les dans l'application « Extensions », puis réessaie ici.",
  enabled: "GNOME ne l'a pas démarrée. L'application « Extensions » en donne la raison ; il faut GNOME 50.",
};
/** Active l'extension GNOME, puis attend qu'elle réponde vraiment. */
async function enable(button: HTMLButtonElement): Promise<void> {
  const notice = document.querySelector<HTMLElement>("#bridge")!, answer = document.querySelector("#answer")!;
  button.disabled = true;
  answer.textContent = "";
  try {
    const reply = await invoke<string>("enable_extension");
    for (let i = 0; reply === "enabled" && i < 15; i++) {
      if ((await invoke<{ bridge: boolean }>("desktop")).bridge) { notice.hidden = true; return; }
      await new Promise((done) => setTimeout(done, 200));
    }
    answer.textContent = ANSWERS[reply]!;
  } catch (e) {
    answer.textContent = `Impossible d'activer l'extension : ${e}`;
  } finally { button.disabled = false; }
}

async function start() {
  const [saved, starts, { bridge }, gnome] = await Promise.all([
    invoke("load"), invoke<boolean>("autostart", { on: null }), invoke<{ bridge: boolean }>("desktop"), invoke<boolean>("gnome"),
    ...[...document.images].map((i) => i.decode().catch(() => {})),
  ] as const);
  const own = await personal(), option = form.querySelector("[name=companion] [value=perso]")!;
  if (own) {
    Object.assign(WORDS.perso, { nom: own.nom, devise: own.devise, chambre: own.chambre });
    option.textContent = own.nom;
  } else option.remove();
  const settings = normalize(saved);
  write({ ...settings, companion: await resolve(settings.companion) });
  autostart.checked = starts;
  updates(gnome, settings.updates);
  document.querySelector<HTMLElement>("#bridge")!.hidden = bridge;
  if (!gnome) {
    document.querySelector("#reason")!.textContent = "Certaines choses ne marchent que sous GNOME";
    document.querySelector("#enable")!.remove();
  }
  document.querySelector("#enable")?.addEventListener("click", (e) => void enable(e.currentTarget as HTMLButtonElement));
  form.addEventListener("input", () => {
    label();
    void emit("settings:change", read());
  });
  form.addEventListener("submit", (e) => e.preventDefault());
  await listen<Settings>("settings:saved", ({ payload }) => write(payload));
  autostart.addEventListener("change", async () => {
    status.textContent = "";
    try { autostart.checked = await invoke<boolean>("autostart", { on: autostart.checked }); }
    catch (e) {
      autostart.checked = !autostart.checked;
      status.textContent = `Impossible de changer le lancement automatique : ${e}`;
    }
  });
  document.querySelector("#folder")!.addEventListener("click", () => void invoke("open_posters").catch((e) => { status.textContent = String(e); }));
}
start().catch((e) => { status.textContent = String(e); }).finally(() => invoke("show_settings"));
