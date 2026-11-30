// בדיקת מעטפת שולחן העבודה (Electron) — אותו main.js שנארז ל־Windows. מריצים: xvfb-run node tests/desktop.js
const { _electron } = require('playwright'); const path = require('path'), fs = require('fs'), os = require('os');
const dir = path.resolve(__dirname, '../desktop'), home = fs.mkdtempSync(path.join(os.tmpdir(), 'bks-home-'));
const env = Object.assign({}, process.env, {HOME: home, XDG_CONFIG_HOME: path.join(home, '.config')});
const res = []; const ok = (n, c, i) => { res.push([n, !!c, i || '']); console.log((c ? '✔' : '✘') + ' ' + n + (i ? ' — ' + i : '')); };
const prep = async app => { const w = await app.firstWindow(); await w.addInitScript(() => { window.BKS_NO_FIREBASE = true; }); await w.reload(); return app; }; // הבדיקה משתמשת בחשבון מקומי, כדי לא ליצור משתמשים בפרויקט האמיתי
const launch = () => _electron.launch({executablePath: require(dir + '/node_modules/electron'), args: [dir, '--no-sandbox'], env}).then(prep);
(async () => {
  let app = await launch(), w = await app.firstWindow(); await w.waitForTimeout(800);
  const title = await w.title(), hash = await w.evaluate(() => location.hash);
  const userData = await app.evaluate(({app}) => app.getPath('userData'));
  ok('האפליקציה נפתחת בחלון משלה עם הכותרת „בקצב שלי”', title === 'בקצב שלי');
  ok('בפתיחה ראשונה מוצג מסך הרשמה וכניסה', !!(await w.$('#authf')));
  await w.click('[data-act=authMode][data-m=up]'); await w.fill('#au-e', 'tester@example.com'); await w.fill('#au-p', 'secret1'); await w.fill('#au-p2', 'secret1'); await w.check('input[name=agree]'); await w.click('#au-go'); await w.waitForTimeout(1500);
  for (let i = 0; i < 4; i++) await w.click('[data-act=wizNext]'); await w.click('[data-act=wizFinish]'); await w.waitForTimeout(300);
  ok('אחרי ההגדרה הראשונית נפתח „היום שלי”', (await w.textContent('h1')).includes('היום שלי'));
  await w.click('#fab'); await w.click('[data-act=mealMode][data-m=quick]').catch(() => {}); await w.fill('#mtext', 'ארוחה מבדיקת שולחן העבודה'); await w.click('#dlg-save'); await w.waitForTimeout(300);
  await app.close();
  app = await launch(); w = await app.firstWindow(); await w.waitForTimeout(800);
  const has = await w.evaluate(() => S.db.meals.some(m => m.text === 'ארוחה מבדיקת שולחן העבודה')), h2 = await w.evaluate(() => location.hash);
  ok('סגירה ופתיחה מחדש — הארוחה נשמרה ונפתח „היום שלי”', has && h2 === '#today', 'תיקיית נתונים: ' + userData);
  ok('הנתונים נשמרים בתיקיית המשתמש, מחוץ לתיקיית ההתקנה', userData.endsWith('BeketzevSheli') && !userData.startsWith(dir) && fs.existsSync(path.join(userData, 'Local Storage')));
  await app.close();
  // „עדכון גרסה”: תיקיית התוכנה נמחקת ומועתקת מחדש, תיקיית הנתונים נשארת
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'bks-upd-')); fs.cpSync(dir, copy, {recursive:true, filter: s => !s.includes('/dist')});
  const pkg = JSON.parse(fs.readFileSync(copy + '/package.json')); pkg.version = '2.0.1'; fs.writeFileSync(copy + '/package.json', JSON.stringify(pkg));
  app = await _electron.launch({executablePath: require(dir + '/node_modules/electron'), args: [copy, '--no-sandbox'], env}).then(prep); w = await app.firstWindow(); await w.waitForTimeout(800);
  const v = await app.evaluate(({app}) => app.getVersion()), kept = await w.evaluate(() => S.db.meals.some(m => m.text === 'ארוחה מבדיקת שולחן העבודה'));
  ok('גרסה חדשה מתיקייה אחרת — הרישום נשמר', kept && v === '2.0.1', 'גרסה ' + v);
  await w.screenshot({path: process.argv[2] || '/tmp/desktop.png'}); await app.close();
  console.log(`\n${res.filter(r => r[1]).length}/${res.length} עברו`); fs.writeFileSync(path.join(__dirname, 'desktop-results.json'), JSON.stringify(res, null, 1)); process.exit(res.every(r => r[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
