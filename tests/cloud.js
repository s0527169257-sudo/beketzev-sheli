// בדיקת הסנכרון בחשבון (גרסת הרשת) עם תחליף ל־window.claude: שני "מכשירים" פתוחים במקביל מול אותו אחסון
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
const URL = 'file://' + path.resolve(__dirname, '../app/index.html');
const store = {};
const FAKE = `(() => {
  const doc = p => ({ get: async () => { const d = await window.__get(p); return {exists: d != null, data: () => d}; }, set: async d => { await window.__set(p, JSON.parse(JSON.stringify(d))); },
    onSnapshot(next){ let last = null; const t = setInterval(async () => { const d = await window.__get(p); const s = JSON.stringify(d); if (s !== last) { last = s; next({exists: d != null, data: () => d}); } }, 250); return () => clearInterval(t); } });
  const db = { collection: c => ({ doc: k => doc(c + '/' + k) }), doc };
  window.claude = { use: async n => n === 'db' ? db : n === 'user' ? { id: async () => 'u_test' } : null }; })();`;
const res = []; const ok = (n, c, i) => { res.push([n, !!c, i || '']); console.log((c ? '✔' : '✘') + ' ' + n + (i ? ' — ' + i : '')); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const device = async () => { const ctx = await b.newContext(); await ctx.exposeFunction('__get', p => (p in store ? store[p] : null)); await ctx.exposeFunction('__set', (p, d) => { store[p] = d; }); await ctx.addInitScript(FAKE); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(() => { window.BKS_NOAUTH = true; }); await p.goto(URL); await p.waitForTimeout(600); return p; };
  const addMeal = (p, text) => p.evaluate(t => { S.upsert('meals', {id:U.uid(), date:U.today(), mealType:'lunch', status:'done', mode:'quick', text:t, items:[], createdAt:Date.now()}); }, text);
  const texts = p => p.evaluate(() => S.db.meals.filter(m => m.mode === 'quick' && /^M\d/.test(m.text || '')).map(m => m.text).sort().join(','));
  const A = await device();
  await A.fill('input[name=name]', 'ענן'); for (let i = 0; i < 4; i++) await A.click('[data-act=wizNext]'); await A.click('[data-act=wizFinish]'); await A.waitForTimeout(300);
  await addMeal(A, 'M1'); await A.waitForTimeout(2200);
  const keys = Object.keys(store);
  ok('השמירה נכתבת לחשבון, בתיקייה פרטית למשתמש', keys.length >= 2 && keys.every(k => k.startsWith('data/users/u_test/journal/')) && (await A.textContent('#tools')).includes('נשמר בחשבון'), keys.length + ' מסמכים');
  ok('כל מסמך קטן ממגבלת 256KB', keys.every(k => JSON.stringify(store[k]).length < 250000));
  const B = await device();
  const got = await B.evaluate(() => ({name: S.db.profile && S.db.profile.name, h: location.hash}));
  ok('מכשיר שני עם דפדפן ריק מקבל את היומן מהחשבון', got.name === 'ענן' && got.h === '#today' && (await texts(B)) === 'M1', JSON.stringify(got));
  await addMeal(B, 'M2'); await A.waitForTimeout(3000);
  ok('שינוי במכשיר ב׳ מגיע למכשיר א׳ הפתוח, בלי רענון', (await texts(A)) === 'M1,M2', await texts(A));
  await Promise.all([addMeal(A, 'M3'), addMeal(B, 'M4')]); await A.waitForTimeout(6000);
  const ta = await texts(A), tb = await texts(B);
  ok('שינויים בו־זמנית בשני המכשירים מתמזגים — שום רישום לא נדרס', ta === 'M1,M2,M3,M4' && tb === ta, 'א׳: ' + ta + ' · ב׳: ' + tb);
  await A.evaluate(() => { const m = S.db.meals.find(x => x.text === 'M2'); S.trash('meals', m.id); }); await B.waitForTimeout(4000);
  ok('מחיקה במכשיר אחד נעלמת גם בשני', (await texts(B)) === 'M1,M3,M4' && (await texts(A)) === 'M1,M3,M4', await texts(B));
  await B.evaluate(() => { const m = S.db.meals.find(x => x.text === 'M1'); m.note = 'נערך בב׳'; m.updatedAt = Date.now(); S.save(); }); await A.waitForTimeout(3500);
  ok('עריכת רשומה במכשיר אחד מתעדכנת בשני', (await A.evaluate(() => S.db.meals.find(x => x.text === 'M1').note)) === 'נערך בב׳');
  const ctx3 = await b.newContext(); const p3 = await ctx3.newPage(); await p3.addInitScript(() => { window.BKS_NOAUTH = true; }); await p3.goto(URL); await p3.waitForTimeout(300);
  ok('בלי חשבון (אפליקציית Windows / קובץ מקומי) — עובד כרגיל במכשיר', (await p3.evaluate(() => location.hash)) === '#wizard' && !(await p3.textContent('#tools')).includes('☁'));
  ok('ללא שגיאות JavaScript', !errs.length, errs.join(' | '));
  fs.writeFileSync(path.join(__dirname, 'cloud-results.json'), JSON.stringify(res, null, 1));
  console.log('\n' + res.filter(r => r[1]).length + '/' + res.length + ' עברו'); await b.close(); process.exit(res.every(r => r[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
