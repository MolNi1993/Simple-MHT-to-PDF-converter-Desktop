<p align="center">
  <img src="docs/icon.png" width="112" alt="MHT → PDF app icon">
</p>

<h1 align="center">Simple MHT to PDF converter Desktop</h1>

<p align="center">
  <b>Converts MHT/MHTML web archives to PDF on Windows and Linux</b><br>
  batch conversion · merged PDF with bookmarks · real, selectable text · 12 languages · offline
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/License-Apache--2.0-blue"></a>
  <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%2F11%20x64-0078D4">
  <img alt="Linux x86-64" src="https://img.shields.io/badge/Linux-x86--64-FCC624">
  <a href="../../releases/latest"><img alt="Version 5.1" src="https://img.shields.io/badge/Version-5.1-success"></a>
  <img alt="No internet connection required" src="https://img.shields.io/badge/Internet-not%20required-lightgrey">
</p>

<p align="center">
  <b>English</b> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh.md">中文</a> ·
  <a href="README.hi.md">हिन्दी</a>
</p>

---

**MHT → PDF** turns saved web pages (`.mht`, `.mhtml`) into PDFs: one PDF per file, one merged PDF with bookmarks, or both at once. Everything happens on your computer. The PDFs keep real, selectable text that also works in reading modes such as Xodo’s. This is the desktop edition of the Android app [Simple MHT to PDF converter](../../../Simple-MHT-to-PDF-converter).

**Download:** installer, `.deb` package and AppImage are on the [Releases page](../../releases/latest). Requires 64-bit Windows 10/11 or a 64-bit Linux desktop.

<p align="center">
  <img src="docs/screenshots/en/main-screen.png" width="49%" alt="Main window after a finished job">
  <img src="docs/screenshots/en/saved-pdfs.png" width="49%" alt="List of the saved PDFs">
  <img src="docs/screenshots/en/settings.png" width="49%" alt="Settings with language and debug log">
  <img src="docs/screenshots/en/language-selection.png" width="49%" alt="Language selection on first start">
</p>

## Features

- **Add files** one by one or many at once, as a folder (optionally with subfolders), by drag and drop, with “Open with”, or as a Markdown file list. Duplicates are skipped. The order can be changed; it is the order of the chapters in the merged PDF.
- **Output** to a fixed default folder or next to each input file. Existing files are never overwritten; a new PDF gets a number instead.
- **Progress** in percent with elapsed and estimated remaining time, also on the taskbar.
- **Background work:** if you close the window during a job, it can continue; a notification tells you when it is done. A job that was canceled or cut off by a shutdown can be **resumed**, and finished files are skipped.
- **Archives from Word and other programs:** images that Chromium normally refuses to show because they carry `file:` addresses appear in the PDF. Archives with Unix line ends work as well.
- **12 interface languages:** English, German, Chinese (Simplified), Hindi, Spanish, French, Arabic, Bengali, Portuguese, Russian, Urdu and Luxembourgish. The app asks for the language on first start.

## Installation

| System | File |
|---|---|
| Windows 10/11 | `Simple-MHT-to-PDF-converter-Desktop-v5.1-Windows-x64-Setup.exe` |
| Debian, Ubuntu, Linux Mint | `Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-amd64.deb` |
| Any other distribution | `Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-x86_64.AppImage` |

**Windows:** run the setup file. It installs for the current user without administrator rights. The installer is not code-signed, so SmartScreen may show a warning (“More info” → “Run anyway”).

**Debian, Ubuntu, Linux Mint:**

```bash
sudo apt install ./Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-amd64.deb
```

**AppImage:**

```bash
chmod +x Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-x86_64.AppImage
./Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-x86_64.AppImage
```

`SHA256SUMS.txt` on the Releases page contains the checksums of all files.

## Markdown file list

Paths are relative to a folder you choose. Unchecked boxes are skipped:

```markdown
- [x] Report.mht
- [Article](Subfolder/Article.mhtml)
- [ ] not-this-one.mht
```

## Debug log

The log is active for the first 24 hours after the first start and afterwards only during the first minute after each start. In the settings you can switch it on permanently or choose another period. A job that starts while the log is active is logged until it ends. Logs older than 30 days are deleted automatically. They can contain file names and folders, so look through a log before you share it.

## Privacy

The app sends nothing anywhere. Archives are opened in an isolated window without JavaScript and without network access, so web pages cannot load trackers or other content from the internet.

Settings, logs and unfinished jobs are in `%APPDATA%\MHT-PDF` (Windows) or `~/.config/MHT-PDF` (Linux).

## How the reading-mode fix works

Chromium embeds variable fonts, many Asian fonts and emoji as Type 3 fonts whose character codes are internal glyph numbers. Readers that ignore the ToUnicode table then show shifted letters, for example `<JQHMJ` instead of `Welche`. After printing, the app re-encodes these fonts so that each code is the real character wherever possible, with its standard glyph name and a new ToUnicode table. The pages look exactly the same as before.

## Building from source

Requires Node.js 22.12 or newer.

```bash
npm ci
npm start               # start the app
xvfb-run -a npm test    # all tests; on a desktop without xvfb-run
npm run dist            # packages in dist/
```

On Linux, `npm run dist` builds the packages for both systems. On Windows it builds the Windows installer.

## Known limitations

- Pages without text, for example a page that is only an image, get no text layer; OCR is not included.
- Paper size is A4 with 5 mm margins.
- The packages were tested on Ubuntu 24.04. The Windows installer contains the same program code but was built on Linux; please report problems under [Issues](../../issues).
- Some Linux desktops, such as GNOME without an extension, show no tray icon. Start the app again to bring back a window that is running in the background.
- The translations were created with AI assistance. Corrections are welcome.

## License

Apache License 2.0, see [LICENSE](LICENSE) and [NOTICE](NOTICE). The licenses of the included components (Electron/Chromium, pdf-lib, pdf.js, Adobe Glyph List) are in [licenses/](licenses/).

Changes: [CHANGELOG.md](CHANGELOG.md)
