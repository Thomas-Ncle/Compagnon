#!/bin/bash
# Bus « système » factice et vide : pas d'accès à logind ni à GDM.
exec 3< <(exec dbus-daemon --config-file="$B/bus.conf" --nofork --print-address 2>/dev/null & echo PID $!; wait)
read -r _ P <&3; read -r A <&3; export DBUS_SYSTEM_BUS_ADDRESS=$A; "$@"; r=$?; kill $P; exit $r
