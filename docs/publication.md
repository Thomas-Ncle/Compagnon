Un petit compagnon qui vit sur ton bureau : il marche, danse, dort, se pose sur les fenêtres et se laisse attraper à la souris.
Quatre personnages originaux au choix : Boulon le robot, Pliou le renard en papier plié, Gribouille et Virgule les bonshommes bâtons.

**Nouveautés de la 0.1.2**
- Des gestes deux fois plus fluides, sur le bureau comme dans sa chambre, et des passages adoucis d'un geste à l'autre.
- Un tour en fusée qui suit le rythme de ton écran.
- Pendant la descente, clique sur le parachute pour le couper !

| Système | Fichier | Installation |
|---|---|---|
| Ubuntu 24.04 et suivants, Debian 13 | `.deb` | `sudo apt install ./compagnon_*.deb` |
| Fedora | `.rpm` | `sudo dnf install ./compagnon-*.rpm` |
| Windows 10 et 11 | `-installateur.exe`, ou `-windows.zip` sans installation | Si Windows prévient : « Informations complémentaires », « Exécuter quand même » |
| macOS 11 et suivants, Apple Silicon et Intel | `.dmg` | Glisser dans Applications. Au premier lancement : « Réglages Système », « Confidentialité et sécurité », « Ouvrir quand même » |
| Extension GNOME seule | `-extension-gnome.zip` | Inutile avec le `.deb` ou le `.rpm`, qui la contiennent. Sinon : `gnome-extensions install Compagnon-*-extension-gnome.zip` |
| Sources | `-sources.tar.gz` | `make compiler`, puis `make lancer` |

- **Linux :** il ne voit la souris et les fenêtres que sous GNOME 50, avec son extension. Après l'installation, déconnecte-toi, reconnecte-toi, puis, dans les réglages du compagnon : « Activer l'extension ». Ailleurs, il se promène au hasard.
- **Windows et macOS :** les programmes ne sont pas signés par un compte payant, d'où les avertissements.
- **macOS :** déplacer les fenêtres demande « Accessibilité », et suivre « Ne pas déranger » demande « Accès complet au disque ». Les deux sont facultatifs.
- **Mises à jour :** à partir de la 0.1.1, le compagnon annonce les nouvelles versions, et ses réglages les installent. `mise-a-jour.json` et `.sig` servent à cela.
- **Licence :** GPL v3 ou ultérieure. Jusqu'à la 0.1.2, c'était la licence MIT.
- `SHA256SUMS.txt` permet de vérifier les fichiers téléchargés.
