# Essai de la version Windows, à la vraie souris. python essai.py "Compagnon.exe" dossier-des-captures
# Déplace la souris et ouvre des fenêtres : à lancer sur une machine d'essai.
import atexit, base64, ctypes, io, json, os, subprocess, sys, tempfile, time, urllib.request, winreg
from ctypes import wintypes as W
import psutil, websocket
from PIL import Image, ImageGrab

EXE, OUT = map(os.path.abspath, sys.argv[1:])
os.makedirs(OUT, exist_ok=True)
U = ctypes.windll.user32
U.SetProcessDPIAware()
U.WindowFromPoint.argtypes, U.WindowFromPoint.restype = [W.POINT], W.HWND
U.GetAncestor.restype = U.GetForegroundWindow.restype = W.HWND
WIDTH, HEIGHT = U.GetSystemMetrics(0), U.GetSystemMetrics(1)
SAVE = os.path.join(os.environ["APPDATA"], "fr.compagnon.app", "reglages.json")
failures, windows_opened, shots = [], [], []

def shot(name): ImageGrab.grab(all_screens=True).save(f"{OUT}/{name}.png"); shots.append(name)
def dump():
    """Recopie les captures, réduites, dans le journal : on peut les relire sans télécharger l'archive."""
    for name in shots:
        b = io.BytesIO(); Image.open(f"{OUT}/{name}.png").convert("RGB").save(b, "JPEG", quality=45)
        print("CAPTURE", name, base64.b64encode(b.getvalue()).decode())
atexit.register(dump)
def title(h):
    b = ctypes.create_unicode_buffer(200); U.GetWindowTextW(h, b, 200); return b.value
def wins(pid=None):
    """Fenêtres visibles : titre -> (poignée, gauche, haut, droite, bas)."""
    found = {}
    @ctypes.WINFUNCTYPE(W.BOOL, W.HWND, W.LPARAM)
    def add(h, _):
        p, r = W.DWORD(), W.RECT()
        U.GetWindowThreadProcessId(h, ctypes.byref(p)); U.GetWindowRect(h, ctypes.byref(r))
        if U.IsWindowVisible(h) and title(h) and (pid is None or p.value == pid): found.setdefault(title(h), (h, r.left, r.top, r.right, r.bottom))
        return True
    U.EnumWindows(add, 0)
    return found
def compagnon():
    w = wins(app.pid).get("Compagnon")
    return (w[1] + 225, w[2] + 410) if w else None
def move(x, y): U.SetCursorPos(int(x), int(y))
def button(flag): U.mouse_event(flag, 0, 0, 0, 0)
def click(x, y, right=False):
    move(x, y); time.sleep(.2); button(8 if right else 2); time.sleep(.05); button(16 if right else 4); time.sleep(.3)
def under(x, y): return title(U.GetAncestor(U.WindowFromPoint(W.POINT(int(x), int(y))), 2))
def saved(): return json.load(open(SAVE, encoding="utf-8"))
def check(what, cond, t=12):
    end = time.time() + t
    while True:
        try: ok = cond()
        except Exception as e: ok, what = False, what if "(" in what else what
        if ok: print("OK  ", what, flush=True); return True
        if time.time() > end: break
        time.sleep(.1)
    failures.append(what); print("RATE", what, "| Compagnon :", compagnon(), "| fenêtres :", list(wins(app.pid)), flush=True)
    shot(f"rate-{len(failures)}"); return False
def page(part):
    pages = json.load(urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=5))
    return next(p for p in pages if part in p["url"])["webSocketDebuggerUrl"]
def js(code, part="index.html"):
    try: url = page(part)
    except StopIteration: url = page("tauri.localhost")
    s = websocket.create_connection(url, timeout=10, suppress_origin=True)
    s.send(json.dumps({"id": 1, "method": "Runtime.evaluate", "params": {"expression": code, "awaitPromise": True, "returnByValue": True}}))
    while True:
        m = json.loads(s.recv())
        if m.get("id") == 1: s.close(); break
    if "exceptionDetails" in m["result"]: raise RuntimeError(m["result"]["exceptionDetails"])
    return m["result"]["result"].get("value")
def invoke(cmd, **args): return js(f"window.__TAURI__.core.invoke({json.dumps(cmd)}, {json.dumps(args)})")
def target(name, geometry, full=False):
    """Fenêtre témoin, qui note les clics reçus dans un fichier."""
    log = os.path.join(tempfile.gettempdir(), f"clics-{name}.txt"); open(log, "w").close()
    code = f"import tkinter as t;w=t.Tk();w.title({name!r});w.configure(bg='#335');w.geometry({geometry!r});w.attributes('-fullscreen',{full});w.bind('<Button-1>',lambda e:open({log!r},'a').write('x'));w.attributes('-topmost',{full});w.after(300,w.focus_force);w.mainloop()"
    p = subprocess.Popen([sys.executable, "-c", code]); windows_opened.append(p)
    end = time.time() + 10
    while name not in wins() and time.time() < end: time.sleep(.1)
    time.sleep(.8)
    return p, log
def body(): x, y = compagnon(); return x, y - 40
def menu():
    """Attend qu'il s'arrête sous la souris, puis ouvre son menu. Rend le rectangle du menu, à l'écran."""
    for _ in range(5):
        x, y = body(); move(x, y); time.sleep(1); x, y = body(); click(x, y, right=True)
        if js("!document.querySelector('#menu').hidden"): break
    x, y = compagnon()
    return x - 225, y - 410
def choose(order):
    ox, oy = menu()
    r = js(f"(r=>[r.left+r.width/2,r.top+r.height/2])(document.querySelector('[data-order={order}]').getBoundingClientRect())")
    click(ox + r[0], oy + r[1])
def start(**save):
    global app
    # Lancé en administrateur, comme chez GitHub, WebView2 ignore la variable d'environnement : on passe par le registre.
    with winreg.CreateKey(winreg.HKEY_LOCAL_MACHINE, r"Software\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments") as k:
        winreg.SetValueEx(k, os.path.basename(EXE), 0, winreg.REG_SZ, "--remote-debugging-port=9222 --remote-allow-origins=*")
    os.makedirs(os.path.dirname(SAVE), exist_ok=True)
    json.dump({"night": False, "mischief": 0, "dnd": "ignore", "playful": 10, "nasty": 1, **save}, open(SAVE, "w"))
    app = subprocess.Popen([EXE])

print("écran", WIDTH, HEIGHT, "Windows", sys.getwindowsversion()[:3])
move(WIDTH - 150, HEIGHT // 2)
_, _ = target("Temoin", f"{WIDTH//2}x{HEIGHT//2}+100+60")
U.SetForegroundWindow(wins()["Temoin"][0])
start()
check("Compagnon apparaît", lambda: compagnon() and compagnon()[0] > -500, 30)
print("trajet", [(time.sleep(1), compagnon())[1] for _ in range(6)], "au premier plan :", repr(title(U.GetForegroundWindow())))
for p in psutil.Process(app.pid).children(): print("page", [a for a in p.cmdline() if "remote" in a or "disable-features" in a])
# Souris en hauteur : il s'arrête exprès à 150 pixels d'elle.
check("il rejoint la souris", lambda: abs(compagnon()[0] - (WIDTH - 150)) < 200, 40)
shot("1-bureau")
check("il n'a pas pris le clavier à la fenêtre active", lambda: title(U.GetForegroundWindow()) == "Temoin", 1)

d = invoke("desktop"); print("bureau", json.dumps(d))
t = next((w for w in d["windows"] if abs(w["left"] - 108) < 12), None)
check("la fenêtre témoin est vue, sans sa bordure invisible", lambda: t and t["movable"] and t["left"] > 100, 1)
check("Compagnon ne se voit pas lui-même", lambda: not any(abs(w["right"] - w["left"] - 450) < 2 for w in d["windows"]), 1)
if t:
    invoke("move_window", id=t["id"], x=200, y=420)
    check("déplacer une fenêtre", lambda: next((abs(w["left"] - 200) <= 1 and abs(w["top"] - 420) <= 1 for w in invoke("desktop")["windows"] if w["id"] == t["id"]), False), 3)
invoke("move_mouse", x=700, y=300)
p = W.POINT(); U.GetCursorPos(ctypes.byref(p)); check("déplacer la souris", lambda: (p.x, p.y) == (700, 300), 1)
check("sans lecteur, pas de musique", lambda: invoke("music") is False, 1)
PLAYER = ["powershell", "-NoProfile", "-Command", """
[void][Windows.Media.Playback.MediaPlayer,Windows.Media,ContentType=WindowsRuntime];[void][Windows.Media.MediaPlaybackStatus,Windows.Media,ContentType=WindowsRuntime]
$p=[Windows.Media.Playback.MediaPlayer]::new();$p.CommandManager.IsEnabled=$false # sans carte son, il ne jouerait pas : on déclare l'état
$c=$p.SystemMediaTransportControls;$c.IsEnabled=$true;$c.IsPlayEnabled=$true;$c.IsPauseEnabled=$true
$c.DisplayUpdater.Type='Music';$c.DisplayUpdater.MusicProperties.Title='Essai';$c.DisplayUpdater.Update();$c.PlaybackStatus='Playing';'lecteur '+$c.PlaybackStatus;Start-Sleep 60"""]
def heard(seconds):
    end = time.time() + seconds
    while time.time() < end:
        if invoke("music") is True: return True
        time.sleep(.2)
    return False
player = subprocess.Popen(PLAYER)
if not heard(25): # le faux lecteur ne démarre pas toujours sur ces machines : un second essai départage
    print("faux lecteur sans effet, code de sortie :", player.poll(), "; on en lance un autre", flush=True)
    player.kill(); player = subprocess.Popen(PLAYER)
check("un lecteur joue : la musique est détectée", lambda: invoke("music") is True, 25); player.kill()
check("puis il s'arrête", lambda: invoke("music") is False, 8)
invoke("open_posters")
check("le dossier des affiches s'ouvre", lambda: any("affiches" in n for n in wins()), 15)
for n, w in wins().items():
    if "affiches" in n: U.PostMessageW(w[0], 0x10, 0, 0)
time.sleep(1); U.SetForegroundWindow(wins()["Temoin"][0]); move(WIDTH - 150, HEIGHT // 2)

x, y = compagnon(); move(x - 150, y - 200); time.sleep(.2)
check("à côté de lui, les clics passent au travers", lambda: under(x - 150, y - 200) != "Compagnon", 2)
move(*body()); time.sleep(.2)
check("sur lui, il reçoit les clics", lambda: under(*body()) == "Compagnon", 3)

# Glisser jusqu'au-dessus de la fenêtre témoin : il doit se poser dessus.
for attempt in range(1, 5): # il marche peut-être : on vise juste avant de cliquer
    x, y = body(); move(x, y); time.sleep(.08); button(2); time.sleep(.2)
    move(x, y - 60); time.sleep(.4)
    if compagnon()[1] < HEIGHT - 48 - 30: break
    button(4); time.sleep(1)
print("attrapé au clic n°", attempt); y -= 60
top = next(w["top"] for w in invoke("desktop")["windows"] if w["id"] == t["id"]) if t else 420
goal = top - 60 # ses pieds juste au-dessus du bord : plus haut, il resterait accroché à la souris
for i in range(1, 21): move(x + (400 - x) * i / 20, y + (goal - y) * i / 20); time.sleep(.04)
time.sleep(.4); shot("2-glisser")
# Un essai a échoué ici une fois, sans cause visible : une fenêtre invisible comptée devant le témoin ?
print("au moment de lâcher", json.dumps([{**w, "titre": title(w["id"])} for w in invoke("desktop")["windows"]])); button(4)
check("lâché, il se pose sur la fenêtre", lambda: abs(compagnon()[1] - top) <= 3, 8); shot("3-pose")
check("le glisser n'a pas pris le clavier", lambda: title(U.GetForegroundWindow()) == "Temoin", 1)

before = saved().get("sound", True); menu(); shot("4-menu"); choose("sound")
check("le menu coupe le son", lambda: saved()["sound"] != before, 4)
choose("info"); time.sleep(2.5); shot("5-info")
time.sleep(4)

choose("settings")
check("les réglages s'ouvrent", lambda: "Réglages du compagnon" in wins(app.pid), 10); time.sleep(1); shot("6-reglages")
try:
    js("document.querySelector('#autostart').click()", "settings.html")
    def run_key():
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Run") as k: return winreg.QueryValueEx(k, "Compagnon")[0]
    check("lancement à l'ouverture de session", lambda: run_key() == f'"{EXE}"', 3)
    js("document.querySelector('#autostart').click()", "settings.html"); time.sleep(.5)
    def gone():
        try: run_key(); return False
        except FileNotFoundError: return True
    check("puis désactivé", gone, 3)
except Exception as e: failures.append(f"réglages : {e}"); print("RATE réglages", e)
U.PostMessageW(wins(app.pid).get("Réglages du compagnon", (0,))[0], 0x10, 0, 0)
check("les réglages se ferment", lambda: "Réglages du compagnon" not in wins(app.pid), 5)
move(WIDTH - 200, HEIGHT - 100)

film, _ = target("Film", "300x200", full=True)
check("il se cache pendant un plein écran", lambda: compagnon()[0] < -5000, 12); shot("7-plein-ecran")
time.sleep(8); film.kill()
check("il revient ensuite", lambda: compagnon()[0] > -500, 12)
check("et rejoint la souris", lambda: abs(compagnon()[0] - (WIDTH - 200)) < 80, 20)

choose("tower")
check("la Tour apparaît", lambda: wins(app.pid)["Compagnon Tour"][1] > -5000, 12); time.sleep(6); shot("8-tour")
check("la Tour finit et Compagnon revient", lambda: "Compagnon Tour" not in wins(app.pid) and compagnon()[0] > -500, 60)
time.sleep(8)
choose("room")
check("il entre dans sa chambre", lambda: compagnon()[0] < -5000 and wins(app.pid)["Compagnon Chambre"][1] > -5000, 25); time.sleep(3); shot("9-chambre")
w = wins(app.pid).get("Compagnon Chambre")
if w: click(w[1] + 150, w[2] + 250)
check("un clic sur la porte le fait ressortir", lambda: "Compagnon Chambre" not in wins(app.pid) and compagnon()[0] > -500, 25)
time.sleep(3); shot("10-retour")
check("après tout ça, il reçoit encore les clics", lambda: (move(*body()), time.sleep(.2), under(*body()) == "Compagnon")[-1], 8)

second = subprocess.Popen([EXE])
check("un second Compagnon se ferme aussitôt", lambda: second.poll() == 0, 5)
check("le premier reste", lambda: app.poll() is None, 1)
def tally(read): # une page peut se fermer pendant la mesure
    total = 0
    for p in family:
        try: total += read(p)
        except psutil.Error: pass
    return total
family = [psutil.Process(app.pid), *psutil.Process(app.pid).children(recursive=True)]
used = lambda: tally(lambda p: sum(p.cpu_times()[:2]))
a = used(); time.sleep(8); print(f"au repos : {len(family)} processus, {tally(lambda p: p.memory_full_info().uss) >> 20} Mo, {(used() - a) / 8 * 100:.1f} % d'un cœur")
choose("quit")
check("il quitte", lambda: app.poll() == 0, 5)
for p in windows_opened: p.kill()
print("\nÉchecs :", failures or "aucun")
sys.exit(bool(failures))
