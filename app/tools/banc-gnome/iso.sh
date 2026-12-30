#!/bin/bash
# Usage : iso.sh commande... ; tout l'environnement est fixé AVANT le démarrage du bus.
B=$(cd "$(dirname "$0")" && pwd); R=$B/iso/${N:-0}; rm -rf "$R"; mkdir -p "$R"/{home/.config/glib-2.0/settings,home/.local/share/gnome-shell/extensions,home/.cache}
# Copie du cache audio : sans lui, GStreamer bloque la page 4 à 5 s au premier démarrage.
[ -d ~/.cache/gstreamer-1.0 ] || gst-inspect-1.0 >/dev/null 2>&1 # le crée, sur une machine neuve
cp -r ~/.cache/gstreamer-1.0 "$R/home/.cache/" 2>/dev/null
RUN=$(mktemp -d /tmp/compagnon-banc.XXXXXX) # chemin court : un socket Unix est limité à 108 caractères
cp -r "$B/bench@local" "$Q/gnome-extension/compagnon@local" "$R/home/.local/share/gnome-shell/extensions/"
cat > "$R/home/.config/glib-2.0/settings/keyfile" <<K
[org/gnome/shell]
enabled-extensions=['bench@local', 'compagnon@local', 'ubuntu-appindicators@ubuntu.com']
welcome-dialog-last-shown-version='99'
start-in-overview=false
K
# Sans serveur de son ici, ouvrir une vraie sortie bloque la page une fois sur sept (greffon ALSA de PipeWire) : sortie factice.
env -i N=${N:-0} MODE=$MODE PROGRAMME=$PROGRAMME SITE_MAJ=$SITE_MAJ PATH=/usr/bin:/bin LANG=C.UTF-8 USER=$USER B=$B Q=$Q HOME=$R/home XDG_RUNTIME_DIR=$RUN \
 XDG_CONFIG_HOME=$R/home/.config XDG_DATA_HOME=$R/home/.local/share XDG_CACHE_HOME=$R/home/.cache XDG_STATE_HOME=$R/home/.state \
 GST_PLUGIN_FEATURE_RANK=openalsink:NONE,alsasink:NONE,pulsesink:NONE,pipewiresink:NONE,jackaudiosink:NONE,osssink:NONE,oss4sink:NONE \
 GSETTINGS_BACKEND=keyfile XDG_SESSION_TYPE=wayland XDG_CURRENT_DESKTOP=GNOME NO_AT_BRIDGE=1 GTK_A11Y=none \
 dbus-run-session --config-file="$B/bus.conf" -- "$@"
code=$?; rm -rf --one-file-system "$RUN"; exit $code
