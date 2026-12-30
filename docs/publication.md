Un petit compagnon qui vit sur ton bureau : il marche, danse, dort, se pose sur les fenêtres et se laisse attraper à la souris.
Quatre personnages originaux au choix : Boulon le robot, Pliou le renard en papier plié, Gribouille et Virgule les bonshommes bâtons.

| Système | Fichier | Installation |
|---|---|---|
| Ubuntu 24.04 et suivants, Debian 13 | `.deb` | `sudo apt install ./compagnon_*.deb` |
| Fedora | `.rpm` | `sudo dnf install ./compagnon-*.rpm` |
| Windows 10 et 11 | `-installateur.exe`, ou `-windows.zip` sans installation | Si Windows prévient : « Informations complémentaires », « Exécuter quand même » |
| macOS 11 et suivants, Apple Silicon et Intel | `.dmg` | Glisser dans Applications. Au premier lancement : « Réglages Système », « Confidentialité et sécurité », « Ouvrir quand même » |
| Extension GNOME seule | `-extension-gnome.zip` | Inutile avec le `.deb` ou le `.rpm`, qui la contiennent. Sinon : `gnome-extensions install Compagnon-*-extension-gnome.zip` |
| Sources | `-sources.tar.gz` | `make compiler`, puis `make lancer` |

- **Linux :** il ne voit la souris et les fenêtres que sous GNOME 50, avec son extension. Après l'installation, déconnecte-toi, reconnecte-toi, puis : `gnome-extensions enable compagnon@local`. « L'extension n'existe pas » veut dire que la session n'a pas encore été rouverte. Ailleurs, il se promène au hasard.
- **Windows et macOS :** les programmes ne sont pas signés par un compte payant, d'où les avertissements.
- **macOS :** déplacer les fenêtres demande « Accessibilité », et suivre « Ne pas déranger » demande « Accès complet au disque ». Les deux sont facultatifs.
- `SHA256SUMS.txt` permet de vérifier les fichiers téléchargés.
