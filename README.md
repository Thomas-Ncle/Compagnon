<h1 align="center">🐾 Compagnon</h1>

<p align="center">
  <b>Un petit ami qui vit sur ton bureau.</b><br>
  Il se promène, danse, fait la sieste, se pose sur tes fenêtres… et fait parfois des bêtises.
</p>

<p align="center">
  <a href="../../releases/latest"><b>⬇️ Télécharger</b></a> ·
  Linux · Windows · macOS · gratuit et libre
</p>

## 👋 Choisis ton compagnon

| <img src="docs/images/boulon.webp" width="165" alt="Boulon le robot jongle avec trois balles"> | <img src="docs/images/pliou.webp" width="165" alt="Pliou le renard joue de l'accordéon"> | <img src="docs/images/gribouille.webp" width="165" alt="Gribouille joue du tambour"> | <img src="docs/images/virgule.webp" width="165" alt="Virgule saute à la corde"> |
|:---:|:---:|:---:|:---:|
| **Boulon** | **Pliou** | **Gribouille** | **Virgule** |
| Il bipe, il danse, il se recharge | Il se plie en quatre pour toi | Il se sert de tout ce qu'il dessine | Elle ne tient pas en place |

Tu peux en changer quand tu veux, dans les réglages.

## 🎈 Joue avec lui

| Fais ça… | …et regarde |
|---|---|
| **Attrape-le** avec la souris | Tu peux le poser sur une fenêtre |
| **Lâche-le en l'air** | Il s'accroche à la souris ! Secoue-la pour le faire tomber |
| **Clic droit** sur lui | Son menu s'ouvre : numéro, fusée, chambre, réglages |
| **Félicite-le ou gronde-le** | Il devient peu à peu plus gentil… ou plus coquin |

| 🚀 Un tour en fusée | 🛏️ Sa chambre | ⚔️ Le mode bataille |
|:---:|:---:|:---:|
| <img src="docs/images/parachute.png" width="260" alt="Pliou descend en parachute"> | <img src="docs/images/grenier.png" width="260" alt="La chambre, avec une affiche et une trappe"> | <img src="docs/images/bataille.png" width="260" alt="Un avion de papier face à une pince volante"> |
| Clique sur le parachute pour le couper | Ajoute tes propres affiches | Avec Gribouille et Virgule |

Il est trop coquin ? Trop bruyant ? Les bêtises, les sons, sa taille et ses moments de calme se choisissent dans les réglages.

## 📦 Installe-le

Prends le fichier de ton système dans la **[dernière version](../../releases/latest)** :

| Ton système | Le fichier | Ensuite |
|---|---|---|
| 🪟 **Windows** 10 ou 11 | `-installateur.exe` | Ouvre-le |
| 🍎 **macOS** 11 ou plus | `.dmg` | Glisse Compagnon dans Applications |
| 🐧 **Ubuntu** 24.04 ou plus, **Debian** 13 | `.deb` | `sudo apt install ./compagnon_*.deb` |
| 🐧 **Fedora** | `.rpm` | `sudo dnf install ./compagnon-*.rpm` |

**Un avertissement au premier lancement ?** C'est normal : le programme n'est pas signé par un compte payant.

- **Windows :** « Informations complémentaires », puis « Exécuter quand même ».
- **macOS :** « Réglages Système », « Confidentialité et sécurité », puis « Ouvrir quand même ».

### 🐧 Sous Linux, une étape de plus

Pour voir ta souris et tes fenêtres, il a besoin de GNOME 50 et de sa petite extension, déjà fournie avec le `.deb` et le `.rpm` :

1. Déconnecte-toi, puis reconnecte-toi.
2. Lance Compagnon, puis fais un clic droit sur lui.
3. Choisis « Réglages… », puis « Activer l'extension ».

Sur un autre bureau, il se promène quand même, mais au hasard.

## 🔄 Mises à jour

Quand une nouvelle version sort, il te le dit sur son panneau. Pour l'installer, clique sur « Installer la mise à jour » dans les réglages : rien ne s'installe sans toi, et chaque fichier est vérifié avant.

## 🔒 Vie privée

- La position de ta souris et de tes fenêtres sert seulement à le faire bouger. Elle n'est jamais enregistrée.
- Il ne contacte que GitHub, pour chercher les mises à jour. Comme pour tout site, GitHub voit alors ton adresse IP. Tu peux couper cette recherche dans les réglages.

## 🛠️ Pour les curieux

<details>
<summary><b>Compiler le programme soi-même</b></summary>

Il faut [Rust](https://rustup.rs) et Node.js 24. Sous Ubuntu :

```bash
sudo apt install pkg-config libwebkit2gtk-4.1-dev libgtk-3-dev
make compiler
make lancer
```

`make` seul affiche toutes les commandes.

</details>

<details>
<summary><b>Installer l'extension GNOME à part</b></summary>

Utile si tu compiles le programme. Prends le fichier `-extension-gnome.zip`, puis :

```bash
gnome-extensions install Compagnon-*-extension-gnome.zip
```

Déconnecte-toi, reconnecte-toi, puis active-la dans les réglages de Compagnon.

</details>

<details>
<summary><b>Quelques précisions sur les mises à jour</b></summary>

- Elles existent depuis la version 0.1.1.
- **Linux** demande le mot de passe administrateur.
- **macOS** peut redemander l'autorisation « Accessibilité ».
- **Avec le `.zip` de Windows**, la mise à jour installe le programme. Tu peux ensuite supprimer l'ancien dossier.
- **Si tu as compilé le programme**, le bouton ouvre la page de téléchargement.

</details>

Envie d'aller plus loin ? Lis les [détails techniques](app/README.md) ou la [piste d'une version pour KDE](docs/etude-kde.md).

## 💛 Licence et crédits

Copyright © 2026 Thomas-Ncle. Le code et les personnages sont libres, sous [licence GPL v3](LICENSE) ou ultérieure : utilise-les, modifie-les et partage-les. Si tu partages ta version, garde la même licence et donne aussi son code.

Jusqu'à la 0.1.2, Compagnon était publié sous licence MIT.

Les affiches de la chambre sont du domaine public ([auteurs et sources](app/web/affiches/SOURCES.md)).
