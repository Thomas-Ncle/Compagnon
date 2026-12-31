# Range le compagnon pour Windows dans une archive : le programme, la bibliothèque dont il a besoin, et un mode d'emploi.
import os, sys, zipfile

build, out = sys.argv[1:]
NOTICE = """Compagnon pour Windows 10 et 11

1. Clic droit sur l'archive, « Extraire tout… ». Garde les fichiers ensemble dans le même dossier.
2. Ouvre « Compagnon.exe ».
3. Windows peut afficher « Windows a protégé votre ordinateur », car le programme n'est pas signé :
   clique sur « Informations complémentaires », puis « Exécuter quand même ».

Glisse le compagnon pour le déplacer. Clic droit sur lui pour le menu et les réglages.
S'il ne s'ouvre pas sous Windows 10, installe « WebView2 Runtime » depuis le site de Microsoft.

Pour l'enlever : décoche le lancement à l'ouverture de session dans ses réglages, quitte-le, puis supprime ce dossier.
Ses réglages sont dans %APPDATA%\\fr.compagnon.app

Logiciel libre, sous licence GPL version 3 ou ultérieure (fichier LICENSE.txt). Copyright (C) 2026 Thomas-Ncle
Sources : https://github.com/Thomas-Ncle/Compagnon
"""
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    z.write(os.path.join(build, "compagnon.exe"), "Compagnon/Compagnon.exe")
    z.write(os.path.join(build, "WebView2Loader.dll"), "Compagnon/WebView2Loader.dll")
    z.write(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../LICENSE"), "Compagnon/LICENSE.txt")
    z.writestr("Compagnon/LISEZMOI.txt", "\ufeff" + NOTICE.replace("\n", "\r\n"))
print(f"Archive prête : {out} ({os.path.getsize(out) // 1024} Ko)")
