// בדיקות נכונות (לוגיקה) ותצוגת טלפון בכל המסכים. node tests/logic.js
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
const URL = 'file://' + path.resolve(__dirname, '../app/index.html');
const ROUTES = ['today','food/diary','food/week','food/templates','food/recipes','food/lib','food/basket','food/shop','food/fridge','activity/log','activity/lib','progress/summary','progress/measures','progress/feeling','progress/export','settings/personal','settings/home','settings/reminders','settings/data','settings/content','quick','daysum','complete','weekly','decisions','ideas','search','assistant','trash','work','work/share','work/pro','more'];
const res = []; const ok = (n, c, i) => { res.push([n, !!c, i || '']); console.log((c ? '✔' : '✘') + ' ' + n + (i ? ' — ' + i : '')); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({viewport:{width:390, height:844}}); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { window.BKS_NOAUTH = true; }); await p.goto(URL); for (let i = 0; i < 4; i++) await p.click('[data-act=wizNext]'); await p.click('[data-act=wizFinish]'); await p.waitForTimeout(200);
  await p.evaluate(() => { S.db.profile.showWeight = true; S.save(); });
  // תצוגת טלפון: בלי גלילה אופקית, וכפתורים לא קטנים מדי
  const wide = [], tiny = [];
  for (const r of ROUTES) {
    await p.evaluate(h => { location.hash = '#' + h; App.render(); }, r); await p.waitForTimeout(40);
    const m = await p.evaluate(() => ({over: document.documentElement.scrollWidth - window.innerWidth, small: Array.from(document.querySelectorAll('main button, main a.btn')).filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.height < 30 || b.width < 30) && !e.classList.contains('link') && !e.classList.contains('num'); }).length, noname: Array.from(document.querySelectorAll('main button, main input:not([type=hidden]):not([type=file]), main select, main textarea')).filter(e => { if (e.tagName === 'BUTTON') return !(e.textContent.trim() || e.getAttribute('aria-label')); const id = e.id; return !(e.getAttribute('aria-label') || (id && document.querySelector('label[for="' + id + '"]')) || e.closest('label')); }).length}));
    if (m.over > 2) wide.push(r + ' (+' + m.over + 'px)'); if (m.small) tiny.push(r + ' (' + m.small + ')'); if (m.noname) tiny.push(r + ' ללא שם נגיש: ' + m.noname);
  }
  ok('טלפון 390px: אין גלילה אופקית באף מסך', !wide.length, wide.join(', '));
  ok('טלפון: כפתורים בגודל נגיעה ולכל שדה יש שם נגיש', !tiny.length, tiny.join(', '));
  const L = await p.evaluate(() => {
    const out = {};
    // פירוק משפט חופשי
    out.parse = Food.parse('אכלתי ביצה, שתי פרוסות לחם וגבינה').map(r => [r.name, r.qty, r.unit]);
    out.parse2 = Food.parse('חצי כוס אורז ועוף בחדר האוכל').map(r => [r.name, r.qty, r.unit]);
    // ערכים תזונתיים והמרות
    const cheese = Food.find('גבינה לבנה'); out.cheese = Food.nutri(cheese, 2, 'כף');
    out.unknownUnit = Food.nutri(Food.find('ביצה'), 1, 'כוס');
    // איחוד קניות: אותה יחידה, המרה מוגדרת, ויחידות בלי המרה
    const ws = U.addDays(U.weekStart(U.today()), 28), mk = (items) => ({id:U.uid(), date:ws, mealType:'lunch', status:'planned', mode:'items', items:Food.buildItems(items)});
    S.db.meals.push(mk([{name:'שיבולת שועל', qty:1, unit:'כוס'}, {name:'ביצה', qty:2, unit:'יחידה'}, {name:'סלט ירקות', qty:1, unit:'כוס'}]), mk([{name:'שיבולת שועל', qty:50, unit:'גרם'}, {name:'ביצה', qty:3, unit:'יחידה'}, {name:'סלט ירקות', qty:1, unit:'מנה'}, {name:'חמין', qty:null, unit:'מנה'}]));
    out.shop = Food.shopping(ws).lines.map(l => l.name + ':' + (l.text || '?'));
    // תזכורות: שעות שקטות ושבת
    const p = S.db.profile; p.quietFrom = '22:00'; p.quietTo = '07:00'; p.shabbatQuiet = true; p.shabbatFrom = '16:00'; p.shabbatTo = '20:00';
    const day = n => { let d = U.today(); while (U.dow(d) !== n) d = U.addDays(d, 1); return d; };
    out.quiet = [Rem.quiet({}, '23:30', day(2)), Rem.quiet({}, '06:00', day(2)), Rem.quiet({}, '12:00', day(2)), Rem.quiet({}, '17:00', day(5)), Rem.quiet({}, '12:00', day(6)), Rem.quiet({}, '15:00', day(5))];
    // חיפוש
    Search.ui = {q:'ארוחות צהריים בישיבה', type:'all', from:'', to:''}; const r1 = Search.run(); out.search1 = [r1.out.length, r1.out.every(x => x.k === 'meals' && x.x.mealType === 'lunch')];
    Search.ui = {q:'גשם', type:'all', from:'', to:''}; out.search2 = Search.run().out.map(x => x.x.name);
    // סל מחזור
    const m0 = S.db.meals[0], n0 = S.db.meals.length; S.trash('meals', m0.id); const afterDel = S.db.meals.length; Act.trashRestore({id:S.db.trash[S.db.trash.length - 1].id}); out.trash = [n0, afterDel, S.db.meals.length, S.db.trash.length];
    // צילום ערכים: עריכת מאכל לא משנה רישום ישן
    const old = S.db.meals.find(m => m.items && m.items.some(i => i.name === 'לחם מלא')), k0 = old.items.find(i => i.name === 'לחם מלא').kcal; Food.find('לחם מלא').kcal = 500; out.snap = [k0, S.db.meals.find(m => m.id === old.id).items.find(i => i.name === 'לחם מלא').kcal, Food.buildItems([{name:'לחם מלא', qty:1, unit:'פרוסה'}])[0].kcal];
    // גיבוי ושחזור: כל המפתחות נשמרים
    S.db.ideas.push({id:'i9', text:'רעיון', at:1, status:'open'}); Decisions.add('החלטה', U.today(), 'manual'); const bk = JSON.parse(Backup.make()); out.backup = [S.validate(bk), Object.keys(bk.data).length === Object.keys(S.db).length, bk.data.decisions.length, bk.data.ideas.length];
    out.badBackup = [S.validate({app:'x'}), S.validate({app:'bekitzbi-sheli', data:{meals:[]}})].map(x => !!x);
    // סביבת התנסות נפרדת מהיומן האישי
    const personal = S.db.meals.length; S.save(); localStorage.setItem('bekitzbi_env', 'sandbox'); S.KEY = 'bekitzbi_sheli_sandbox'; S.load(); Sandbox.reset(true); S.db.meals.push({id:'sb', date:U.today(), mealType:'lunch', status:'done', mode:'quick', text:'ארגז חול', items:[]}); S.save();
    localStorage.setItem('bekitzbi_env', 'personal'); S.KEY = 'bekitzbi_sheli_v1'; S.load(); out.sandbox = [personal, S.db.meals.length, S.db.meals.some(m => m.id === 'sb')];
    // מספר שבוע וגבולות תאריך
    out.dates = [U.addDays('2026-12-31', 1), U.weekStart('2027-01-01'), U.addDays('2027-03-26', 7), U.range('2026-02-27', '2026-03-01').length];
    return out;
  });
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok('פירוק „ביצה, שתי פרוסות לחם וגבינה” לשלושה רכיבים', eq(L.parse.map(r => r[0]), ['ביצה', 'לחם אחיד', 'גבינה לבנה 5%']) && L.parse[1][1] === 2 && L.parse[1][2] === 'פרוסה', JSON.stringify(L.parse));
  ok('פירוק „חצי כוס אורז ועוף בחדר האוכל”', L.parse2.length === 2 && L.parse2[0][1] === 0.5 && L.parse2[0][2] === 'כוס', JSON.stringify(L.parse2));
  ok('חישוב לפי המרה (2 כפות גבינה = 40 גרם) ויחידה בלי המרה = לא ידוע', L.cheese && L.cheese.kcal === 38 && L.unknownUnit === null, JSON.stringify(L.cheese));
  ok('רשימת קניות: איחוד, המרה לגרמים, ויחידות שונות בשורות נפרדות', L.shop.includes('ביצה:5 יחידה') && L.shop.includes('שיבולת שועל:130 גרם') && L.shop.includes('סלט ירקות:1 כוס') && L.shop.includes('סלט ירקות:1 מנה') && L.shop.includes('חמין:?'), L.shop.join(' | '));
  ok('תזכורות: שעות שקטות ושבת', eq(L.quiet, [true, true, false, true, true, false]), JSON.stringify(L.quiet));
  ok('חיפוש במשפט ובהערה', L.search1[0] > 0 && L.search1[1] && L.search2.includes('הליכה'), JSON.stringify([L.search1, L.search2]));
  ok('סל מחזור: מחיקה ושחזור', L.trash[1] === L.trash[0] - 1 && L.trash[2] === L.trash[0] && L.trash[3] === 0, JSON.stringify(L.trash));
  ok('רישום ישן שומר ערכים; רישום חדש מקבל ערכים מעודכנים', L.snap[0] === L.snap[1] && L.snap[2] === 500, JSON.stringify(L.snap));
  ok('גיבוי כולל את כל הנתונים; קובץ לא תקין נדחה', L.backup[0] === null && L.backup[1] && L.backup[2] >= 1 && L.backup[3] >= 1 && L.badBackup.every(Boolean), JSON.stringify(L.backup));
  ok('סביבת ההתנסות נפרדת מהיומן האישי', L.sandbox[0] === L.sandbox[1] && !L.sandbox[2], JSON.stringify(L.sandbox));
  ok('חישובי תאריכים בגבולות שנה, חודש ושעון קיץ', eq(L.dates, ['2027-01-01', '2026-12-27', '2027-04-02', 3]), JSON.stringify(L.dates));
  ok('ללא שגיאות JavaScript', !errs.length, errs.join(' | '));
  fs.writeFileSync(path.join(__dirname, 'logic-results.json'), JSON.stringify(res, null, 1));
  console.log('\n' + res.filter(r => r[1]).length + '/' + res.length + ' עברו'); await b.close(); process.exit(res.every(r => r[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
