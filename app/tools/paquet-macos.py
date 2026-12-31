# Assemble Compagnon.app et son archive, sur un Mac. python paquet-macos.py programme [programme...] archive.zip [image.dmg]
# Plusieurs programmes (Apple Silicon, Intel) sont réunis en un seul.
import os, plistlib, re, shutil, subprocess, sys
from PIL import Image

paths = [os.path.abspath(a) for a in sys.argv[1:]]
image = paths.pop() if paths[-1].endswith(".dmg") else None
*programs, out = paths
here = os.path.dirname(os.path.abspath(__file__))
version = os.environ.get("VERSION") or re.search(r'^version = "(.+)"', open(f"{here}/../src-tauri/Cargo.toml").read(), re.M)[1]
stage = os.path.join(here, "../src-tauri/target/paquet")
folder, app = f"{stage}/Compagnon", f"{stage}/Compagnon/Compagnon.app"
shutil.rmtree(stage, ignore_errors=True)
os.makedirs(f"{app}/Contents/MacOS"); os.makedirs(f"{app}/Contents/Resources")
run = lambda *a: subprocess.run(a, check=True)
run("lipo", "-create", *programs, "-output", f"{app}/Contents/MacOS/compagnon")
os.chmod(f"{app}/Contents/MacOS/compagnon", 0o755)

source = Image.open(f"{here}/../src-tauri/icons/icon.png").convert("RGBA")
side = max(source.size)
square = Image.new("RGBA", (side, side))
square.paste(source, ((side - source.width) // 2, (side - source.height) // 2))
square.resize((1024, 1024), Image.LANCZOS).save(f"{app}/Contents/Resources/compagnon.icns")
with open(f"{app}/Contents/Info.plist", "wb") as f:
    plistlib.dump({
        "CFBundleName": "Compagnon", "CFBundleDisplayName": "Compagnon", "CFBundleIdentifier": "fr.compagnon.app",
        "CFBundleExecutable": "compagnon", "CFBundleIconFile": "compagnon", "CFBundlePackageType": "APPL",
        "CFBundleShortVersionString": version, "CFBundleVersion": version, "CFBundleDevelopmentRegion": "fr",
        "LSMinimumSystemVersion": "11.0", "LSUIElement": True, "NSHighResolutionCapable": True,
    }, f)
shutil.copyfile(f"{here}/../../LICENSE", f"{app}/Contents/Resources/LICENSE.txt") # avant la signature, qui couvre tout le dossier
# Signature anonyme : gratuite, et exigée par les Mac récents pour lancer un programme.
run("codesign", "--force", "--deep", "--sign", "-", app)
run("codesign", "--verify", "--strict", app)

shutil.copyfile(f"{here}/../../LICENSE", f"{folder}/LICENSE.txt")
open(f"{folder}/LISEZMOI.txt", "w", encoding="utf-8").write("""Compagnon pour macOS

1. Glisse « Compagnon » dans ton dossier Applications, puis ouvre-le.
2. macOS le bloque, car il n'est pas signé par un compte Apple payant. Va dans « Réglages Système »,
   « Confidentialité et sécurité », puis clique sur « Ouvrir quand même ». Ce n'est à faire qu'une fois par version.

Glisse le compagnon pour le déplacer. Clic droit sur lui pour le menu et les réglages. Il a aussi une icône dans la barre des menus.

Autorisations, toutes facultatives (« Réglages Système », « Confidentialité et sécurité ») :
- « Accessibilité » : pour qu'il puisse déplacer tes fenêtres, si tu permets cette bêtise dans ses réglages.
- « Accès complet au disque » : pour qu'il sache que « Ne pas déranger » est activé. macOS ne le dit pas autrement.
Après une mise à jour, macOS peut les redemander.

Pour l'enlever : décoche le lancement à l'ouverture de session dans ses réglages, quitte-le, puis mets-le à la corbeille.
Ses réglages sont dans ~/Library/Application Support/fr.compagnon.app

Logiciel libre, sous licence GPL version 3 ou ultérieure (fichier LICENSE.txt). Copyright (C) 2026 Thomas-Ncle
Sources : https://github.com/Thomas-Ncle/Compagnon
""")
if os.path.exists(out): os.remove(out)
run("ditto", "-c", "-k", "--keepParent", folder, out)
print(f"Archive prête : {out} ({os.path.getsize(out) // 1024} Ko)")
if image:
    os.symlink("/Applications", f"{folder}/Applications") # on y glisse l'application
    run("hdiutil", "create", "-volname", "Compagnon", "-srcfolder", folder, "-ov", "-format", "UDZO", image)
