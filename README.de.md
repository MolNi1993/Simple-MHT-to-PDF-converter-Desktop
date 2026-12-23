<p align="center">
  <img src="docs/icon.png" width="112" alt="App-Symbol von MHT → PDF">
</p>

<h1 align="center">Simple MHT to PDF converter Desktop</h1>

<p align="center">
  <b>Wandelt MHT-/MHTML-Webarchive unter Windows und Linux in PDF um</b><br>
  Stapelverarbeitung · zusammengefügte PDF mit Gliederung · echter, markierbarer Text · 12 Sprachen · offline
</p>

<p align="center">
  <a href="LICENSE"><img alt="Lizenz: Apache-2.0" src="https://img.shields.io/badge/License-Apache--2.0-blue"></a>
  <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%2F11%20x64-0078D4">
  <img alt="Linux x86-64" src="https://img.shields.io/badge/Linux-x86--64-FCC624">
  <a href="../../releases/latest"><img alt="Version 5.1" src="https://img.shields.io/badge/Version-5.1-success"></a>
  <img alt="Keine Internetverbindung nötig" src="https://img.shields.io/badge/Internet-not%20required-lightgrey">
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.fr.md">Français</a> ·
  <b>Deutsch</b> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh.md">中文</a> ·
  <a href="README.hi.md">हिन्दी</a>
</p>

---

**MHT → PDF** macht aus gespeicherten Webseiten (`.mht`, `.mhtml`) PDFs: eine PDF je Datei, eine zusammengefügte PDF mit Gliederung oder beides zugleich. Alles geschieht auf deinem Computer. Die PDFs behalten echten, markierbaren Text, der auch in Lesemodi wie dem von Xodo funktioniert. Dies ist die Desktop-Ausgabe der Android-App [Simple MHT to PDF converter](../../../Simple-MHT-to-PDF-converter).

**Download:** Installer, `.deb`-Paket und AppImage liegen auf der [Release-Seite](../../releases/latest). Benötigt wird Windows 10/11 (64 Bit) oder ein Linux-Desktop (64 Bit).

<p align="center">
  <img src="docs/screenshots/de/main-screen.png" width="49%" alt="Hauptfenster nach einem fertigen Auftrag">
  <img src="docs/screenshots/de/saved-pdfs.png" width="49%" alt="Liste der gespeicherten PDFs">
  <img src="docs/screenshots/de/settings.png" width="49%" alt="Einstellungen mit Sprache und Debug-Protokoll">
  <img src="docs/screenshots/de/language-selection.png" width="49%" alt="Sprachwahl beim ersten Start">
</p>

## Funktionen

- **Dateien hinzufügen:** einzeln oder viele auf einmal, als Ordner (auf Wunsch mit Unterordnern), per Ziehen und Ablegen, über „Öffnen mit“ oder als Markdown-Dateiliste. Duplikate werden übersprungen. Die Reihenfolge lässt sich ändern; sie bestimmt die Kapitel der zusammengefügten PDF.
- **Ausgabe** in einen festen Standardordner oder neben die jeweilige Eingabedatei. Vorhandene Dateien werden nie überschrieben; eine neue PDF bekommt stattdessen eine Nummer.
- **Fortschritt** in Prozent mit vergangener und geschätzter restlicher Zeit, auch in der Taskleiste.
- **Arbeit im Hintergrund:** Wird das Fenster während eines Auftrags geschlossen, kann er weiterlaufen; am Ende erscheint eine Benachrichtigung. Ein abgebrochener oder durch Herunterfahren beendeter Auftrag lässt sich **fortsetzen**, fertige Dateien werden übersprungen.
- **Archive aus Word und anderen Programmen:** Bilder, die Chromium wegen ihrer `file:`-Adressen sonst nicht anzeigt, erscheinen in der PDF. Auch Archive mit Unix-Zeilenenden funktionieren.
- **12 Sprachen:** Englisch, Deutsch, Chinesisch (vereinfacht), Hindi, Spanisch, Französisch, Arabisch, Bengalisch, Portugiesisch, Russisch, Urdu und Luxemburgisch. Beim ersten Start fragt die App nach der Sprache.

## Installation

| System | Datei |
|---|---|
| Windows 10/11 | `Simple-MHT-to-PDF-converter-Desktop-v5.1-Windows-x64-Setup.exe` |
| Debian, Ubuntu, Linux Mint | `Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-amd64.deb` |
| Jede andere Distribution | `Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-x86_64.AppImage` |

**Windows:** Die Setup-Datei ausführen. Sie installiert für den aktuellen Benutzer ohne Administratorrechte. Der Installer ist nicht signiert, deshalb kann SmartScreen warnen („Weitere Informationen“ → „Trotzdem ausführen“).

**Debian, Ubuntu, Linux Mint:**

```bash
sudo apt install ./Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-amd64.deb
```

**AppImage:**

```bash
chmod +x Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-x86_64.AppImage
./Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-x86_64.AppImage
```

`SHA256SUMS.txt` auf der Release-Seite enthält die Prüfsummen aller Dateien.

## Markdown-Dateiliste

Die Pfade gelten relativ zu einem Ordner, den du auswählst. Leere Kästchen werden übersprungen:

```markdown
- [x] Bericht.mht
- [Artikel](Unterordner/Artikel.mhtml)
- [ ] diese-nicht.mht
```

## Debug-Protokoll

Das Protokoll ist in den ersten 24 Stunden nach dem ersten Start aktiv, danach nur noch in der ersten Minute nach jedem Start. In den Einstellungen lässt es sich dauerhaft einschalten oder auf einen anderen Zeitraum stellen. Ein Auftrag, der bei aktivem Protokoll beginnt, wird bis zu seinem Ende protokolliert. Protokolle, die älter als 30 Tage sind, werden automatisch gelöscht. Sie können Dateinamen und Ordner enthalten; sieh ein Protokoll durch, bevor du es weitergibst.

## Datenschutz

Die App sendet nichts. Archive werden in einem abgeschotteten Fenster ohne JavaScript und ohne Netzwerkzugriff geöffnet; Webseiten können also keine Tracker oder anderen Inhalte aus dem Internet nachladen.

Einstellungen, Protokolle und unfertige Aufträge liegen in `%APPDATA%\MHT-PDF` (Windows) oder `~/.config/MHT-PDF` (Linux).

## So funktioniert die Korrektur für Lesemodi

Chromium bettet variable Schriften, viele asiatische Schriften und Emojis als Type-3-Schriften ein, deren Zeichencodes interne Glyphennummern sind. Leseprogramme, die die ToUnicode-Tabelle nicht beachten, zeigen dann verschobene Buchstaben, zum Beispiel `<JQHMJ` statt `Welche`. Nach dem Drucken codiert die App diese Schriften neu: Jeder Code ist, wo immer möglich, das echte Zeichen, mit Standard-Glyphnamen und neuer ToUnicode-Tabelle. Die Seiten sehen genauso aus wie vorher.

## Selbst bauen

Benötigt wird Node.js 22.12 oder neuer.

```bash
npm ci
npm start               # App starten
xvfb-run -a npm test    # alle Tests; am Desktop ohne xvfb-run
npm run dist            # Pakete in dist/
```

Unter Linux baut `npm run dist` die Pakete für beide Systeme, unter Windows den Windows-Installer.

## Bekannte Einschränkungen

- Seiten ohne Text, etwa reine Bildseiten, bekommen keine Textebene; eine OCR ist nicht enthalten.
- Das Papierformat ist A4 mit 5 mm Rand.
- Getestet wurden die Pakete unter Ubuntu 24.04. Der Windows-Installer enthält denselben Programmcode, wurde aber unter Linux gebaut; Probleme bitte unter [Issues](../../issues) melden.
- Manche Linux-Desktops, etwa GNOME ohne Erweiterung, zeigen kein Symbol im Infobereich. Ein im Hintergrund laufendes Fenster kommt durch erneutes Starten der App zurück.
- Die Übersetzungen entstanden mit KI-Unterstützung. Korrekturen sind willkommen.

## Lizenz

Apache-Lizenz 2.0, siehe [LICENSE](LICENSE) und [NOTICE](NOTICE). Die Lizenzen der enthaltenen Komponenten (Electron/Chromium, pdf-lib, pdf.js, Adobe Glyph List) liegen in [licenses/](licenses/).

Änderungen: [CHANGELOG.md](CHANGELOG.md) (englisch)
