/*
 * electron-builder hook: writes icon and version information into the Windows program with resedit
 * (pure JavaScript, so it also works when building on Linux without Wine).
 */
import fs from 'node:fs';
import path from 'node:path';
import * as ResEdit from 'resedit';
import * as PELibrary from 'pe-library';

export default async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const { appInfo, projectDir } = context.packager;
  const exe = path.join(context.appOutDir, 'MHT-PDF.exe');
  const pe = PELibrary.NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true });
  const res = PELibrary.NtExecutableResource.from(pe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(projectDir, 'resources', 'icon.ico')));
  const [group] = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, group?.id ?? 1, group?.lang ?? 1033, ico.icons.map((i) => i.data));
  const info = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0] ?? ResEdit.Resource.VersionInfo.createEmpty();
  const [a, b, c] = appInfo.version.split('.').map(Number);
  info.setFileVersion(a, b, c, 0, 1033);
  info.setProductVersion(a, b, c, 0, 1033);
  const strings = {
    FileDescription: 'MHT → PDF', ProductName: 'MHT → PDF', CompanyName: 'The Simple MHT to PDF converter authors', LegalCopyright: appInfo.copyright,
    OriginalFilename: 'MHT-PDF.exe', InternalName: 'MHT-PDF', FileVersion: appInfo.version, ProductVersion: appInfo.version
  };
  const languages = info.getAllLanguagesForStringValues();
  for (const l of languages.length ? languages : [{ lang: 1033, codepage: 1200 }]) info.setStringValues(l, strings);
  info.outputToResourceEntries(res.entries);
  res.outputResource(pe);
  fs.writeFileSync(exe, Buffer.from(pe.generate()));
}
