#!/bin/bash
case "$HOME" in "$B"/iso/*) ;; *) echo "refus : HOME non isolé"; exit 9;; esac
[ "$GSETTINGS_BACKEND" = keyfile ] || exit 9
gnome-shell --headless --virtual-monitor 1280x800 ${MODE:+--virtual-monitor $MODE} --wayland-display wl-iso$N >$B/shell$N.log 2>&1 & SH=$!
trap 'kill $SH 2>/dev/null; wait $SH 2>/dev/null' EXIT
for i in $(seq 60); do gdbus introspect --session -d t.Bench -o /t >/dev/null 2>&1 && ok=1 && break; kill -0 $SH 2>/dev/null || break; sleep .2; done
[ "$ok" ] || { echo "shell de test indisponible"; exit 8; }
# Les essais ne commencent qu'une fois GNOME entièrement démarré.
for i in $(seq 150); do gdbus call --session -d t.Bench -o /t -m t.Bench.Ov true 2>/dev/null | grep -q "visible=false demarrage=false" && pret=1 && break; sleep .2; done
[ "$pret" ] || { echo "RATE GNOME n'a pas fini de démarrer"; exit 8; }
export WAYLAND_DISPLAY=wl-iso$N DISPLAY=$(sed -n 's/.*public X11 display \(:[0-9]*\).*/\1/p' $B/shell$N.log | head -1) XAUTHORITY=$(ls $XDG_RUNTIME_DIR/.mutter-Xwaylandauth* | head -1)
echo "X=$DISPLAY"; timeout 70 python3 -u "$1"
