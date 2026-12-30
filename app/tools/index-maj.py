# Écrit l'index signé des mises à jour : version, nom et empreinte de chaque fichier installable.
# python index-maj.py version dossier clé-privée.pem [clé publique attendue, en hexadécimal]
import glob, hashlib, json, os, subprocess, sys

version, folder, key = sys.argv[1:4]
ssl = os.environ.get("OPENSSL", "openssl")
KINDS = {"deb": "*.deb", "rpm": "*.rpm", "windows": "*installateur.exe", "macos": "*.dmg"}
files = {}
for kind, pattern in KINDS.items():
    found = glob.glob(f"{folder}/{pattern}")
    if len(found) > 1: sys.exit(f"Plusieurs fichiers pour {kind} : {found}")
    if found: files[kind] = {"name": os.path.basename(found[0]), "sha256": hashlib.sha256(open(found[0], "rb").read()).hexdigest()}
if not files: sys.exit("Aucun fichier installable")
public = subprocess.run([ssl, "pkey", "-in", key, "-pubout", "-outform", "DER"], check=True, capture_output=True).stdout[-32:].hex()
if len(sys.argv) > 4 and sys.argv[4].strip() != public: sys.exit("La clé privée ne correspond pas à la clé publique du programme")
index, sign = f"{folder}/mise-a-jour.json", f"{folder}/mise-a-jour.sig"
with open(index, "w", encoding="utf-8", newline="\n") as f: json.dump({"version": version, "files": files}, f, indent=1)
subprocess.run([ssl, "pkeyutl", "-sign", "-rawin", "-inkey", key, "-in", index, "-out", sign], check=True)
if os.path.getsize(sign) != 64: sys.exit("Signature inattendue")
print("Index signé pour", version, ":", ", ".join(files))
