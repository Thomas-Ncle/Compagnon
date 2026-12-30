# Clé et adresse d'essai des mises à jour. La clé est connue de tous : jamais pour une version publiée.
# python essai-maj.py cle.pem  écrit la clé privée et affiche les variables à donner à la compilation.
import base64, os, subprocess, sys
der = bytes.fromhex("302e020100300506032b657004220420") + b"compagnon-essai-sans-secret-0000"
with open(sys.argv[1], "w") as f: f.write("-----BEGIN PRIVATE KEY-----\n" + base64.b64encode(der).decode() + "\n-----END PRIVATE KEY-----\n")
public = subprocess.run([os.environ.get("OPENSSL", "openssl"), "pkey", "-in", sys.argv[1], "-pubout", "-outform", "DER"], check=True, capture_output=True).stdout[-32:].hex()
print(f"COMPAGNON_SITE=http://127.0.0.1:8765\nCOMPAGNON_CLE={public}")
