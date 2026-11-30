// הטמעת הסמל ופרטי הגרסה בקובץ ה־exe בלי Wine (ספריית resedit, JavaScript בלבד)
const fs = require('fs'), path = require('path'), ResEdit = require('resedit');
exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const exe = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename === 'בקצב שלי' ? 'BeketzevSheli.exe' : 'BeketzevSheli.exe');
  const data = fs.readFileSync(exe), pe = ResEdit.NtExecutable.from(data), res = ResEdit.NtExecutableResource.from(pe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, '../build/icon.ico')));
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, ico.icons.map(i => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  const v = ctx.packager.appInfo.version.split('.').map(Number);
  vi.setFileVersion(v[0], v[1], v[2], 0); vi.setProductVersion(v[0], v[1], v[2], 0);
  vi.setStringValues({ lang: 1033, codepage: 1200 }, { ProductName: 'בקצב שלי', FileDescription: 'בקצב שלי', CompanyName: 'BeketzevSheli', OriginalFilename: 'BeketzevSheli.exe', InternalName: 'BeketzevSheli' });
  vi.outputToResourceEntries(res.entries); res.outputResource(pe);
  fs.writeFileSync(exe, Buffer.from(pe.generate()));
  console.log('  • icon + version embedded in', exe);
};
