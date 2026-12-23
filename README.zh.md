<p align="center">
  <img src="docs/icon.png" width="112" alt="MHT → PDF 应用图标">
</p>

<h1 align="center">Simple MHT to PDF converter Desktop</h1>

<p align="center">
  <b>在 Windows 和 Linux 上将 MHT/MHTML 网页存档转换为 PDF</b><br>
  批量转换 · 带书签的合并 PDF · 真实可选文本 · 12 种语言 · 离线使用
</p>

<p align="center">
  <a href="LICENSE"><img alt="许可证：Apache-2.0" src="https://img.shields.io/badge/License-Apache--2.0-blue"></a>
  <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%2F11%20x64-0078D4">
  <img alt="Linux x86-64" src="https://img.shields.io/badge/Linux-x86--64-FCC624">
  <a href="../../releases/latest"><img alt="版本 5.1" src="https://img.shields.io/badge/Version-5.1-success"></a>
  <img alt="无需互联网连接" src="https://img.shields.io/badge/Internet-not%20required-lightgrey">
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.ru.md">Русский</a> ·
  <b>中文</b> ·
  <a href="README.hi.md">हिन्दी</a>
</p>

---

**MHT → PDF** 可将保存的网页（`.mht`、`.mhtml`）转换为 PDF：每个文件一个 PDF、一个带书签的合并 PDF，或两者同时生成。所有处理都在您的计算机上完成。PDF 保留真实可选的文本，在 Xodo 等阅读模式中也能正常使用。这是 Android 应用 [Simple MHT to PDF converter](../../../Simple-MHT-to-PDF-converter) 的桌面版。

**下载**：安装程序、`.deb` 软件包和 AppImage 位于[发布页面](../../releases/latest)。需要 64 位 Windows 10/11 或 64 位 Linux 桌面系统。

<p align="center">
  <img src="docs/screenshots/zh/main-screen.png" width="49%" alt="任务完成后的主窗口">
  <img src="docs/screenshots/zh/saved-pdfs.png" width="49%" alt="已保存的 PDF 列表">
  <img src="docs/screenshots/zh/settings.png" width="49%" alt="包含语言和调试日志的设置">
  <img src="docs/screenshots/zh/language-selection.png" width="49%" alt="首次启动时选择语言">
</p>

## 功能

- **添加文件**：可逐个或批量添加，也可按文件夹（可包含子文件夹）、拖放、“打开方式”或 Markdown 文件列表添加。重复文件会被跳过。顺序可以更改，它决定合并 PDF 中的章节顺序。
- **输出**到固定的默认文件夹，或保存在各输入文件旁边。现有文件绝不会被覆盖，新的 PDF 会自动编号。
- **进度**以百分比显示，并显示已用时间和预计剩余时间，任务栏上也可查看。
- **后台运行**：在任务进行时关闭窗口，任务可以继续运行，完成后会显示通知。被取消或因关机中断的任务可以**继续**，已完成的文件会被跳过。
- **来自 Word 等程序的存档**：Chromium 通常因 `file:` 地址而拒绝显示的图片会出现在 PDF 中。使用 Unix 换行符的存档同样可用。
- **12 种界面语言**：英语、德语、中文（简体）、印地语、西班牙语、法语、阿拉伯语、孟加拉语、葡萄牙语、俄语、乌尔都语和卢森堡语。首次启动时应用会询问语言。

## 安装

| 系统 | 文件 |
|---|---|
| Windows 10/11 | `Simple-MHT-to-PDF-converter-Desktop-v5.1-Windows-x64-Setup.exe` |
| Debian, Ubuntu, Linux Mint | `Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-amd64.deb` |
| 其他发行版 | `Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-x86_64.AppImage` |

**Windows**：运行安装文件。它为当前用户安装，无需管理员权限。安装程序未经代码签名，因此 SmartScreen 可能显示警告（“更多信息”→“仍要运行”）。

**Debian、Ubuntu、Linux Mint**：

```bash
sudo apt install ./Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-amd64.deb
```

**AppImage**：

```bash
chmod +x Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-x86_64.AppImage
./Simple-MHT-to-PDF-converter-Desktop-v5.1-Linux-x86_64.AppImage
```

发布页面上的 `SHA256SUMS.txt` 包含所有文件的校验和。

## Markdown 文件列表

路径相对于您选择的文件夹。未勾选的项目会被跳过：

```markdown
- [x] 报告.mht
- [文章](子文件夹/文章.mhtml)
- [ ] 不要这个.mht
```

## 调试日志

首次启动后的 24 小时内会记录日志，之后只在每次启动后的第一分钟内记录。可在设置中永久开启，或选择其他时长。在日志启用期间开始的任务会一直记录到结束。超过 30 天的日志会自动删除。日志可能包含文件名和文件夹，分享前请先查看。

## 隐私

应用不会发送任何内容。存档在隔离的窗口中打开，没有 JavaScript，也没有网络访问权限，因此网页无法从互联网加载跟踪器或其他内容。

设置、日志和未完成的任务保存在 `%APPDATA%\MHT-PDF`（Windows）或 `~/.config/MHT-PDF`（Linux）中。

## 阅读模式修正的原理

Chromium 会将可变字体、许多亚洲字体和表情符号嵌入为 Type 3 字体，其字符代码是内部字形编号。忽略 ToUnicode 表的阅读器会显示错位的字母，例如把 `Welche` 显示为 `<JQHMJ`。打印后，应用会重新编码这些字体，使每个代码尽可能对应真实字符，并带有标准字形名称和新的 ToUnicode 表。页面外观与之前完全相同。

## 从源代码构建

需要 Node.js 22.12 或更高版本。

```bash
npm ci
npm start               # 启动应用
xvfb-run -a npm test    # 全部测试；在桌面环境中无需 xvfb-run
npm run dist            # 软件包位于 dist/
```

在 Linux 上，`npm run dist` 会构建两个系统的软件包；在 Windows 上则构建 Windows 安装程序。

## 已知限制

- 没有文本的页面（例如只有一张图片的页面）不会获得文本层；不包含 OCR。
- 纸张大小为 A4，页边距为 5 毫米。
- 软件包已在 Ubuntu 24.04 上测试。Windows 安装程序包含相同的程序代码，但在 Linux 上构建；如遇问题，请在 [Issues](../../issues) 中反馈。
- 某些 Linux 桌面（例如未安装扩展的 GNOME）不显示托盘图标。再次启动应用即可恢复在后台运行的窗口。
- 翻译借助 AI 完成。欢迎指正。

## 许可证

Apache 许可证 2.0，见 [LICENSE](LICENSE) 和 [NOTICE](NOTICE)。所含组件（Electron/Chromium、pdf-lib、pdf.js、Adobe Glyph List）的许可证位于 [licenses/](licenses/)。

更新记录：[CHANGELOG.md](CHANGELOG.md)（英文）
