#!/usr/bin/env bash
# Crée la clé qui signe les mises à jour : la partie secrète va dans les secrets de GitHub et dans notes-privees/, la partie publique dans le programme.
set -euo pipefail
cd "$(dirname "$0")/../.."
secret=notes-privees/cle-mise-a-jour.pem public=app/src-tauri/cle-publique.txt
[ ! -s "$public" ] && [ ! -e "$secret" ] || { echo "Une clé existe déjà. La remplacer empêcherait les versions installées de se mettre à jour."; exit 1; }
git check-ignore -q "$secret" || { echo "Refus : $secret serait publié."; exit 1; }
depot=$(gh repo view --json nameWithOwner -q .nameWithOwner)
mkdir -p notes-privees
(umask 077 && openssl genpkey -algorithm ed25519 -out "$secret")
gh secret set CLE_MISE_A_JOUR -R "$depot" < "$secret"
openssl pkey -in "$secret" -pubout -outform DER | tail -c 32 | od -An -v -tx1 | tr -d ' \n' > "$public"
echo "Clé créée et rangée dans les secrets de $depot. Copie $secret en lieu sûr : sans elle, plus de mise à jour automatique."
