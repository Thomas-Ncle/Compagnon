# Compagnon : l'application

Le compagnon vit sur un bureau GNOME/Wayland, Windows 10 et 11 ou macOS, dans une fenêtre Tauri transparente.

Les commandes se lancent depuis la racine du projet ; `make` seul les liste.

- `make installer` : installe le compagnon dans les applications, sans droits administrateur, et copie l'extension GNOME (sans elle, il ne voit ni la souris, ni les fenêtres, ni le plein écran, ni « Ne pas déranger »). Elle s'active par le bouton des réglages, après une reconnexion. `make desinstaller` l'enlève.
- `make lancer` : lance le compagnon sans l'installer. Glisser pour le déplacer, clic droit pour le menu.
- `make compiler` : tests et compilation. Demande Rust, Node.js et
  `sudo apt install pkg-config libwebkit2gtk-4.1-dev libgtk-3-dev`
- Relâché en l'air, il reste accroché à la souris et laisse passer les clics ; une secousse le fait lâcher, sinon il lâche au bout de 10 secondes.
  Posé juste au-dessus d'une fenêtre ou lancé d'un geste vif, il tombe.
- Icône dans la barre du haut : envoyer le compagnon dans sa chambre ou le rappeler, sons, réglages, quitter. Sous GNOME, demande l'extension AppIndicator, présente d'office sur Ubuntu ; sans elle, le compagnon marche sans icône.
- Chambre : cliquer sur la porte (sortir), les meubles ou le projecteur (affiche suivante). En pause, seule la porte reste : cliquer dessus le fait revenir.
- Tour en fusée : cliquer sur l'interrupteur quand il clignote (sinon il s'enclenche seul après 9 s). Pendant la descente, un clic sur le parachute le coupe : il tombe, sonné mais indemne. Le compagnon doit être au sol.
- Info du jour : une phrase et la date. Spontanée quand il s'ennuie, au plus tous les quarts d'heure.
- Réglages (menu, « Réglages… ») : compagnon, taille, volume, bêtises permises et fréquence, conduite en plein écran et en « Ne pas déranger » (disparaître, chambre, dormir, ignorer), nuit, musique, retour, écrans, décor, dossier des affiches, lancement automatique. Attraper la souris et déplacer les fenêtres sont coupés au départ.
- Mode bataille (réglages, Gribouille et Virgule seulement) : « Fais ton show » devient une bataille en avion de papier, un duel à l'épée
  de lumière ou un duel contre des comètes (`src/companions/battles.ts`, `duel.ts`). Scènes et adversaires originaux.
- Affiches libres : 8 images du domaine public, dans `web/affiches/` ([sources](web/affiches/SOURCES.md)).
- Affiches personnelles : images à déposer dans `~/.config/fr.compagnon.app/affiches/`.
- Caractère et réglages : `~/.config/fr.compagnon.app/reglages.json`

| Dossier | Contenu |
|---|---|
| `src/core/` | comportement, sans dépendance au système (tests dans `test/`) |
| `src/companions/` | les compagnons originaux : gestuelle (`pose.ts`), dessin (`draw.ts`), grenier et fusée (`decor.ts`), sons (`voice.ts`) |
| `src/player.ts` | lecture d'animations vectorielles |
| `src-tauri/` | fenêtre et accès au bureau : `linux.rs`, `windows.rs` et `macos.rs` pour ce qui dépend du système, `tray.rs` pour l'icône hors de Linux |
| `gnome-extension/` | position de la souris et des fenêtres, sans titre ni nom d'application |
| `src/tower.ts`, `src/core/tower.ts` | tour en fusée : fenêtre et déroulé |
| `src/room.ts` | chambre, dans sa propre fenêtre |
| `src/settings.ts`, `src/settings-page.ts` | réglages et leur page |
| `src/core/screens.ts` | passage d'un écran à l'autre |
| `src/menu.ts`, `src/sounds.ts` | menu et sons |
| `web/{anims,sounds,menu,walls,news.json}` | données d'un personnage personnel, facultatives, hors du dépôt |

La fenêtre est « non gérée » (override-redirect) : sinon les extensions de pavage comme gnome-mosaic la déplacent.

La boucle vérifie l'heure avant chaque image : sous forte charge (quatre GNOME de test à la fois), `setTimeout` est
revenu immédiatement et le compagnon s'emballait. Cause exacte non trouvée ; `nap` (Rust) prend alors le relais.

La chambre, la Tour et les réglages ne sont chargés qu'à l'ouverture, puis fermés.

Ne jamais masquer une fenêtre (`hide`) : si la souris est dessus, GNOME n'envoie plus de clics au compagnon. `set_visible` vide sa
zone cliquable puis la range hors de l'écran. Au tout premier lancement sur un compte sans cache GStreamer, la page se bloque 4 à 5 s.

## Windows

`make windows` crée `Compagnon-windows.zip` depuis Linux (`sudo apt install gcc-mingw-w64-x86-64 python3-pil`, et `rustup`).

- Pas d'extension : la souris, les fenêtres, le plein écran et l'inactivité se lisent directement.
- Une fenêtre Windows est cliquable en entier ou pas du tout : `watch_mouse` la bascule selon la position de la souris, 40 fois par seconde.
- WebView2 endort les pages cachées ; `BROWSER` (main.rs) l'en empêche, sinon le compagnon ne revient pas après un plein écran.
- « Ne pas déranger » se lit par une fonction non documentée de Windows. Si elle disparaît, le compagnon l'ignore.
- Écrans réglés à des échelles différentes : Windows agrandit l'image, un peu floue sur les écrans secondaires.

`.github/workflows/windows.yml` compile avec les compagnons originaux et lance `tools/banc-windows/essai.py`
sur un vrai Windows, à chaque envoi qui touche au code. Les captures d'écran sont jointes à l'essai pendant 3 jours.

## macOS

`make macos` crée `Compagnon-macos.zip`, seulement sur un Mac. `.github/workflows/macos.yml` le fait à chaque envoi qui touche au code,
avec les compagnons originaux, puis lance `tools/banc-macos/essai.py` sur un vrai Mac. L'application reste jointe 7 jours, les captures 3 jours.
À chaque envoi, Apple Silicon seulement, pour ménager le quota (une minute de Mac coûte dix fois une minute de Linux) ; lancé à la main
(« Run workflow »), il crée une application qui marche aussi sur les Mac Intel.

- Signature anonyme, sans compte Apple : au premier lancement, « Réglages Système », « Confidentialité et sécurité », « Ouvrir quand même ».
- Souris, fenêtres, plein écran et inactivité se lisent sans autorisation. Déplacer les fenêtres demande « Accessibilité » : macOS le propose
  quand cette bêtise est permise dans les réglages. Après une mise à jour, il peut falloir la redonner.
- « Ne pas déranger » : macOS ne le dit pas aux applications. Il est lu dans un fichier, seulement avec « Accès complet au disque ».
- Musique : toute application qui fait du son sans écouter le micro (macOS 14.4 et suivants). Une vidéo compte donc aussi.
- `constrainFrameRect` est neutralisée : sinon macOS garde la fenêtre sous la barre des menus, et le compagnon ne peut ni se poser haut ni grimper.
- Des fonctions non documentées d'Apple évitent de prendre le clavier et de ralentir la page cachée. Si elles disparaissent, le programme marche sans.
- `--etat`, `--deplacer id x y` et `--souris x y` servent à l'essai : le programme répond et se ferme sans ouvrir de fenêtre.

## Essai dans un GNOME isolé

`.github/workflows/linux.yml` les rejoue aussi sur GitHub, avec Boulon, à chaque envoi qui touche au code (ou à la main, bouton « Run workflow »).
`tour.py` et `liens.py` demandent des données facultatives et sont ignorés sans elles.

`tools/banc-gnome` rejoue dans un GNOME sans écran marche, pose et glisser (`full.py`), menu (`menu.py`), chambre (`chambre.py`), Tour (`tour.py`), glisser (`glisser.py`), info (`info.py`),
bêtises (`betises.py`), mode discret (`discret.py`, `sommeil.py`), réglages (`reglages.py`), musique (`musique.py`), liens (`liens.py`), icône de la barre (`barre.py`), accroche à la souris (`accroche.py`), compagnons (`compagnons.py`, `fusee.py`, `duel.py`), mémoire (`memoire.py`) et deux écrans (`MODE=1024x768`, `ecrans.py`). Pas plus de deux à la fois : la mémoire graphique sature.

    make essai-full      # un seul
    make essais          # tous, à la suite

`iso.sh` fixe l'environnement **avant** de démarrer le bus : sinon `dconf` écrit dans les vrais réglages.

## Publier une version

Mettre la version dans `src-tauri/Cargo.toml`, enregistrer, puis par exemple `git tag v0.1.0 && git push origin v0.1.0`.
`.github/workflows/publier.yml` construit les paquets, les installe, les essaie, et ne publie que si tout passe. Le texte de la version est dans
`docs/publication.md`.

## Mises à jour

- `src-tauri/src/update.rs` lit `mise-a-jour.json` dans la dernière publication, vérifie sa signature Ed25519 (`cle-publique.txt`), puis l'empreinte du fichier téléchargé. Une version égale ou plus ancienne est refusée.
- Installation : `pkexec apt-get` ou `dnf` sous Linux, l'installateur avec `/S /MAJ` sous Windows, remplacement de l'application sous macOS.
- `make cle` crée la clé une seule fois. La partie secrète va dans le secret GitHub `CLE_MISE_A_JOUR` et dans `notes-privees/` ; la perdre empêche les versions installées de se mettre à jour.
- `publier.yml` signe l'index avec `tools/index-maj.py`. Les essais (`maj.py` de chaque banc) utilisent une adresse locale et une clé connue de tous, données à la compilation par `tools/essai-maj.py`.
