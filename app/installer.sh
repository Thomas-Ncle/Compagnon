#!/usr/bin/env bash
# Installe le compagnon pour cet utilisateur, sans droits administrateur. « ./installer.sh --enlever » le désinstalle.
set -euo pipefail
cd "$(dirname "$0")"
data="${XDG_DATA_HOME:-$HOME/.local/share}"
config="${XDG_CONFIG_HOME:-$HOME/.config}"
app="$data/compagnon/compagnon"
desktop="$data/applications/fr.compagnon.desktop"
icon="$data/icons/hicolor/256x256/apps/compagnon.png"
extension="$data/gnome-shell/extensions/compagnon@local"

if [ "${1:-}" = --enlever ]; then
  rm -f "$app" "$desktop" "$icon" "$config/autostart/fr.compagnon.desktop"
  rmdir "$data/compagnon" 2>/dev/null || true
  gnome-extensions uninstall compagnon@local 2>/dev/null || true
  echo "Le compagnon est désinstallé. Tes réglages et affiches restent dans $config/fr.compagnon.app"
  exit 0
fi

new=src-tauri/target/release/compagnon
[ -x "$new" ] || { echo "Version optimisée absente : lance d'abord « make compiler »"; exit 1; }
mkdir -p "$(dirname "$app")" "$(dirname "$desktop")" "$(dirname "$icon")" "$extension"
install -m 755 "$new" "$app.new" && mv "$app.new" "$app" # remplaçable même s'il tourne
install -m 644 src-tauri/icons/icon.png "$icon"
install -m 644 gnome-extension/compagnon@local/* "$extension/"
cat > "$desktop" <<D
[Desktop Entry]
Type=Application
Name=Compagnon
Comment=Un petit compagnon qui vit sur ton bureau
Exec="$app"
Icon=compagnon
Categories=Game;
StartupWMClass=compagnon
D
update-desktop-database "$(dirname "$desktop")" 2>/dev/null || true
echo "Le compagnon est installé : cherche « Compagnon » dans tes applications."
echo "Extension GNOME copiée. Déconnecte-toi, reconnecte-toi, puis : Réglages du compagnon, « Activer l'extension »."
