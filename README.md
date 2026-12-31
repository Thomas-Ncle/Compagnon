# Compagnon

Un petit personnage qui vit sur ton bureau, sous **Linux**, **Windows** et **macOS**. Il se promène, danse, s'endort, se pose sur tes fenêtres
et fait parfois des bêtises.

![Boulon, Pliou, Gribouille et Virgule](docs/images/compagnons.png)

**Quatre personnages originaux au choix :** Boulon le petit robot, Pliou le renard en papier plié, Gribouille et Virgule les bonshommes bâtons.

## Installer

Les fichiers sont dans la [dernière version publiée](../../releases/latest).

| Système | Fichier | Installation |
|---|---|---|
| Ubuntu 24.04 et suivants, Debian 13 | `.deb` | `sudo apt install ./compagnon_*.deb` |
| Fedora | `.rpm` | `sudo dnf install ./compagnon-*.rpm` |
| Windows 10 et 11 | `-installateur.exe` | L'ouvrir. Il existe aussi un `.zip` sans installation. |
| macOS 11 et suivants | `.dmg` | Glisser Compagnon dans Applications. |

Les programmes ne sont pas signés par un compte payant, donc Windows et macOS affichent un avertissement au premier lancement :

- **Windows :** « Informations complémentaires », puis « Exécuter quand même ».
- **macOS :** « Réglages Système », « Confidentialité et sécurité », puis « Ouvrir quand même ».

**Sous Linux**, il lui faut GNOME 50 et son extension, fournie avec le `.deb` et le `.rpm`, pour voir la souris et les fenêtres :

1. Après l'installation, déconnecte-toi puis reconnecte-toi : GNOME ne cherche les nouvelles extensions qu'à ce moment-là.
2. Lance Compagnon, puis clic droit sur lui, « Réglages… », « Activer l'extension ».

L'interrupteur de l'application « Extensions » fait la même chose, comme `gnome-extensions enable compagnon@local`.
L'extension existe aussi seule, pour ceux qui compilent le programme : `gnome-extensions install Compagnon-*-extension-gnome.zip`.

Sur les autres bureaux, il se promène au hasard.

## Mises à jour

À partir de la version 0.1.1, Compagnon demande à GitHub une fois par jour s'il existe une version plus récente, et l'annonce sur son panneau.
Elle ne s'installe que si tu cliques sur « Installer la mise à jour », en bas de ses réglages. Chaque fichier est contrôlé par une signature avant d'être installé.
Linux demande le mot de passe administrateur ; macOS peut redemander l'autorisation « Accessibilité ».
Avec le `.zip` de Windows, elle installe le programme : l'ancien dossier peut ensuite être supprimé. Pour une version compilée soi-même, le bouton ouvre la page de téléchargement.
La recherche se coupe dans les réglages.

## Jouer avec lui

| Geste | Effet |
|---|---|
| Glisser | Il se laisse porter, et se pose sur une fenêtre ou sur le sol. |
| Le lâcher en l'air | Il s'accroche à la souris. Secoue-la pour le faire tomber. |
| Clic droit | Son menu : le féliciter, le gronder, lui demander un numéro, un tour en fusée ou une visite de sa chambre. Pendant la descente en parachute, clique sur la toile pour la couper. |
| « Réglages… » | Personnage, taille, sons, bêtises permises, plein écran, nuit. |

Félicite-le ou gronde-le : son caractère change avec le temps.

| Dans sa chambre | Mode bataille de Gribouille et Virgule |
|---|---|
| ![La chambre, avec une affiche et une trappe](docs/images/grenier.png) | ![Un avion de papier face à une pince volante](docs/images/bataille.png) |

## Vie privée

Il ne contacte que GitHub, une fois par jour et à l'ouverture des réglages, pour connaître la dernière version ; comme pour toute visite, GitHub voit l'adresse IP. Ce contact automatique se coupe dans les réglages. La position de la souris et des fenêtres sert seulement à le faire bouger, et n'est pas enregistrée.

## Compiler soi-même

Il faut [Rust](https://rustup.rs) et Node.js 24. Sous Ubuntu :

    sudo apt install pkg-config libwebkit2gtk-4.1-dev libgtk-3-dev
    make compiler
    make lancer

`make` seul liste toutes les commandes. Les détails techniques sont dans [`app/README.md`](app/README.md), et la piste d'une version pour KDE
dans [`docs/etude-kde.md`](docs/etude-kde.md).

## Licence et crédits

Le code et les personnages sont sous [licence MIT](LICENSE) : tu peux les utiliser, les modifier et les partager, en gardant la mention de l'auteur.

Les affiches de la chambre sont du domaine public : [auteurs et sources](app/web/affiches/SOURCES.md).
