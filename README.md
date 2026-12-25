<div align="center">
<img src="apps/desktop/app-icon-power.svg" width="96" alt="">

# SystemPulse

**Voyez en un coup d'œil si votre ordinateur va bien.**
</div>

Votre ordinateur ralentit ou chauffe ? SystemPulse affiche la mémoire, le processeur,
la température et l'espace disque avec des mots simples. S'il y a un problème, il vous
dit quoi faire.

![Tableau de bord de SystemPulse, avec une alerte « Mémoire presque pleine »](docs/images/tableau-de-bord.png)

- **Gratuit, sans compte.** Vos mesures restent sur votre ordinateur.
- **Sans danger.** SystemPulse observe : il ne ferme et ne supprime rien.
- **En français et en anglais**, clair ou sombre, comme votre ordinateur.

## Installer

| Votre ordinateur | 1. Téléchargez | 2. Installez |
| --- | --- | --- |
| **Windows** 10 ou 11 | [**SystemPulse-Windows.exe**](https://github.com/mbale369/SystemPulse/releases/latest/download/SystemPulse-Windows.exe) | Double-cliquez sur le fichier, puis sur **Suivant**. |
| **Mac** | [**SystemPulse-macOS.dmg**](https://github.com/mbale369/SystemPulse/releases/latest/download/SystemPulse-macOS.dmg) | Ouvrez le fichier, puis glissez SystemPulse dans **Applications**. |
| **Linux** (Ubuntu, Debian, Mint) | [**SystemPulse-Linux.deb**](https://github.com/mbale369/SystemPulse/releases/latest/download/SystemPulse-Linux.deb) | Double-cliquez sur le fichier, puis sur **Installer**. |

Ensuite, ouvrez **SystemPulse** comme n'importe quelle application.

<details>
<summary><b>Un message de sécurité s'affiche ?</b></summary>

SystemPulse n'a pas encore de signature payante : Windows et macOS ne reconnaissent donc
pas son auteur. Continuez seulement si le fichier vient de cette page.

- **Windows :** cliquez sur **Informations complémentaires**, puis **Exécuter quand même**.
- **Mac :** fermez le message, puis ouvrez **Réglages Système → Confidentialité et
  sécurité** et cliquez sur **Ouvrir quand même**.
- **Linux :** si le double-clic ne fait rien, ouvrez un terminal dans le dossier du
  fichier et tapez `sudo apt install ./SystemPulse-Linux.deb`.
</details>

## Utiliser

![Capsule de SystemPulse](docs/images/capsule.png)

Cette petite capsule s'affiche à l'écran.

- **Cliquez** dessus pour voir les détails.
- **Glissez-la** pour la déplacer.
- Cliquez sur **Tableau de bord** pour tout voir.

**Désinstaller :** comme toute autre application, depuis les réglages de votre ordinateur.

## Ce qui est mesuré

| | Linux | Windows | Mac |
| --- | :-: | :-: | :-: |
| Mémoire, processeur, disques, réseau, applications | ✅ | ✅ | ✅ |
| Température du processeur | ✅ selon le matériel | ❌ | selon le matériel |
| Carte graphique et batterie | ✅ selon le matériel | ❌ | ❌ |

Version d'essai : utilisée au quotidien sous Linux, encore peu essayée sous Windows et Mac.
Un souci ? [Signalez-le ici](https://github.com/mbale369/SystemPulse/issues).

## Pour aller plus loin

- [Connecter un assistant IA (Claude, Codex)](docs/development/README.md#connecter-un-assistant-ia),
  en lecture seule
- [Compiler et contribuer](docs/development/README.md) · [Architecture](docs/architecture/README.md) ·
  [Sécurité](docs/security/README.md) · [Publier une version](docs/development/PUBLICATION.md)

**Licence :** [MIT](LICENSE). Vous pouvez utiliser, modifier et partager SystemPulse
librement, en gardant le nom de son auteur. Les composants d'autres auteurs gardent leur
propre licence ; leurs textes sont inclus dans chaque installateur.
