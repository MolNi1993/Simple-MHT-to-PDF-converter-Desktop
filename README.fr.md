<p align="center">
  <img src="docs/icon.png" width="112" alt="Icône de l’application MHT → PDF">
</p>

<h1 align="center">Simple MHT to PDF converter Desktop</h1>

<p align="center">
  <b>Convertit les archives web MHT/MHTML en PDF sous Windows et Linux</b><br>
  conversion par lots · PDF fusionné avec signets · vrai texte sélectionnable · 12 langues · hors ligne
</p>

<p align="center">
  <a href="LICENSE"><img alt="Licence : Apache-2.0" src="https://img.shields.io/badge/License-Apache--2.0-blue"></a>
  <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%2F11%20x64-0078D4">
  <img alt="Linux x86-64" src="https://img.shields.io/badge/Linux-x86--64-FCC624">
  <a href="../../releases/latest"><img alt="Version 5.1" src="https://img.shields.io/badge/Version-5.1-success"></a>
  <img alt="Aucune connexion Internet requise" src="https://img.shields.io/badge/Internet-not%20required-lightgrey">
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <b>Français</b> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh.md">中文</a> ·
  <a href="README.hi.md">हिन्दी</a>
</p>

---

**MHT → PDF** transforme les pages web enregistrées (`.mht`, `.mhtml`) en PDF : un PDF par fichier, un PDF fusionné avec signets, ou les deux à la fois. Tout se passe sur votre ordinateur. Les PDF conservent un vrai texte sélectionnable, qui fonctionne aussi dans les modes lecture comme celui de Xodo. Il s’agit de l’édition de bureau de l’application Android [Simple MHT to PDF converter](../../../Simple-MHT-to-PDF-converter).

**Téléchargement :** l’installateur, le paquet `.deb` et l’AppImage se trouvent sur la [page des versions](../../releases/latest). Nécessite Windows 10/11 (64 bits) ou un bureau Linux (64 bits).

<p align="center">
  <img src="docs/screenshots/fr/main-screen.png" width="49%" alt="Fenêtre principale après une tâche terminée">
  <img src="docs/screenshots/fr/saved-pdfs.png" width="49%" alt="Liste des PDF enregistrés">
  <img src="docs/screenshots/fr/settings.png" width="49%" alt="Paramètres avec la langue et le journal de débogage">
  <img src="docs/screenshots/fr/language-selection.png" width="49%" alt="Choix de la langue au premier démarrage">
</p>

## Fonctions

- **Ajout de fichiers :** un par un ou plusieurs à la fois, par dossier (avec sous-dossiers si souhaité), par glisser-déposer, avec « Ouvrir avec » ou par liste Markdown. Les doublons sont ignorés. L’ordre est modifiable ; c’est celui des chapitres du PDF fusionné.
- **Sortie** dans un dossier par défaut fixe ou à côté de chaque fichier d’entrée. Les fichiers existants ne sont jamais écrasés ; le nouveau PDF reçoit un numéro.
- **Progression** en pourcentage avec le temps écoulé et le temps restant estimé, également dans la barre des tâches.
- **Travail en arrière-plan :** si vous fermez la fenêtre pendant une tâche, celle-ci peut continuer ; une notification annonce la fin. Une tâche annulée ou interrompue par l’arrêt de l’ordinateur peut être **reprise**, et les fichiers terminés sont ignorés.
- **Archives de Word et d’autres programmes :** les images que Chromium refuse normalement d’afficher à cause de leurs adresses `file:` apparaissent dans le PDF. Les archives avec des fins de ligne Unix fonctionnent aussi.
- **12 langues :** anglais, allemand, chinois (simplifié), hindi, espagnol, français, arabe, bengali, portugais, russe, ourdou et luxembourgeois. L’application demande la langue au premier démarrage.

## Installation

| Système | Fichier |
|---|---|
| Windows 10/11 | `Simple-MHT-to-PDF-converter-Desktop-v5.1-Windows-x64-Setup.exe` |
| Debian, Ubuntu, Linux Mint | `Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-amd64.deb` |
| Toute autre distribution | `Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-x86_64.AppImage` |

**Windows :** exécutez le fichier d’installation. Il installe l’application pour l’utilisateur actuel, sans droits d’administrateur. L’installateur n’est pas signé ; SmartScreen peut donc afficher un avertissement (« Informations complémentaires » → « Exécuter quand même »).

**Debian, Ubuntu, Linux Mint :**

```bash
sudo apt install ./Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-amd64.deb
```

**AppImage :**

```bash
chmod +x Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-x86_64.AppImage
./Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-x86_64.AppImage
```

`SHA256SUMS.txt`, sur la page des versions, contient les sommes de contrôle de tous les fichiers.

## Liste de fichiers Markdown

Les chemins sont relatifs à un dossier que vous choisissez. Les cases non cochées sont ignorées :

```markdown
- [x] Rapport.mht
- [Article](Sous-dossier/Article.mhtml)
- [ ] pas-celui-ci.mht
```

## Journal de débogage

Le journal est actif pendant les 24 heures qui suivent le premier démarrage, puis seulement pendant la première minute après chaque démarrage. Les paramètres permettent de l’activer en permanence ou de choisir une autre durée. Une tâche qui commence pendant que le journal est actif est journalisée jusqu’à sa fin. Les journaux de plus de 30 jours sont supprimés automatiquement. Ils peuvent contenir des noms de fichiers et de dossiers ; relisez un journal avant de le partager.

## Confidentialité

L’application n’envoie rien. Les archives sont ouvertes dans une fenêtre isolée, sans JavaScript ni accès au réseau ; les pages web ne peuvent donc charger ni traceurs ni autres contenus depuis Internet.

Les paramètres, les journaux et les tâches inachevées se trouvent dans `%APPDATA%\MHT-PDF` (Windows) ou `~/.config/MHT-PDF` (Linux).

## Comment fonctionne la correction pour les modes lecture

Chromium intègre les polices variables, de nombreuses polices asiatiques et les émojis comme polices Type 3, dont les codes de caractères sont des numéros de glyphes internes. Les lecteurs qui ignorent la table ToUnicode affichent alors des lettres décalées, par exemple `<JQHMJ` au lieu de `Welche`. Après l’impression, l’application recode ces polices : chaque code devient, autant que possible, le vrai caractère, avec son nom de glyphe standard et une nouvelle table ToUnicode. L’aspect des pages reste exactement le même.

## Compilation

Nécessite Node.js 22.12 ou plus récent.

```bash
npm ci
npm start               # démarrer l’application
xvfb-run -a npm test    # tous les tests ; sur un bureau, sans xvfb-run
npm run dist            # paquets dans dist/
```

Sous Linux, `npm run dist` crée les paquets pour les deux systèmes ; sous Windows, l’installateur Windows.

## Limites connues

- Les pages sans texte, par exemple une page composée d’une seule image, ne reçoivent pas de couche de texte ; aucune OCR n’est incluse.
- Le format de papier est A4 avec des marges de 5 mm.
- Les paquets ont été testés sous Ubuntu 24.04. L’installateur Windows contient le même code, mais il a été créé sous Linux ; merci de signaler les problèmes dans les [Issues](../../issues).
- Certains bureaux Linux, comme GNOME sans extension, n’affichent pas d’icône dans la zone de notification. Relancez l’application pour retrouver une fenêtre qui travaille en arrière-plan.
- Les traductions ont été réalisées avec l’aide de l’IA. Les corrections sont les bienvenues.

## Licence

Licence Apache 2.0, voir [LICENSE](LICENSE) et [NOTICE](NOTICE). Les licences des composants inclus (Electron/Chromium, pdf-lib, pdf.js, Adobe Glyph List) se trouvent dans [licenses/](licenses/).

Modifications : [CHANGELOG.md](CHANGELOG.md) (en anglais)
