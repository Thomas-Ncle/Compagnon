# Compagnon sous KDE Plasma 6 : étude

Établie en lisant le code de KWin, kscreenlocker et plasma-workspace 6.6.4. **Rien n'a encore été exécuté sous KDE.**

## Principe

Sous GNOME, le compagnon interroge l'extension. Un script KWin ne peut pas offrir de service D-Bus, seulement en appeler un (`callDBus`).
Le sens s'inverse donc : le compagnon expose `fr.compagnon.App`, et le script lui envoie l'état du bureau.

1. Au lancement, le compagnon reconnaît KDE (`org.kde.KWin` présent sur le bus).
2. Il écrit le script dans un fichier et le charge par `/Scripting` (`loadScript`, puis `run`), comme le fait kdotool. Rien à installer ni à activer, pas de reconnexion.
3. Le script envoie l'état quand il change, au plus 25 fois par seconde. Le compagnon garde le dernier reçu, que `desktop()` renvoie sans changer le reste.
4. En quittant, il décharge le script (`unloadScript`). Il le fait aussi au lancement, au cas où un plantage l'aurait laissé.

## Correspondances

| Besoin | GNOME | KDE |
|---|---|---|
| Souris | `global.get_pointer` | `workspace.cursorPos`, `cursorPosChanged` |
| Fenêtres, dans l'ordre | `get_window_actors` | `workspace.stackingOrder` + `frameGeometry` (garder `normalWindow` et `dialog`, bureau et activité courants, non réduites) |
| Zone utile par écran | `getWorkAreaForMonitor` | `workspace.clientArea(MaximizeArea, écran, bureau)` |
| Plein écran | `get_monitor_in_fullscreen` | `fullScreen` + `output` des fenêtres |
| Déplacer une fenêtre | `move_frame` | écrire `frameGeometry` en une fois, si `moveable` |
| « Ne pas déranger » | réglage GNOME | propriété `Inhibited` de `org.freedesktop.Notifications` (avec délai maximal) |
| Musique | MPRIS | MPRIS, inchangé |
| Inactivité | moniteur Mutter | `ext-idle-notify-v1` ; `GetSessionIdleTime` est refusé sous Wayland |
| Déplacer la souris | `warp_pointer` | aucune fonction dans les scripts (voir plus bas) |
| Rester au-dessus | fenêtre non gérée | identique : KWin place les fenêtres non gérées dans `OverlayLayer` |

## Ordres vers KWin

Le script ne reçoit pas d'appels. `callDBus` accepte une fonction de retour : la réponse à chaque envoi d'état peut donc contenir
« déplace la fenêtre N vers x, y ». Les identifiants KWin sont des UUID ; le script les associe aux nombres qu'utilise le compagnon.

## Points incertains

- **Attraper la souris.** KWin propose `wp_pointer_warp_v1`, mais seulement vers la surface qui a la souris, et le code d'Xwayland consulté ne
  montre pas qu'il l'emploie (il simule un verrouillage). À griser sous KDE au départ.
- **Échelle d'affichage** autre que 100 % : KWin et Xwayland peuvent compter différemment. Conversion probable à ajouter.
- **Fenêtre rangée sous la souris** : la recette contre les clics perdus a été réglée pour GNOME, à revérifier.
- **« Ne pas déranger » automatique** : Plasma l'active en plein écran par défaut. Sans conséquence, le réglage « plein écran » passe avant.
- **Session X11 de KDE** : le même script devrait convenir, non étudié en détail.

## Travail

- `kwin/compagnon.js` : le script (nouveau).
- `src-tauri/src/main.rs` : séparer les ponts GNOME et KDE, recevoir l'état, « Ne pas déranger », inactivité.
- `src/settings-page.ts`, `web/settings.html` : message selon le bureau, option souris grisée.
- `tools/banc-kde/` : équivalent du banc GNOME, avec `kwin_wayland --virtual --xwayland`.

## Essai sans installer KDE

`kwin-wayland` 6.6.7 est dans les dépôts Ubuntu : 85 paquets, 20 Mo. Ils peuvent être extraits dans un dossier temporaire, sans droits
administrateur. Le bureau Plasma complet n'y serait pas : « Ne pas déranger » et les panneaux devront être simulés ou vérifiés sur un vrai KDE.
