# Crée les paquets .deb et .rpm, et l'extension GNOME seule. python paquet-linux.py programme version dossier
import os, shutil, subprocess, sys, zipfile

program, version, out = os.path.abspath(sys.argv[1]), sys.argv[2], os.path.abspath(sys.argv[3])
here = os.path.dirname(os.path.abspath(__file__))
stage = os.path.join(here, "../src-tauri/target/paquet-linux")
root = f"{stage}/racine"
shutil.rmtree(stage, ignore_errors=True)
os.makedirs(out, exist_ok=True)
def put(path, text=None, copy=None, mode=0o644):
    path = f"{root}/{path}"; os.makedirs(os.path.dirname(path), exist_ok=True)
    if copy: shutil.copyfile(copy, path)
    else: open(path, "w", encoding="utf-8").write(text)
    os.chmod(path, mode)
ABOUT = "Un petit compagnon qui vit sur ton bureau"
LONG = ("Il marche, danse, dort, grimpe sur les fenêtres et se laisse attraper à la souris.",
        "Quatre compagnons au choix : un robot, un renard en papier et deux bonshommes bâtons.",
        "Sous GNOME 50, active son extension depuis ses réglages pour qu'il voie la souris et les fenêtres.")
put("usr/bin/compagnon", copy=program, mode=0o755)
put("usr/share/icons/hicolor/256x256/apps/compagnon.png", copy=f"{here}/../src-tauri/icons/icon.png")
put("usr/share/applications/fr.compagnon.desktop",
    f"[Desktop Entry]\nType=Application\nName=Compagnon\nComment={ABOUT}\nExec=/usr/bin/compagnon\nIcon=compagnon\nCategories=Game;\nStartupWMClass=compagnon\n")
put("usr/share/doc/compagnon/copyright",
    "Compagnon\nCopyright (C) 2026 Thomas-Ncle\nLicence : GPL, version 3 ou ultérieure. Sources : https://github.com/Thomas-Ncle/Compagnon\n\n"
    + open(f"{here}/../../LICENSE", encoding="utf-8").read())
for name in ("extension.js", "metadata.json"):
    put(f"usr/share/gnome-shell/extensions/compagnon@local/{name}", copy=f"{here}/../gnome-extension/compagnon@local/{name}")
with zipfile.ZipFile(f"{out}/Compagnon-{version}-extension-gnome.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for name in ("extension.js", "metadata.json"): z.write(f"{here}/../gnome-extension/compagnon@local/{name}", name)
    z.write(f"{here}/../../LICENSE", "LICENSE")
for folder, _, _ in os.walk(root): os.chmod(folder, 0o755)
size = sum(os.path.getsize(os.path.join(d, f)) for d, _, files in os.walk(root) for f in files) // 1024

spec = f"{stage}/compagnon.spec"
open(spec, "w", encoding="utf-8").write(f"""Name: compagnon
Version: {version}
Release: 1
Summary: {ABOUT}
License: GPL-3.0-or-later
%global debug_package %{{nil}}
%global __strip /bin/true
%description
{chr(10).join(LONG)}
%install
mkdir -p %{{buildroot}} && cp -a {root}/. %{{buildroot}}/
%files
/usr/bin/compagnon
/usr/share/applications/fr.compagnon.desktop
/usr/share/doc/compagnon
/usr/share/icons/hicolor/256x256/apps/compagnon.png
/usr/share/gnome-shell/extensions/compagnon@local
""")
# Les bibliothèques nécessaires sont relevées par rpmbuild, sous un nom commun à toutes les distributions.
subprocess.run(["rpmbuild", "-bb", "--quiet", "--define", f"_topdir {stage}/rpm", "--define", "_build_id_links none", spec], check=True)
shutil.copy(f"{stage}/rpm/RPMS/x86_64/compagnon-{version}-1.x86_64.rpm", out)

os.makedirs(f"{root}/DEBIAN")
open(f"{root}/DEBIAN/control", "w", encoding="utf-8").write(f"""Package: compagnon
Version: {version}
Architecture: amd64
Maintainer: Thomas-Ncle <99963149+Thomas-Ncle@users.noreply.github.com>
Installed-Size: {size}
Depends: libc6 (>= 2.39), libwebkit2gtk-4.1-0, libgtk-3-0t64 | libgtk-3-0, libdbus-1-3
Recommends: gstreamer1.0-plugins-good, pkexec
Section: games
Priority: optional
Description: {ABOUT}
""" + "".join(f" {line}\n" for line in LONG))
subprocess.run(["dpkg-deb", "--root-owner-group", "--build", root, f"{out}/compagnon_{version}_amd64.deb"], check=True)
