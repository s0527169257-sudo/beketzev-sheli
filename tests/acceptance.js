// בדיקות קבלה אוטומטיות — מריצים: node tests/acceptance.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const URL = 'file://' + path.resolve(__dirname, '../app/index.html');
const results = []; const ok = (n, c, info) => { results.push([n, !!c, info || '']); console.log((c ? '✔' : '✘') + ' ' + n + (info ? ' — ' + info : '')); };
const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'bks-')), dl = fs.mkdtempSync(path.join(os.tmpdir(), 'bks-dl-'));
const errs = [];
async function open(){ const ctx = await chromium.launchPersistentContext(ud, {acceptDownloads:true, offline:true, locale:'he-IL', viewport:{width:1280, height:900}});
  const p = ctx.pages()[0] || await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(() => { window.BKS_NOAUTH = true; }); await p.goto(URL); await p.waitForTimeout(150); return {ctx, p}; }
const db = p => p.evaluate(() => JSON.parse(localStorage.getItem('bekitzbi_sheli_v1')));
const go = async (p, h) => { await p.evaluate(h => location.hash = h, h); await p.waitForTimeout(120); };
(async () => {
  let {ctx, p} = await open();
  // 1 — פתיחה ללא אינטרנט ויצירת פרופיל
  await p.fill('input[name=name]', 'בודק'); await p.check('input[name=m_weight]');
  await p.click('[data-act=wizNext]'); await p.click('[data-act=wizSkip]'); await p.click('[data-act=wizSkip]');
  await p.fill('input[name=weight]', '82'); await p.click('[data-act=wizNext]'); await p.click('[data-act=wizFinish]');
  let d = await db(p); ok('1. פרופיל נוצר במצב לא מקוון', d.profile && d.profile.name === 'בודק' && (await p.textContent('h1')).includes('היום שלי'));
  // 2 — יום בישיבה + חדר אוכל ללא כמות
  await p.click('[data-act=setMode][data-m=yeshiva]'); await p.click('.big[data-act=mealForm]');
  const hallOpen = await p.$eval('[data-act=mealMode][data-m=hall]', e => e.getAttribute('aria-pressed'));
  await p.selectOption('#mtype', 'lunch'); await p.fill('#served', 'מרק, שניצל, אורז, סלט'); await p.fill('#eaten', 'שניצל ומעט אורז'); await p.click('#dlg-save'); await p.waitForTimeout(100);
  d = await db(p); const hall = d.meals.find(m => m.mode === 'hall' && m.eaten === 'שניצל ומעט אורז');
  await go(p, '#food/diary'); const diary = await p.textContent('main');
  ok('2. ארוחת חדר אוכל נשמרה בלי כמות, וערכים חסרים מסומנים', hallOpen === 'true' && hall && !hall.portion && diary.includes('לא ידוע') && diary.includes('סיכום חלקי'), 'מצב חדר אוכל נפתח אוטומטית: ' + hallOpen);
  // 3 — ארוחת בוקר כתבנית והוספה ליום הבא
  await go(p, '#today'); await p.click('.big[data-act=mealForm]'); await p.click('[data-act=mealMode][data-m=items]'); await p.selectOption('#mtype', 'breakfast');
  await p.fill('input[name=it_name_0]', 'ביצה'); await p.fill('input[name=it_qty_0]', '2'); await p.selectOption('select[name=it_unit_0]', 'יחידה');
  await p.click('[data-act=rowAdd]'); await p.fill('input[name=it_name_1]', 'לחם מלא'); await p.fill('input[name=it_qty_1]', '2'); await p.selectOption('select[name=it_unit_1]', 'פרוסה');
  await p.click('details summary:has-text("פרטים נוספים")'); await p.check('input[name=saveTpl]'); await p.fill('input[name=tplName]', 'ארוחת הבוקר שלי'); await p.click('#dlg-save'); await p.waitForTimeout(100);
  await go(p, '#food/templates'); d = await db(p); const tpl = d.templates.find(t => t.name === 'ארוחת הבוקר שלי');
  await p.click(`[data-act=tplAdd][data-id="${tpl.id}"]`); await p.click('#dlg-save'); await p.waitForTimeout(100);
  d = await db(p); const tom = await p.evaluate(() => U.addDays(U.today(), 1));
  ok('3. תבנית נשמרה ונוספה ליום הבא', tpl && d.meals.some(m => m.date === tom && m.templateId === tpl.id && m.status === 'planned' && m.items.length === 2));
  // 4 — מתכון חדש, תכנון ורשימת קניות
  await go(p, '#food/recipes'); await p.click('[data-act=recipeForm]:not([data-id])');
  await p.fill('#rn', 'שקשוקה בדיקה'); await p.fill('#rs', '4');
  await p.fill('input[name=it_name_0]', 'ביצה'); await p.fill('input[name=it_qty_0]', '8'); await p.selectOption('select[name=it_unit_0]', 'יחידה');
  await p.click('[data-act=rowAdd]'); await p.fill('input[name=it_name_1]', 'עגבנייה'); await p.fill('input[name=it_qty_1]', '6'); await p.selectOption('select[name=it_unit_1]', 'יחידה');
  await p.click('[data-act=rowAdd]'); await p.fill('input[name=it_name_2]', 'שמן זית'); await p.fill('input[name=it_qty_2]', '2'); await p.selectOption('select[name=it_unit_2]', 'כף');
  await p.click('#dlg-save'); await p.waitForTimeout(100); d = await db(p); const rec = d.recipes.find(r => r.name === 'שקשוקה בדיקה');
  // מתכננים 2 מנות להכנה (חצי מתכון) לשבוע של היום, ביום שאין בו את תבנית הבוקר
  const t0 = await p.evaluate(() => U.today()); const ws = await p.evaluate(() => U.weekStart(U.today()));
  let planDate = await p.evaluate(() => { const ws = U.weekStart(U.today()); return U.addDays(ws, 6) === U.addDays(U.today(), 1) ? U.today() : U.addDays(ws, 6); });
  const shopRead = async () => { await go(p, '#food/shop'); const rows = await p.$$eval('main table tbody tr', rs => rs.map(r => Array.from(r.cells).map(c => c.textContent.trim()))); const m = {}; rows.filter(r => r.length === 4).forEach(r => { m[r[1] + '|' + r[2].replace(/^[\d.]+ /, '')] = parseFloat(r[2]); }); return m; };
  const shop0 = await shopRead(); await go(p, '#food/recipes');
  await p.click(`[data-act=recipePlan][data-id="${rec.id}"]`); await p.fill('#pd', planDate); await p.fill('#pc', '2'); await p.fill('#pe', '1'); await p.click('#dlg-save'); await p.waitForTimeout(100);
  const shop1 = await shopRead(); const dlt = k => (shop1[k] || 0) - (shop0[k] || 0);
  ok('4. רשימת הקניות כוללת את כמויות המתכון (חצי מתכון = 2 מנות) מאוחדות עם הקיים', dlt('ביצה|יחידה') === 4 && dlt('עגבנייה|יחידה') === 3 && dlt('שמן זית|כף') === 1,
    `תוספת: ביצה +${dlt('ביצה|יחידה')}, עגבנייה +${dlt('עגבנייה|יחידה')}, שמן זית +${dlt('שמן זית|כף')} · סה״כ ביצים ברשימה: ${shop1['ביצה|יחידה']}`);
  // 5 — פעילות, טיימר, עצירה באמצע ושמירה
  await go(p, '#activity/log'); await p.click('[data-act=workoutForm][data-status=planned]'); await p.fill('#wd', t0); await p.selectOption('#wa', 'a_strength'); await p.click('#dlg-save'); await p.waitForTimeout(100);
  d = await db(p); const wk = d.workouts.find(w => w.activityId === 'a_strength' && w.date === t0);
  await p.click(`[data-act=runStart][data-id="${wk.id}"]`); await p.click('[data-act=runToggle]'); await p.waitForTimeout(7000);
  await p.click('[data-act=runNext]'); await p.waitForTimeout(300); await p.click('[data-act=runToggle]'); // עצירה
  const paused = (await p.textContent('main')).includes('בהשהיה');
  await p.click('[data-act=runFinish]'); await p.fill('#fe', '6'); await p.click('#dlg-save'); await p.waitForTimeout(100);
  d = await db(p); const wk2 = d.workouts.find(w => w.id === wk.id);
  ok('5. טיימר הופעל, נעצר באמצע ונשמר מה שבוצע', paused && wk2.status === 'partial' && wk2.stepsDone.length === 1 && wk2.doneMinutes > 0 && !d.session, `מצב: ${wk2.status}, שלבים: ${wk2.stepsDone}, דקות: ${wk2.doneMinutes}`);
  // 6 — לחיצה כפולה על שמירה
  const before = (await db(p)).meals.length;
  await go(p, '#today'); await p.click('.big[data-act=mealForm]'); await p.click('[data-act=mealMode][data-m=quick]'); await p.fill('#mtext', 'בדיקת לחיצה כפולה');
  await p.evaluate(() => { const b = document.getElementById('dlg-save'); b.click(); b.click(); }); await p.waitForTimeout(50);
  await p.dblclick('#dlg-save').catch(() => {}); await p.waitForTimeout(150);
  d = await db(p); ok('6. לחיצה כפולה על „שמירה” יצרה רשומה אחת', d.meals.length === before + 1 && d.meals.filter(m => m.text === 'בדיקת לחיצה כפולה').length === 1);
  // 7 — סגירה ופתיחה מחדש
  const snap = d; await ctx.close(); ({ctx, p} = await open());
  d = await db(p); await go(p, '#food/diary'); const txt = await p.textContent('main');
  ok('7. אחרי סגירה ופתיחה הנתונים נשמרו', d.meals.length === snap.meals.length && d.workouts.length === snap.workouts.length && txt.includes('בדיקת לחיצה כפולה') && d.meals.some(m => m.recipeId === rec.id));
  // 8 — כיבוי תצוגת משקל
  await go(p, '#settings/personal'); await p.uncheck('input[name=showWeight]'); await p.click('[data-act=saveSettings]'); await go(p, '#progress/summary');
  const pr = await p.textContent('main');
  ok('8. בלי תצוגת משקל — ההתקדמות מציגה פעילות והרגלים', !pr.includes('⚖️ משקל') && !pr.includes('משקל והיקפים') && pr.includes('פעילות') && pr.includes('הרגלים'));
  // 9 — גיבוי, קובץ פגום, שחזור תקין בסביבת בדיקה
  await go(p, '#settings/data');
  const [dn] = await Promise.all([p.waitForEvent('download'), p.click('[data-act=backupExport]')]); const bpath = path.join(dl, 'backup.json'); await dn.saveAs(bpath);
  const bad = path.join(dl, 'bad.json'); fs.writeFileSync(bad, fs.readFileSync(bpath, 'utf8').slice(0, 500));
  const n0 = (await db(p)).meals.length;
  await p.setInputFiles('#restore-file', bad); await p.waitForTimeout(300);
  const errShown = (await p.textContent('#dlg')).includes('לא ניתן לשחזר'); await p.keyboard.press('Escape');
  const n1 = (await db(p)).meals.length;
  ok('9א. קובץ פגום — מוצגת שגיאה והנתונים נשארו', errShown && n0 === n1);
  await ctx.close();
  // סביבת בדיקה נפרדת: פרופיל חדש ריק ושחזור לתוכו
  const ud2 = fs.mkdtempSync(path.join(os.tmpdir(), 'bks2-'));
  const c2 = await chromium.launchPersistentContext(ud2, {offline:true}); const p2 = c2.pages()[0]; await p2.addInitScript(() => { window.BKS_NOAUTH = true; }); await p2.goto(URL); await p2.waitForTimeout(100);
  await p2.evaluate(() => { S.db.profile = S.defaultProfile(); S.save(); App.render(); }); await go(p2, '#settings/data');
  await p2.setInputFiles('#restore-file', bpath); await p2.waitForTimeout(300);
  const prev = await p2.textContent('#dlg'); await p2.click('#dlg-save'); await p2.waitForTimeout(150);
  const d2 = await db(p2);
  ok('9ב. שחזור מגיבוי תקין בסביבת בדיקה, עם תצוגה מקדימה', prev.includes('תאריך הגיבוי') && d2.meals.length === n0 && d2.profile.name === 'בודק' && d2.templates.some(t => t.name === 'ארוחת הבוקר שלי'));
  await c2.close();
  ({ctx, p} = await open());
  // 10 — שינוי ערכי מאכל ובדיקת רישום ישן
  d = await db(p); const egg = d.foods.find(f => f.name === 'ביצה');
  const oldMeal = d.meals.find(m => m.status === 'done' && m.items.some(i => i.name === 'ביצה'));
  const oldK = oldMeal.items.find(i => i.name === 'ביצה').kcal;
  await go(p, '#food/lib'); await p.fill('#fq0', 'ביצה'); await p.waitForTimeout(100); await p.click(`[data-act=foodForm][data-id="${egg.id}"]:not([data-copy])`);
  await p.fill('#f1', '999'); await p.click('#dlg-save'); await p.waitForTimeout(100);
  d = await db(p); const after = d.meals.find(m => m.id === oldMeal.id).items.find(i => i.name === 'ביצה').kcal;
  // רישום חדש אחרי השינוי
  await go(p, '#today'); await p.click('.big[data-act=mealForm]'); await p.click('[data-act=mealMode][data-m=items]'); await p.fill('input[name=it_name_0]', 'ביצה'); await p.fill('input[name=it_qty_0]', '1'); await p.selectOption('select[name=it_unit_0]', 'יחידה'); await p.click('#dlg-save'); await p.waitForTimeout(100);
  d = await db(p); const newest = d.meals[d.meals.length - 1].items[0].kcal;
  // עריכת הארוחה הישנה (שינוי הערה בלבד) לא משנה את הערכים המקוריים
  await go(p, '#food/diary'); await p.evaluate(id => Food.openMeal({id}), oldMeal.id); await p.click('details summary:has-text("פרטים נוספים")'); await p.fill('#mnote', 'נערך'); await p.click('#dlg-save'); await p.waitForTimeout(100);
  d = await db(p); const afterEdit = d.meals.find(m => m.id === oldMeal.id).items.find(i => i.name === 'ביצה').kcal;
  ok('10. שינוי במאגר לא משנה ארוחה שנרשמה קודם', after === oldK && afterEdit === oldK && newest === 999, `ישן=${oldK}→${after} (אחרי עריכה ${afterEdit}), חדש=${newest}`);
  ok('ללא שגיאות JavaScript', errs.length === 0, errs.join(' | '));
  await ctx.close();
  fs.writeFileSync(path.join(__dirname, 'last-results.json'), JSON.stringify(results, null, 1));
  console.log(`\n${results.filter(r => r[1]).length}/${results.length} עברו`); process.exit(results.every(r => r[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
