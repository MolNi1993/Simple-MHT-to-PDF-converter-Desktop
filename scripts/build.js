'use strict';
/*
 * Builds the packages for Windows (installer) and Linux (AppImage, .deb), all x64.
 *   npm run dist              everything
 *   npm run dist -- win       only Windows
 *   npm run dist -- linux     only Linux
 * Works on Linux for both systems (no Wine needed). On Windows only the Windows installer can be built.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const builder = require('electron-builder');
const pkg = require('../package.json');

const root = path.join(__dirname, '..');
const NAME = 'MHT → PDF';
const REPOSITORY = 'Simple-MHT-to-PDF-converter-Desktop';
const AUTHORS = 'The Simple MHT to PDF converter authors';
const version = pkg.version.replace(/(?:\.0)+$/, '');               // 5.1.0 → 5.1
const file = (suffix) => `${REPOSITORY}-v${version}-${suffix}`;

const comment = {
  de: 'MHT-/MHTML-Webarchive in PDF umwandeln', fr: 'Convertir des archives web MHT/MHTML en PDF', es: 'Convertir archivos web MHT/MHTML en PDF',
  pt: 'Converter arquivos web MHT/MHTML em PDF', ru: 'Преобразование веб-архивов MHT/MHTML в PDF', zh_CN: '将 MHT/MHTML 网页存档转换为 PDF', hi: 'MHT/MHTML वेब आर्काइव को PDF में बदलें',
  ar: 'تحويل أرشيفات الويب MHT/MHTML إلى PDF', bn: 'MHT/MHTML ওয়েব আর্কাইভ PDF-এ রূপান্তর করুন', ur: 'MHT/MHTML ویب آرکائیوز کو PDF میں تبدیل کریں', lb: 'MHT-/MHTML-Webarchiven a PDF ëmwandelen'
};

const config = {
  appId: 'app.mhtpdf.desktop',
  productName: 'MHT-PDF',
  copyright: `© 2026 ${AUTHORS}`,
  directories: { output: 'dist', buildResources: 'resources' },
  files: [
    'package.json', 'src/**/*', 'resources/icon.png', 'resources/icon.ico', 'resources/tray.png',
    // Only the parts of the libraries that the program loads.
    '!node_modules/@napi-rs/**', '!node_modules/pdf-lib/{dist,es,src,ts3.4}/**', '!node_modules/@pdf-lib/*/{dist,es,src}/**', '!node_modules/pako/dist/**',
    '!node_modules/pdfjs-dist/{build,cmaps,iccs,image_decoders,standard_fonts,types,wasm,web}/**', '!node_modules/pdfjs-dist/legacy/{image_decoders,web}/**',
    '!node_modules/pdfjs-dist/legacy/build/{*.min,pdf.sandbox,pdf.renderer}.mjs', '!**/*.{map,d.ts,d.mts}'
  ],
  extraResources: [{ from: 'licenses', to: 'licenses' }, { from: 'LICENSE', to: 'licenses/LICENSE.txt' }, { from: 'NOTICE', to: 'licenses/NOTICE.txt' }],
  electronLanguages: ['en-US', 'de', 'zh-CN', 'hi', 'es', 'fr', 'ar', 'bn', 'pt-PT', 'ru', 'ur'],
  electronFuses: { runAsNode: false, enableNodeOptionsEnvironmentVariable: false, enableNodeCliInspectArguments: false, onlyLoadAppFromAsar: true },
  asar: true,
  compression: 'maximum',
  publish: null,
  afterPack: './scripts/after-pack.mjs',
  win: { icon: 'resources/icon.ico', executableName: 'MHT-PDF', requestedExecutionLevel: 'asInvoker', signAndEditExecutable: false },
  nsis: {
    oneClick: false, perMachine: false, allowElevation: true, allowToChangeInstallationDirectory: true, deleteAppDataOnUninstall: false, runAfterFinish: true,
    installerIcon: 'resources/icon.ico', uninstallerIcon: 'resources/icon.ico', createDesktopShortcut: true, createStartMenuShortcut: true,
    shortcutName: NAME, uninstallDisplayName: NAME, artifactName: file('Windows-x64-Setup.exe'), include: 'scripts/installer.nsh',
    multiLanguageInstaller: true, installerLanguages: ['en_US', 'de_DE', 'fr_FR', 'es_ES', 'pt_PT', 'ru_RU', 'zh_CN', 'ar']
  },
  toolsets: { appimage: '1.0.3' },                                    // runtime that does not need libfuse2
  linux: {
    executableName: 'mht-pdf', icon: 'resources/icons', category: 'Office;Utility', synopsis: 'Converts MHT/MHTML web archives to PDF',
    description: 'Convert MHT/MHTML web archives to PDF', maintainer: `${AUTHORS} <noreply@users.noreply.github.com>`, vendor: AUTHORS, syncDesktopName: true,
    mimeTypes: ['application/x-mimearchive', 'multipart/related'],     // offers the program under "Open with"
    desktop: { entry: Object.assign({ Name: NAME, GenericName: 'MHT to PDF converter', Keywords: 'mht;mhtml;pdf;web archive;convert;merge;', StartupNotify: 'true' }, ...Object.entries(comment).map(([l, v]) => ({ [`Comment[${l}]`]: v }))) }
  },
  appImage: { artifactName: file('Linux-x86_64.AppImage') },
  deb: { artifactName: file('Linux-amd64.deb'), packageName: 'mht-pdf', packageCategory: 'utils', priority: 'optional', compression: 'xz', recommends: ['libayatana-appindicator3-1 | libappindicator3-1'] }
};

/*
 * The uninstaller is a part of the installer. electron-builder normally obtains it by running a
 * first version of the installer, which needs Wine outside Windows. Its own reader for this format
 * (used by electron-builder on some macOS versions) extracts the same file without running it. The
 * checksum at the end of the file is compared, so a wrong result stops the build.
 */
function extractUninstallerWithoutWine() {
  const { WineVmManager } = require('app-builder-lib/out/vm/WineVm');
  const { UninstallerReader } = require('app-builder-lib/out/targets/nsis/nsisUtil');
  WineVmManager.prototype.exec = async (installer) => {
    const uninstaller = path.join(path.dirname(installer), `${path.basename(installer, 'exe')}__uninstaller.exe`);
    await UninstallerReader.exec(installer, uninstaller);
    const data = fs.readFileSync(uninstaller);
    if (zlib.crc32(data.subarray(512, -4)) !== data.readUInt32LE(data.length - 4)) throw new Error('The extracted uninstaller has a wrong checksum');
    return '';
  };
}

(async () => {
  if (process.platform !== 'win32') extractUninstallerWithoutWine();
  const wanted = process.argv[2];
  const { Platform, Arch } = builder;
  const targets = new Map([
    ...(wanted === 'linux' ? [] : Platform.WINDOWS.createTarget(['nsis'], Arch.x64)),
    ...(wanted === 'win' || process.platform === 'win32' ? [] : Platform.LINUX.createTarget(['AppImage', 'deb'], Arch.x64))
  ]);
  const built = (await builder.build({ targets, projectDir: root, publish: 'never', config })).filter((f) => /\.(exe|AppImage|deb)$/.test(f)).sort();
  const sums = built.map((f) => `${crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')}  ${path.basename(f)}\n`).join('');
  fs.writeFileSync(path.join(root, 'dist', 'SHA256SUMS.txt'), sums);
  console.log(`\nDone:\n${sums}`);
})().catch((e) => { console.error(e); process.exit(1); });
