# Mise à jour sous Windows : l'installateur pose l'ancienne version, qui se remplace par la nouvelle. python maj.py ancien.exe dossier-du-site
import glob, json, os, shutil, subprocess, sys, time, urllib.request, winreg
import psutil, websocket
OLD, SITE = map(os.path.abspath, sys.argv[1:])
FOLDER = os.path.join(os.environ["LOCALAPPDATA"], "Programs", "Compagnon"); EXE = os.path.join(FOLDER, "Compagnon.exe")
failures = []
def check(what, cond, t=15):
    end, error = time.time() + t, ""
    while time.time() < end:
        try:
            if cond(): print("OK  ", what, flush=True); return
        except Exception as e: error = repr(e)
        time.sleep(.2)
    failures.append(what); print("RATE", what, error, flush=True)
def running(): return [p.pid for p in psutil.process_iter(["name"]) if (p.info["name"] or "").lower() == "compagnon.exe"]
def version():
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Compagnon") as k: return winreg.QueryValueEx(k, "DisplayVersion")[0]
def invoke(cmd):
    pages = json.load(urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=5))
    s = websocket.create_connection(pages[0]["webSocketDebuggerUrl"], timeout=60, suppress_origin=True)
    code = f"window.__TAURI__.core.invoke({json.dumps(cmd)}).then(v=>({{v}}),e=>({{e:String(e)}}))"
    s.send(json.dumps({"id": 1, "method": "Runtime.evaluate", "params": {"expression": code, "awaitPromise": True, "returnByValue": True}}))
    while True:
        m = json.loads(s.recv())
        if m.get("id") == 1: s.close(); return m["result"]["result"].get("value")
with winreg.CreateKey(winreg.HKEY_LOCAL_MACHINE, r"Software\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments") as k:
    winreg.SetValueEx(k, "Compagnon.exe", 0, winreg.REG_SZ, "--remote-debugging-port=9222 --remote-allow-origins=*")
site = subprocess.Popen([sys.executable, "-m", "http.server", "8765", "--bind", "127.0.0.1", "-d", SITE])
subprocess.run([OLD, "/S"], check=True)
before = version(); print("version installée", before)
app = subprocess.Popen([EXE]); found = None
def look():
    global found
    found = invoke("check_update"); return found.get("v")
check("la nouvelle version est trouvée", look, 40); print(found)
check("elle peut s'installer toute seule", lambda: found["v"]["auto"] and found["v"]["version"] == "99.0.0", 1)
new = glob.glob(SITE + "/*installateur.exe")[0]; good = open(new, "rb").read()
open(new, "ab").write(b"x"); reply = invoke("install_update"); print(reply)
check("un installateur modifié est refusé", lambda: "modifié" in reply["e"] and version() == before and app.poll() is None, 1)
open(new, "wb").write(good); stamp = os.path.getmtime(EXE)
try: print(invoke("install_update"))
except Exception as e: print("la page s'est fermée :", type(e).__name__)
check("l'ancien se ferme", lambda: app.poll() is not None, 20)
check("la nouvelle version est installée", lambda: version() == "99.0.0", 40)
check("le nouveau programme démarre", lambda: running() and app.pid not in running(), 20)
check("il répond", lambda: invoke("version"), 30)
for p in running(): psutil.Process(p).kill()

# Une copie venue du .zip : la mise à jour installe le programme et lui confie le lancement automatique.
time.sleep(2); copy = os.path.join(os.environ["TEMP"], "copie"); shutil.copytree(FOLDER, copy, dirs_exist_ok=True)
os.remove(copy + "/Desinstaller.exe"); os.remove(EXE); RUN = r"Software\Microsoft\Windows\CurrentVersion\Run"
with winreg.CreateKey(winreg.HKEY_CURRENT_USER, RUN) as k: winreg.SetValueEx(k, "Compagnon", 0, winreg.REG_SZ, f'"{copy}\\Compagnon.exe"')
app = subprocess.Popen([copy + "/Compagnon.exe"])
check("la copie du .zip trouve la nouvelle version", lambda: look()["auto"], 40)
try: print(invoke("install_update"))
except Exception as e: print("la page s'est fermée :", type(e).__name__)
check("la version installée prend sa place", lambda: [psutil.Process(p).exe().lower() for p in running()] == [EXE.lower()], 60)
with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN) as k: check("et le lancement automatique", lambda: winreg.QueryValueEx(k, "Compagnon")[0] == f'"{EXE}"', 1)
for p in running(): psutil.Process(p).kill()
site.kill(); print("Échecs :", failures or "aucun"); sys.exit(bool(failures))
