// בדיקת השמירה בחשבון (גרסת הרשת) עם תחליף ל־window.claude — שני „מכשירים” עם דפדפן ריק
const { chromium } = require('playwright'); const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../app/index.html');
const fake = store => `(() => { const S = ${JSON.stringify(store)}; window.__store = S;
  const doc = p => ({ get: async () => ({exists: p in S, data: () => S[p]}), set: async d => { S[p] = JSON.parse(JSON.stringify(d)); } });
  const db = { collection: c => ({ doc: k => doc(c + '/' + k) }), doc };
  window.claude = { use: async n => n === 'db' ? db : n === 'user' ? { id: async () => 'u_test' } : null }; })();`;
const res = []; const ok = (n, c, i) => { res.push([n, !!c, i || '']); console.log((c ? '✔' : '✘') + ' ' + n + (i ? ' — ' + i : '')); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  let ctx = await b.newContext(); await ctx.addInitScript(fake({})); let p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(400);
  await p.fill('input[name=name]', 'ענן'); for (let i = 0; i < 4; i++) await p.click('[data-act=wizNext]'); await p.click('[data-act=wizFinish]'); await p.waitForTimeout(300);
  await p.click('#fab'); await p.click('[data-act=mealMode][data-m=quick]').catch(() => {}); await p.fill('#mtext', 'ארוחה שנשמרה בחשבון'); await p.click('#dlg-save'); await p.waitForTimeout(2500);
  const store = await p.evaluate(() => window.__store), tools = await p.textContent('#tools');
  const keys = Object.keys(store); ok('השמירה נכתבת לחשבון, בתיקייה פרטית למשתמש', keys.every(k => k.startsWith('data/users/u_test/journal/')) && keys.includes('data/users/u_test/journal/meta') && tools.includes('נשמר בחשבון'), keys.length + ' מסמכים · ' + tools.trim().split('\n')[0]);
  ok('כל מסמך קטן ממגבלת 256KB', keys.every(k => JSON.stringify(store[k]).length < 250000), 'הגדול: ' + Math.max(...keys.map(k => JSON.stringify(store[k]).length)) + ' תווים');
  await ctx.close();
  ctx = await b.newContext(); await ctx.addInitScript(fake(store)); p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(800);
  const got = await p.evaluate(() => ({name: S.db.profile && S.db.profile.name, meal: S.db.meals.some(m => m.text === 'ארוחה שנשמרה בחשבון'), h: location.hash}));
  ok('„מכשיר שני” עם דפדפן ריק טוען את היומן מהחשבון', got.name === 'ענן' && got.meal && got.h === '#today', JSON.stringify(got));
  await ctx.close();
  ctx = await b.newContext(); p = await ctx.newPage(); await p.goto(URL); await p.waitForTimeout(300);
  ok('בלי חשבון (אפליקציית Windows / קובץ מקומי) — עובד כרגיל במכשיר', (await p.evaluate(() => location.hash)) === '#wizard' && !(await p.textContent('#tools')).includes('☁'));
  ok('ללא שגיאות JavaScript', !errs.length, errs.join(' | ')); await b.close(); process.exit(res.every(r => r[1]) ? 0 : 1);
})();
