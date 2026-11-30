// תרחיש אמיתי (סעיף 7) + בדיקות השלבים — מריצים: node tests/scenario.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const URL = 'file://' + path.resolve(__dirname, '../app/index.html');
const SHOTS = process.argv[2] || path.join(__dirname, 'shots'); fs.mkdirSync(SHOTS, {recursive:true});
const results = []; const ok = (n, c, info) => { results.push([n, !!c, info || '']); console.log((c ? '✔' : '✘') + ' ' + n + (info ? ' — ' + info : '')); };
const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'bks-sc-')), dl = fs.mkdtempSync(path.join(os.tmpdir(), 'bks-sc-dl-')); const errs = [];
async function open(vp){ const ctx = await chromium.launchPersistentContext(ud, {acceptDownloads:true, offline:true, locale:'he-IL', viewport:vp || {width:1280, height:900}});
  const p = ctx.pages()[0] || await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(() => { window.BKS_NOAUTH = true; }); await p.goto(URL); await p.waitForTimeout(200); return {ctx, p}; }
const db = p => p.evaluate(() => JSON.parse(localStorage.getItem(S.KEY)));
const go = async (p, h) => { await p.evaluate(h => location.hash = h, h); await p.waitForTimeout(150); };
const toast = p => p.textContent('#toast').catch(() => '');
(async () => {
  let {ctx, p} = await open();
  // הכנה: פרופיל עם נתוני הדגמה (שבוע לדוגמה)
  await p.fill('input[name=name]', 'בודק'); for (let i = 0; i < 4; i++) await p.click('[data-act=wizNext]'); await p.click('[data-act=wizFinish]'); await p.waitForTimeout(200);
  const T = await p.evaluate(() => U.today()), Y = await p.evaluate(() => U.addDays(U.today(), -1));
  // 1. תוכנית שבועית עם ארוחות ופעילויות (לא מקוון)
  await go(p, '#food/week'); await p.click(`[data-act=planMeal][data-date="${await p.evaluate(() => U.addDays(U.today(), 1))}"]`); await p.click('[data-act=planTpl] >> nth=0'); await p.waitForTimeout(100);
  let d = await db(p); ok('1. תכנון שבועי עם ארוחות ופעילויות, במצב לא מקוון', d.meals.some(m => m.status === 'planned') && d.workouts.some(w => w.status === 'planned') && !(await p.evaluate(() => navigator.onLine)));
  // 2. יום בישיבה, ארוחה בלי כמות, סגירה ופתיחה
  await go(p, '#today'); await p.click('[data-act=setMode][data-m=yeshiva]'); await p.click('#fab');
  const hall = await p.$eval('[data-act=mealMode][data-m=hall]', e => e.getAttribute('aria-pressed'));
  await p.fill('#served', 'מרק, אורז, עוף, סלט'); await p.click('[data-act=hallTake][data-v="אורז"]'); await p.click('[data-act=hallTake][data-v="עוף"]');
  await p.click('[data-act=mealSaveDraft]'); await p.waitForTimeout(150); const msg2 = await toast(p);
  await ctx.close(); ({ctx, p} = await open());
  d = await db(p); const draft = d.meals.find(m => m.mode === 'hall' && m.eaten === 'אורז, עוף');
  ok('2. ארוחת חדר אוכל בלי כמות נשמרה ושרדה סגירה ופתיחה', hall === 'true' && draft && draft.status === 'draft' && !draft.portion && /נשמרה ל/.test(msg2), `הודעה: „${msg2.replace(/ביטול הפעולה|תיקון|✕/g, '').trim()}”`);
  // 3. השלמות + לחיצה כפולה
  await go(p, '#complete'); const nDrafts = (await db(p)).meals.filter(m => m.status === 'draft').length; const nMeals = (await db(p)).meals.length;
  await p.click('[data-act=seqStart]'); await p.waitForTimeout(100);
  const firstId = await p.evaluate(() => UI.cur.draft.id);
  if (await p.$('#portion')) await p.selectOption('#portion', 'בינונית'); else await p.fill('#mtext', (await p.inputValue('#mtext')) + ', כוס מים');
  await p.evaluate(() => { const b = document.getElementById('dlg-save'); b.click(); b.click(); }); await p.waitForTimeout(250);
  d = await db(p); const fixed = d.meals.find(m => m.id === firstId);
  ok('3. השלמה מתוך מסך „השלמות” ולחיצה כפולה על שמירה — רשומה אחת', d.meals.length === nMeals && fixed.status !== 'draft' && d.meals.filter(m => m.id === firstId).length === 1, `טיוטות לפני: ${nDrafts}, רשומות לפני/אחרי: ${nMeals}/${d.meals.length}`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  // 4. פעילות חלקית + פעילות ללא דיווח — הסיכום מבדיל
  await go(p, '#weekly'); await p.selectOption('#wk-k', 'last7'); await p.waitForTimeout(150);
  const wk = await p.textContent('#weekly-core');
  d = await db(p); const r = await p.evaluate(() => { const [a, b] = Weekly.range(), r = Weekly.data(a, b); return {part:r.wPart.length, skip:r.wSkip.length, norep:r.wNoRep.length}; });
  ok('4. הסיכום מבדיל בין „בוצע חלקית”, „דולג” ו„אין דיווח”', r.part >= 1 && r.norep >= 1 && r.skip >= 1 && wk.includes('אין דיווח') && wk.includes('חלקית') && wk.includes('שהשעה לא התאימה לך'), JSON.stringify(r));
  await p.screenshot({path:path.join(SHOTS, 'weekly-summary.png'), fullPage:true});
  // 5. מתוך הסיכום — העברה לשעה חדשה בשבוע הבא
  const before = (await db(p)).workouts.filter(w => w.skipReason === 'השעה לא התאימה').map(w => ({id:w.id, date:w.date, time:w.time, status:w.status}));
  await p.click('.insight [data-act=moveNextWeek]'); await p.fill('#mnt', '07:15'); await p.click('#dlg-save'); await p.waitForTimeout(150);
  const prevTxt = await p.textContent('#dlg'); await p.click('#dlg-save'); await p.waitForTimeout(150);
  d = await db(p); const after = before.map(b => d.workouts.find(w => w.id === b.id));
  const created = before.map(b => d.workouts.find(w => w.status === 'planned' && w.time === '07:15' && w.date === (() => { const x = new Date(b.date); return null; })()));
  const newOnes = d.workouts.filter(w => w.status === 'planned' && w.time === '07:15');
  const expDates = await p.evaluate(bs => bs.map(b => U.addDays(b.date, 7)), before);
  ok('5. מתוך הסיכום: פעילות הועברה לשעה חדשה בשבוע הבא, נתוני השבוע הקודם נשמרו', before.length === 2 && after.every((w, i) => w.date === before[i].date && w.time === before[i].time && w.status === before[i].status) && expDates.every(x => newOnes.some(w => w.date === x)) && prevTxt.includes('תצוגה מקדימה'),
    `חדשים בתאריכים: ${newOnes.map(w => w.date).join(', ')} · צפוי: ${expDates.join(', ')}`);
  // החלטה לשבוע הבא + בדיקה אם עזר
  await go(p, '#weekly'); await p.fill('#q-c', 'להזיז את אימון הכוח לבוקר'); await p.click('[data-act=weeklyQ]'); await p.waitForTimeout(150);
  d = await db(p); ok('5א. „מה לשנות” נשמר כהחלטה במצב „מתוכנן” ב„מה ניסיתי”', d.decisions.some(x => x.original === 'להזיז את אימון הכוח לבוקר' && x.status === 'planned'));
  // 6. שיתוף רק פעילות → איש מקצוע מגיב ומציע → המשתמש מאשר, פעם אחת
  await go(p, '#work/share'); await p.click('[data-act=contactForm]'); await p.click('#dlg-save'); await p.waitForTimeout(100); await p.click('#dlg-save'); await p.waitForTimeout(200);
  // בלי רשת עדיין (מצב לא מקוון של הדפדפן) → ממתין לשליחה
  d = await db(p); const pendOffline = d.outbox.filter(o => o.status === 'pending').length;
  await ctx.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await p.waitForTimeout(200); await p.evaluate(() => Sync.run());
  d = await db(p); const sentAfter = d.outbox.every(o => o.status === 'sent');
  // צד איש המקצוע
  await go(p, '#work/pro'); const proTxt = await p.textContent('main');
  const srv = await p.evaluate(() => Server.db()); const g = Object.values(srv.grants)[0], recs = Object.values(srv.records[g.grantId]);
  const strength = recs.find(x => x.title === 'אימון כוח בסיסי' && x.data.status === 'planned') || recs.find(x => x.title === 'אימון כוח בסיסי');
  await p.click(`[data-act=proComment][data-id="${strength.id}"]`); await p.fill('#pc0', 'ראיתי שהשעה לא התאימה. נסה בבוקר.'); await p.click('#dlg-save'); await p.waitForTimeout(100);
  await p.click(`[data-act=proPropose][data-id="${strength.id}"]`); await p.selectOption('#pp2', '1'); await p.fill('#pp3', '07:00'); await p.click('#dlg-save'); await p.waitForTimeout(100);
  ok('6א. איש המקצוע רואה רק פעילות — בלי יומן אוכל', recs.length > 0 && recs.every(x => x.type === 'workout') && pendOffline > 0 && sentAfter && !proTxt.includes('ארוחת'), `רשומות: ${recs.length}, ממתינות בזמן ניתוק: ${pendOffline}`);
  await p.click('#dlg-save').catch(() => {});
  // חזרה למשתמש
  await p.evaluate(() => Sync.run()); await go(p, '#work'); await p.waitForTimeout(100);
  const prop = (await db(p)).comments.find(c => c.kind === 'proposal');
  await p.click(`[data-act=proposalOpen][data-id="${prop.id}"]`); await p.waitForTimeout(100);
  const tableTxt = await p.textContent('#dlg'); await p.screenshot({path:path.join(SHOTS, 'proposal.png')});
  const wBefore = (await db(p)).workouts.length;
  await p.evaluate(() => { const b = document.getElementById('dlg-save'); b.click(); }); await p.waitForTimeout(100);
  await p.evaluate(id => Act.proposalDecide({id, st:'approved'}), prop.id); // ניסיון כפול
  d = await db(p); const targets = d.workouts.filter(w => w.fromProposal === prop.id);
  // שליחה חוזרת של אותה פעולה לשרת — אין כפילות
  const op = d.outbox.find(o => o.kind === 'decision'); const dup = await p.evaluate(o => Server.handle(o), op);
  const srv2 = await p.evaluate(() => Server.db());
  ok('6ב. ההצעה הוצגה בטבלה עם תאריך, אושרה ונכנסה ללוח פעם אחת', tableTxt.includes('התכנון הנוכחי') && tableTxt.includes('השינוי המוצע') && tableTxt.includes('יחול החל מ') && targets.length >= 1 && targets.every(w => w.time === '07:00') && d.workouts.length - wBefore <= 1 && dup.dup && srv2.messages.filter(m => m.id === prop.id).length === 1 && srv2.messages.find(m => m.id === prop.id).status === 'approved',
    `פריטים שעודכנו: ${targets.length}, גרסה קודמת נשמרה: ${(d.comments.find(c => c.id === prop.id).applied || {}).before?.length}`);
  // ביטול הרשאה לפני סנכרון → „השיתוף לא הושלם”, התוכן נשמר
  await p.evaluate(() => { S.db.simOffline = true; S.save(); });
  const wid = (await db(p)).workouts.find(w => w.activityId === 'a_walk').id;
  await p.evaluate(wid => { const c = S.db.contacts[0]; Share.send(c, 'workouts', S.get('workouts', wid), 'שאלה שנכתבה בלי רשת', 'question'); }, wid);
  const pendMsg = (await db(p)).comments.find(c => c.text === 'שאלה שנכתבה בלי רשת').status;
  // ביטול ההרשאה ישירות בשרת (כאילו בוטלה ממכשיר אחר) ואז חזרה לרשת
  await p.evaluate(() => { const d = Server.db(); Object.values(d.grants).forEach(g => g.status = 'revoked'); Server.save(d); S.db.simOffline = false; S.save(); Sync.run(); });
  d = await db(p); const failed = d.comments.find(c => c.text === 'שאלה שנכתבה בלי רשת');
  ok('6ג. הרשאה שבוטלה לפני הסנכרון נבדקת בזמן השליחה — „השיתוף לא הושלם”, התוכן נשמר', pendMsg === 'pending' && failed.status === 'failed' && /בוטל/.test(failed.error), `מצב: ${pendMsg} → ${failed.status} (${failed.error})`);
  // 7. ביטול שיתוף → איש המקצוע חסום, גם בקישור ישיר
  await p.evaluate(() => { S.db.contacts[0].status = 'revoked'; S.save(); });
  await go(p, '#work/pro'); const proAfter = await p.textContent('main');
  await go(p, `#pro-r/${g.grantId}/${strength.id}`); const direct = await p.textContent('main');
  ok('7. אחרי ביטול השיתוף איש המקצוע חסום, גם בקישור ישיר', proAfter.includes('אין משתמשים ששיתפו') && direct.includes('הגישה נחסמה'), direct.match(/⛔[^ח]*/)?.[0]);
  // 8. גיבוי: שחזור תקין בסביבת בדיקה, ואז קובץ פגום
  await go(p, '#settings/data'); const [dn] = await Promise.all([p.waitForEvent('download'), p.click('[data-act=backupExport]')]); const bpath = path.join(dl, 'b.json'); await dn.saveAs(bpath);
  const bad = path.join(dl, 'bad.json'); fs.writeFileSync(bad, '{"app":"bekitzbi-sheli","data":{"meals":[');
  const n0 = (await db(p)).meals.length;
  await p.setInputFiles('#restore-file', bad); await p.waitForTimeout(300); const err = (await p.textContent('#dlg')).includes('לא ניתן לשחזר'); await p.keyboard.press('Escape');
  const n1 = (await db(p)).meals.length;
  const ud2 = fs.mkdtempSync(path.join(os.tmpdir(), 'bks-sc2-')), c2 = await chromium.launchPersistentContext(ud2, {offline:true}), p2 = c2.pages()[0]; await p2.addInitScript(() => { window.BKS_NOAUTH = true; }); await p2.goto(URL); await p2.waitForTimeout(150);
  await p2.evaluate(() => { S.db.profile = S.defaultProfile(); S.save(); location.hash = '#settings/data'; App.render(); }); await p2.waitForTimeout(100);
  await p2.setInputFiles('#restore-file', bpath); await p2.waitForTimeout(300); await p2.click('#dlg-save'); await p2.waitForTimeout(150);
  const r2 = await p2.evaluate(() => ({meals:S.db.meals.length, tpl:S.db.templates.length, name:S.db.profile.name, dec:S.db.decisions.length})); await c2.close();
  ok('8. שחזור גיבוי תקין בסביבת בדיקה; קובץ פגום מציג שגיאה והיומן נשאר', err && n0 === n1 && r2.meals === n0 && r2.name === 'בודק' && r2.dec >= 1, JSON.stringify(r2));
  // מהירות דיווח — דיווח קצר במקלדת
  await go(p, '#today');
  let t0 = Date.now(); await p.keyboard.press('Alt+n'); await p.waitForSelector('[data-act=mealMode][data-m=quick]'); await p.click('[data-act=mealMode][data-m=quick]'); await p.keyboard.type('מרק ולחם בחדר האוכל'); await p.keyboard.press('Control+Enter'); await p.waitForTimeout(50);
  const kb = Date.now() - t0; d = await db(p); const savedKb = d.meals.some(m => m.text === 'מרק ולחם בחדר האוכל' && m.date === T);
  t0 = Date.now(); await p.click('#fab'); await p.click('[data-act=mealMode][data-m=recent]'); await p.click('[data-act=mealPick] >> nth=0'); await p.click('#dlg-save'); const rc = Date.now() - t0;
  await p.waitForTimeout(100); const n1c = (await db(p)).meals.length; t0 = Date.now(); await p.click('[data-act=quickLog] >> nth=0'); const one = Date.now() - t0; const n2c = (await db(p)).meals.length;
  ok('מהירות: דיווח קצר במקלדת ורישום ארוחה מוכרת', savedKb && n2c === n1c + 1, `מקלדת: Alt+N → בחירת „טקסט חופשי” → הקלדה → Ctrl+Enter (זמן ריצה אוטומטי ${kb} ms) · ארוחה מוכרת מהאחרונות: 4 לחיצות (${rc} ms) · „רישום בלחיצה אחת” במסך הבית: לחיצה 1 (${one} ms)`);
  await p.keyboard.press('Escape');
  // מסך „היום שלי” לתמונה
  await p.evaluate(() => { document.getElementById('toast').innerHTML = ''; }); await go(p, '#today'); await p.evaluate(() => { document.getElementById('toast').innerHTML = ''; });
  await p.screenshot({path:path.join(SHOTS, 'today.png'), fullPage:false});
  await ctx.close();
  // טלפון ביד אחת
  ({ctx, p} = await open({width:390, height:844}));
  await go(p, '#today'); t0 = Date.now(); await p.tap('#fab').catch(() => p.click('#fab')); await p.click('[data-act=mealMode][data-m=quick]'); await p.fill('#mtext', 'תפוח'); await p.click('#dlg-save'); const mob = Date.now() - t0;
  const fabBox = await p.$eval('#fab', e => { const r = e.getBoundingClientRect(); return {x:r.x, y:r.y, w:r.width, h:r.height}; });
  d = await db(p); ok('טלפון (390×844): דיווח קצר בשלוש נגיעות, כפתור הדיווח באזור האגודל', d.meals.some(m => m.text === 'תפוח') && fabBox.y > 600, `כפתור הדיווח: y=${Math.round(fabBox.y)}, ${Math.round(fabBox.w)}×${Math.round(fabBox.h)} · ${mob} ms`);
  await p.evaluate(() => { document.getElementById('toast').innerHTML = ''; }); await p.screenshot({path:path.join(SHOTS, 'today-mobile.png')});
  // כתב מוגדל
  await p.evaluate(() => { S.db.profile.fontScale = 150; S.save(); App.render(); }); await go(p, '#weekly');
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
  ok('כתב מוגדל (150%) בטלפון — בלי גלילה אופקית', !overflow);
  await ctx.close();
  ok('ללא שגיאות JavaScript', errs.length === 0, errs.join(' | '));
  fs.writeFileSync(path.join(__dirname, 'scenario-results.json'), JSON.stringify(results, null, 1));
  console.log(`\n${results.filter(r => r[1]).length}/${results.length} עברו`); process.exit(results.every(r => r[1]) ? 0 : 1);
})().catch(e => { console.error(e); console.log('errs:', errs); process.exit(2); });
