# Mise à jour sous macOS, par le vrai bouton des réglages. python maj.py Compagnon.app dossier-du-site dossier-des-captures
import glob, json, os, plistlib, subprocess, sys, time, urllib.request
import Quartz as Q
from ApplicationServices import AXUIElementCopyAttributeValue, AXUIElementCreateApplication, AXUIElementPerformAction
APP, SITE, OUT = map(os.path.abspath, sys.argv[1:])
EXE = APP + "/Contents/MacOS/compagnon"; failures = []; os.makedirs(OUT, exist_ok=True)
def shot(n): subprocess.run(["screencapture", "-x", f"{OUT}/{n}.png"])
def check(what, cond, t=15):
    end, error = time.time() + t, ""
    while time.time() < end:
        try:
            if cond(): print("OK  ", what, flush=True); return True
        except Exception as e: error = repr(e)
        time.sleep(.2)
    failures.append(what); print("RATE", what, error, flush=True); shot(f"rate-maj-{len(failures)}")
def version(): return plistlib.load(open(APP + "/Contents/Info.plist", "rb"))["CFBundleShortVersionString"]
def pids(): return [int(p) for p in subprocess.run(["pgrep", "-f", EXE], capture_output=True, text=True).stdout.split()]
def attribute(e, name): error, value = AXUIElementCopyAttributeValue(e, name, None); return None if error else value
def words(e): return " ".join(str(attribute(e, n) or "") for n in ("AXTitle", "AXDescription", "AXValue"))
def search(e, ok, depth=0):
    if ok(e): return e
    if depth < 25:
        for child in attribute(e, "AXChildren") or []:
            found = search(child, ok, depth + 1)
            if found: return found
def page(): return next((w for w in attribute(AXUIElementCreateApplication(app.pid), "AXWindows") or [] if attribute(w, "AXTitle") == "Réglages du compagnon"), None)
def button(): return search(page(), lambda e: attribute(e, "AXRole") == "AXButton" and "Installer la mise à jour" in words(e))
def says(text): return search(page(), lambda e: text in words(e)) is not None
def post(kind, x, y, b=0): Q.CGEventPost(Q.kCGHIDEventTap, Q.CGEventCreateMouseEvent(None, kind, (x, y), b))
def feet():
    for w in Q.CGWindowListCopyWindowInfo(1, 0) or []:
        b = w["kCGWindowBounds"]
        if w["kCGWindowOwnerPID"] == app.pid and (b["Width"], b["Height"]) == (450, 510): return b["X"] + 225, b["Y"] + 410
save = os.path.expanduser("~/Library/Application Support/fr.compagnon.app/reglages.json"); os.makedirs(os.path.dirname(save), exist_ok=True)
json.dump({"companion": "robot", "night": False, "mischief": 0, "dnd": "ignore", "sound": False}, open(save, "w"))
# « python -m http.server » cherche d'abord le nom de la machine sur le réseau, ce qui prend plus de 30 s sur ces Mac.
SERVER = "import functools, http.server as h, socketserver, sys; socketserver.ThreadingTCPServer(('127.0.0.1', 8765), functools.partial(h.SimpleHTTPRequestHandler, directory=sys.argv[1])).serve_forever()"
site = subprocess.Popen([sys.executable, "-c", SERVER, SITE])
check("le faux site répond", lambda: urllib.request.urlopen("http://127.0.0.1:8765/mise-a-jour.json", timeout=2).status == 200, 20)
before = version(); app = subprocess.Popen([EXE]); check("le compagnon apparaît", feet, 30); time.sleep(3)
for _ in range(3): # menu, ligne « Réglages »
    x, y = feet(); post(Q.kCGEventMouseMoved, x, y - 40); time.sleep(1.2); x, y = feet()
    post(Q.kCGEventMouseMoved, x, y - 40); post(Q.kCGEventRightMouseDown, x, y - 40, 1); time.sleep(.05); post(Q.kCGEventRightMouseUp, x, y - 40, 1); time.sleep(.6)
    x, y = feet(); x = min(max(x, 125), Q.CGDisplayBounds(Q.CGMainDisplayID()).size.width - 125) + 3
    post(Q.kCGEventMouseMoved, x, y - 156); time.sleep(.2); post(Q.kCGEventLeftMouseDown, x, y - 156); time.sleep(.05); post(Q.kCGEventLeftMouseUp, x, y - 156); time.sleep(3)
    if page(): break
check("les réglages proposent la mise à jour", button, 15); shot("maj-1")
new = glob.glob(SITE + "/*.dmg")[0]; good = open(new, "rb").read()
open(new, "ab").write(b"x"); AXUIElementPerformAction(button(), "AXPress")
check("une image modifiée est refusée", lambda: says("modifié") and version() == before and app.poll() is None, 20); shot("maj-2")
open(new, "wb").write(good); check("on peut réessayer", button, 5); AXUIElementPerformAction(button(), "AXPress")
check("la nouvelle version est en place", lambda: version() == "99.0.0", 60)
check("l'ancien se ferme", lambda: app.poll() is not None, 15)
check("le nouveau démarre", lambda: pids() and app.pid not in pids(), 20)
check("sa signature est valable", lambda: subprocess.run(["codesign", "--verify", "--strict", APP]).returncode == 0, 1)
check("rien ne traîne à côté", lambda: not glob.glob(os.path.dirname(APP) + "/.Compagnon-*"), 5); time.sleep(4); shot("maj-3")
for p in pids(): os.kill(p, 15)
site.kill(); print("Échecs :", failures or "aucun"); sys.exit(bool(failures))
