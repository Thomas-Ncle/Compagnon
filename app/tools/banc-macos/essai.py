# Essai de la version macOS, à la vraie souris. python essai.py Compagnon.app dossier-des-captures
# Déplace la souris et ouvre des fenêtres : à lancer sur une machine d'essai, avec les droits « Accessibilité » et « Enregistrement de l'écran ».
import json, math, os, platform, struct, subprocess, sys, time, wave
import Quartz as Q
from ApplicationServices import (AXUIElementCopyAttributeValue, AXUIElementCreateApplication, AXUIElementPerformAction)

APP, OUT = map(os.path.abspath, sys.argv[1:])
EXE, HERE = APP + "/Contents/MacOS/compagnon", os.path.dirname(os.path.abspath(__file__))
os.makedirs(OUT, exist_ok=True)
SAVE = os.path.expanduser("~/Library/Application Support/fr.compagnon.app/reglages.json")
AGENT = os.path.expanduser("~/Library/LaunchAgents/fr.compagnon.plist")
screen = Q.CGDisplayBounds(Q.CGMainDisplayID()).size
WIDTH, HEIGHT = int(screen.width), int(screen.height)
failures, opened, app = [], [], None
BODY, ROOM, TOWER, SETTINGS = (450, 510), (870, 340), (700, 1200), (560, None) # taille des fenêtres du compagnon
SOUND_LINE, INFO_LINE, TOWER_LINE, ROOM_LINE, SETTINGS_LINE = -364, -214, -243, -185, -156 # lignes du menu, depuis les pieds

def shot(name): subprocess.run(["screencapture", "-x", f"{OUT}/{name}.png"])
def listed(pid):
    """Fenêtres d'un programme, même hors de l'écran : (largeur, hauteur, gauche, haut, visible)."""
    found = []
    for w in Q.CGWindowListCopyWindowInfo(0, 0) or []:
        if w["kCGWindowOwnerPID"] != pid: continue
        b = w["kCGWindowBounds"]; found.append((b["Width"], b["Height"], b["X"], b["Y"], bool(w.get("kCGWindowIsOnscreen"))))
    return found
def mine(size):
    for w, h, x, y, on in listed(app.pid):
        if w == size[0] and (size[1] is None and h > 500 or h == size[1]) and on and x > -5000: return x, y, w, h
def feet():
    w = mine(BODY); return w and (w[0] + 225, w[1] + 410)
held = False
def post(kind, x, y, button=0): Q.CGEventPost(Q.kCGHIDEventTap, Q.CGEventCreateMouseEvent(None, kind, (x, y), button))
def move(x, y): post(Q.kCGEventLeftMouseDragged if held else Q.kCGEventMouseMoved, x, y)
def press(x, y):
    global held
    held = True; post(Q.kCGEventLeftMouseDown, x, y)
def release(x, y):
    global held
    held = False; post(Q.kCGEventLeftMouseUp, x, y)
def click(x, y): move(x, y); time.sleep(.2); press(x, y); time.sleep(.06); release(x, y); time.sleep(.3)
def state(*args):
    out = subprocess.run([EXE, *(args or ["--etat"])], capture_output=True, text=True).stdout; return json.loads(out) if out else None
def front():
    asn = subprocess.run(["lsappinfo", "front"], capture_output=True, text=True).stdout.strip()
    out = subprocess.run(["lsappinfo", "info", "-only", "pid", asn], capture_output=True, text=True).stdout
    return int(out.split("=")[1]) if "=" in out else None
def saved(): return json.load(open(SAVE, encoding="utf-8"))
def check(what, cond, t=12):
    end, error = time.time() + t, ""
    while True:
        try: ok = cond()
        except Exception as e: ok, error = False, repr(e)
        if ok: print("OK  ", what, flush=True); return True
        if time.time() > end: break
        time.sleep(.1)
    failures.append(what); print("RATE", what, "| pieds :", feet(), "| fenêtres :", listed(app.pid) if app else "", error, "| avant-plan :", front(), "| témoin :", window.pid, "| état :", json.dumps(state()), flush=True)
    shot(f"rate-{len(failures)}"); return False
def target(title, x, y, w, h, *more):
    p = subprocess.Popen([sys.executable, f"{HERE}/fenetre.py", title, *map(str, (x, y, w, h)), *more]); opened.append(p)
    for _ in range(80):
        if any(on and a > 100 and b > 100 for a, b, *_, on in listed(p.pid)): break
        time.sleep(.1)
    time.sleep(.8); return p
def place(p):
    """Bords de la fenêtre d'essai : gauche, haut."""
    return next(((x, y) for a, b, x, y, on in listed(p.pid) if on and a > 100 and b > 100), None)
def start(**save):
    global app
    os.makedirs(os.path.dirname(SAVE), exist_ok=True)
    json.dump({"companion": "robot", "night": False, "mischief": 0, "dnd": "ignore", "playful": 5, "nasty": 1, "sound": False, **save}, open(SAVE, "w"))
    app = subprocess.Popen([EXE])
def menu():
    """Attend qu'il s'arrête sous la souris, puis ouvre son menu. Rend ses pieds."""
    for _ in range(300): # il est peut-être encore caché
        if feet(): break
        time.sleep(.1)
    x, y = feet(); move(x, y - 40); time.sleep(1); x, y = feet(); move(x, y - 40); time.sleep(.1)
    post(Q.kCGEventRightMouseDown, x, y - 40, 1); time.sleep(.05); post(Q.kCGEventRightMouseUp, x, y - 40, 1); time.sleep(.6)
    return feet()
def choose(line, dx=0):
    x, y = menu(); click(min(max(x, 125), WIDTH - 125) + 3 + dx, y + line)
def attribute(e, name):
    error, value = AXUIElementCopyAttributeValue(e, name, None); return None if error else value
def search(e, ok, depth=0):
    if ok(e): return e
    if depth < 25:
        for child in attribute(e, "AXChildren") or []:
            found = search(child, ok, depth + 1)
            if found: return found
def axpress(e): return e is not None and AXUIElementPerformAction(e, "AXPress") == 0

print("écran", WIDTH, HEIGHT, "macOS", platform.mac_ver()[0], platform.machine())
move(WIDTH - 200, HEIGHT // 2)
window = target("Temoin", 150, 100, 520, 400)
shot("0-avant")
print("état", json.dumps(state()))
check("les fenêtres se lisent", lambda: any(abs(w["left"] - 150) < 2 and abs(w["top"] - 100) < 2 for w in state()["fenetres"]), 3)
check("l'accessibilité est permise", lambda: state()["accessibilite"], 1)
ids = [w["id"] for w in state()["fenetres"] if abs(w["left"] - 150) < 2 and abs(w["top"] - 100) < 2]
if ids:
    subprocess.run([EXE, "--deplacer", str(ids[0]), "300", "420"])
    check("déplacer une fenêtre", lambda: abs(place(window)[0] - 300) < 2 and abs(place(window)[1] - 420) < 2, 3)
subprocess.run([EXE, "--souris", "700", "300"])
check("déplacer la souris", lambda: abs(state()["souris"]["x"] - 700) < 2 and abs(state()["souris"]["y"] - 300) < 2, 2)
check("sans lecteur, pas de musique", lambda: state()["musique"] is False, 3)
with wave.open("/tmp/essai.wav", "wb") as f:
    f.setparams((1, 2, 22050, 0, "NONE", "")); f.writeframes(b"".join(struct.pack("<h", int(3000 * math.sin(i / 8))) for i in range(22050 * 12)))
player = subprocess.Popen(["afplay", "/tmp/essai.wav"], stderr=subprocess.PIPE); time.sleep(1.5)
if player.poll() is None:
    check("un lecteur joue : la musique est détectée", lambda: state()["musique"] is True, 4); player.kill()
    check("puis il s'arrête", lambda: state()["musique"] is False, 6)
else: print("ignoré : pas de carte son ici", player.stderr.read().decode()[:200])

move(WIDTH - 250, HEIGHT // 2); start()
check("le compagnon apparaît", feet, 30)
print("trajet", [(time.sleep(1), feet())[1] for _ in range(5)])
check("il rejoint la souris", lambda: abs(feet()[0] - (WIDTH - 250)) < 200, 40); shot("1-bureau")
check("il n'a pas pris le clavier à la fenêtre active", lambda: front() == window.pid, 2)
ground = feet()[1]; print("sol", ground)

# Glisser jusqu'au-dessus de la fenêtre témoin.
def grab():
    for attempt in range(1, 5): # il marche peut-être : on vise juste avant de cliquer
        x, y = feet(); move(x, y - 40); time.sleep(.1); x, y = feet(); move(x, y - 40); time.sleep(.05); press(x, y - 40); time.sleep(.2)
        move(x, y - 100); time.sleep(.4)
        if feet()[1] < ground - 30: print("attrapé au clic n°", attempt); return x, y - 100
        release(x, y - 100); time.sleep(1)
    return x, y - 100
def carry(start_at, x, y):
    for i in range(1, 21): move(start_at[0] + (x - start_at[0]) * i / 20, start_at[1] + (y - start_at[1]) * i / 20); time.sleep(.04)
    time.sleep(.4)
left, top = place(window) or (300, 420)
goal = (left + 250, top - 65); carry(grab(), *goal); shot("2-glisser"); release(*goal)
check("lâché, il se pose sur la fenêtre", lambda: abs(feet()[1] - top) <= 3, 8); shot("3-pose")
check("le glisser n'a pas pris le clavier", lambda: front() == window.pid, 2)
goal = (WIDTH - 500, HEIGHT // 2 - 100); carry(grab(), *goal); release(*goal); time.sleep(1)
check("lâché en l'air, il reste accroché à la souris", lambda: feet()[1] < ground - 200, 1)
for i in range(16): move(goal[0] + (180 if i % 2 else -180), goal[1]); time.sleep(.06)
check("secoué, il tombe", lambda: feet()[1] in (ground, top), 6) # au sol, ou sur la fenêtre témoin

window.kill(); time.sleep(4); before = saved().get("sound"); choose(SOUND_LINE, -49)
check("le menu remet le son", lambda: saved()["sound"] != before, 5)
menu(); shot("4-menu"); move(60, 200); time.sleep(1.5)
choose(INFO_LINE); time.sleep(2.5); shot("5-info"); time.sleep(4)

choose(SETTINGS_LINE)
if check("les réglages s'ouvrent", lambda: mine(SETTINGS), 10):
    time.sleep(1); shot("6-reglages")
    check("leur barre de titre est visible", lambda: mine(SETTINGS)[1] >= 24, 1)
    tree = AXUIElementCreateApplication(app.pid)
    page = lambda: next((w for w in attribute(tree, "AXWindows") or [] if attribute(w, "AXTitle") == "Réglages du compagnon"), None)
    def box():
        return search(page(), lambda e: attribute(e, "AXRole") == "AXCheckBox" and "session" in " ".join(str(attribute(e, n) or "") for n in ("AXTitle", "AXDescription")))
    check("lancement à l'ouverture de session", lambda: os.path.exists(AGENT) or (axpress(box()), time.sleep(1), os.path.exists(AGENT))[-1], 8)
    if os.path.exists(AGENT):
        check("il lancera ce programme", lambda: EXE in open(AGENT, encoding="utf-8").read() and subprocess.run(["plutil", "-lint", AGENT]).returncode == 0, 1)
        axpress(box()); check("puis désactivé", lambda: not os.path.exists(AGENT), 4)
    axpress(attribute(page(), "AXCloseButton"))
    check("les réglages se ferment", lambda: not mine(SETTINGS), 5)

film = target("Film", 200, 200, 500, 400, "plein")
check("il se cache pendant un plein écran", lambda: not feet(), 15); shot("7-plein-ecran")
time.sleep(5); film.kill()
check("il revient ensuite", feet, 15); time.sleep(4)

choose(TOWER_LINE)
check("la fusée apparaît", lambda: mine(TOWER), 12); time.sleep(6); shot("8-fusee")
check("elle finit et il revient", lambda: not mine(TOWER) and feet(), 60); time.sleep(6)
choose(ROOM_LINE)
check("il entre dans sa chambre", lambda: not feet() and mine(ROOM), 25); time.sleep(3); shot("9-chambre")
r = mine(ROOM)
if r: click(r[0] + 150, r[1] + 250)
check("un clic sur la trappe le fait ressortir", lambda: not mine(ROOM) and feet(), 25); time.sleep(4); shot("10-retour")

second = subprocess.Popen([EXE])
check("un second compagnon se ferme aussitôt", lambda: second.poll() == 0, 5)
check("le premier reste", lambda: app.poll() is None, 1)
cpu = lambda: float(subprocess.run(["ps", "-o", "%cpu=", "-p", str(app.pid)], capture_output=True, text=True).stdout or 0)
time.sleep(5); print(f"au repos : {cpu()} % d'un cœur, sans la page")

# L'icône de la barre des menus : elle ouvre son menu, et « Quitter » ferme le programme.
# Depuis macOS 26, les icônes appartiennent au système : la nôtre, la dernière arrivée, est la plus à gauche.
def key(code): [(Q.CGEventPost(Q.kCGHIDEventTap, Q.CGEventCreateKeyboardEvent(None, code, down)), time.sleep(.05)) for down in (True, False)]
icons = sorted((w["kCGWindowBounds"]["X"], w["kCGWindowBounds"]["Width"], w["kCGWindowOwnerName"]) for w in Q.CGWindowListCopyWindowInfo(1, 0) if w["kCGWindowLayer"] == 25)
print("icônes de la barre :", icons)
before = len(listed(app.pid))
if icons: click(icons[0][0] + icons[0][1] / 2, 12); time.sleep(1)
shot("11-icone")
check("l'icône de la barre ouvre son menu", lambda: len(listed(app.pid)) > before, 3)
key(126); time.sleep(.3); shot("11-menu"); key(36) # flèche du haut : la dernière ligne, « Quitter » ; puis Entrée
check("il quitte", lambda: app.poll() == 0, 6)
if app.poll() is None: app.kill()

# Comme un utilisateur : par le Finder, et non par ce script.
subprocess.run(["open", APP]); time.sleep(8)
pid = subprocess.run(["pgrep", "-f", EXE], capture_output=True, text=True).stdout.split()
print("ouvert par le Finder :", pid, [listed(int(p)) for p in pid]); shot("12-finder")
if not (pid and any(w == 450 and h == 510 and on for w, h, _, _, on in listed(int(pid[0])))): failures.append("ouverture par le Finder"); print("RATE ouverture par le Finder")
else: print("OK   ouverture par le Finder")
for p in pid: os.kill(int(p), 15)
for p in opened: p.kill()
print("\nÉchecs :", failures or "aucun")
sys.exit(bool(failures))
