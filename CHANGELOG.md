# Changelog

## 5.1 – 2026-12-23

- Fixed: single spaces were missing in the PDF for some web archives with `file:` addresses, for example pages saved from the disk (“with umlauts” became “withumlauts”). PDFs of such archives should be created again.

## 5 – 2026-12-23

First release of the desktop edition for Windows and Linux. It has the functions of version 5 of the Android app:

- MHT/MHTML files to PDF: one PDF per file, a merged PDF with bookmarks named after the files, or both.
- Files, folders (optionally with subfolders) and Markdown file lists; duplicates are skipped, the order can be changed.
- Default output folder or the folder of each input file.
- Progress with elapsed and remaining time; interrupted jobs can be resumed.
- Type 3 fonts are re-encoded to real character codes for reading modes (e.g. Xodo).
- 12 interface languages with a language selection on first start; debug log with time-based activation.

New on the desktop:

- Drag and drop, “Open with”, files on the command line, progress on the taskbar.
- Jobs continue in the background after the window is closed.
- Images of archives with `file:` addresses (for example from Word) are shown; archives with LF line ends are accepted.
- Links to a section inside a page keep working in the merged PDF.
- Damaged archives are reported as errors instead of giving an empty PDF.
- Natural sort order: `2.mht` comes before `10.mht`.
