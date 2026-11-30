// סריקה: לוחץ על כל כפתור בכל מסך (ועל "שמירה" בכל חלון שנפתח) ותופס שגיאות. node tests/crawl.js
const { chromium } = require('playwright'); const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../app/index.html');
const ROUTES = ['today','food/diary','food/week','food/templates','food/recipes','food/lib','food/basket','food/shop','food/fridge','activity/log','activity/week','activity/lib','progress/summary','progress/measures','progress/feeling','progress/export','settings/personal','settings/home','settings/reminders','settings/data','settings/content','settings/roadmap','quick','daysum','complete','weekly','decisions','decisions/history','ideas','search','assistant','trash','work','work/share','work/meetings','work/log','work/pro','more'];
const SKIP = new Set(['wipeAll','sandboxEnter','sandboxLeave','sandboxReset','printPage','printPage2','expPrint','weeklyPrint','recipePrint','runFull','voiceRec','notifyPerm','notifyTest','backupPick','importPick','clearDemo','privToggle','fabReport']);
const BAD = /undefined|NaN|\[object/;
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({viewport:{width:1280,height:900}, acceptDownloads:true}); const p = await ctx.newPage();
  let errs = []; const found = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(() => { window.BKS_NOAUTH = true; }); await p.goto(URL); for (let i = 0; i < 4; i++) await p.click('[data-act=wizNext]'); await p.click('[data-act=wizFinish]'); await p.waitForTimeout(200);
  await p.evaluate(() => {
    const c = {id:'c1', name:'המאמן', role:'coach', proId:'pro_demo', scopes:{activity:true}, periodDays:30, expires:U.addDays(U.today(), 30), status:'active', grantId:'g1'};
    S.db.contacts.push(c); Sync.queue('grant', 'g1', {grantId:'g1', proId:'pro_demo', ownerName:'בודק', scopes:c.scopes, expires:c.expires, from:''}); Share.push(c);
    const rec = Object.values(Server.db().records.g1)[0];
    Server.proSend('pro_demo', 'g1', {id:'pm1', itemId:rec.id, kind:'comment', text:'הערה'});
    Server.proSend('pro_demo', 'g1', {id:'pm2', itemId:rec.id, kind:'proposal', text:'הצעה', proposal:{activityId:rec.data.activityId, activityName:rec.title, day:'1', time:'07:00', minutes:null, effective:U.addDays(U.today(), 7)}});
    Sync.run();
    Decisions.add('לנסות בוקר', U.weekStart(U.today()), 'manual');
    const ws = U.weekStart(U.today());
    S.db.weekTemplates.push({id:'wt1', name:'שבוע רגיל', days:U.range(ws, U.addDays(ws, 6)).map(d => ({meals:S.db.meals.filter(m => m.date === d), workouts:S.db.workouts.filter(w => w.date === d)}))});
    S.db.workouts.push({id:'fx1', date:'', flex:true, flexWeek:ws, time:'', activityId:'a_walk', name:'הליכה', type:'walk', status:'planned', plannedMinutes:20, doneMinutes:0});
    S.db.meetings.push({id:'m1', date:U.today(), agenda:'x', decisions:[], at:1});
    S.db.measurements.push({id:'ms1', date:U.today(), weight:81, waist:null, hips:null, chest:null, note:''});
    S.db.profile.showWeight = true; S.save();
  });
  const snap = await p.evaluate(() => [localStorage.getItem(S.KEY), localStorage.getItem(Server.key())]);
  const reset = async (r) => { await p.evaluate(([a, s, h]) => { localStorage.setItem(S.KEY, a); localStorage.setItem(Server.key(), s); S.load(); Weekly.ui.kind = 'last7'; if (UI.cur) UI.close(); const c = document.getElementById('cfm'); if (c.open) c.close(); location.hash = '#' + h; App.render(); }, [snap[0], snap[1], r]); await p.waitForTimeout(15); };
  const check = async (what) => {
    await p.waitForTimeout(40);
    const t = await p.textContent('main').catch(() => ''), dt = await p.textContent('#dlg').catch(() => ''), tt = await p.textContent('#toast').catch(() => '');
    const all = errs.slice();
    if (t.includes('אירעה שגיאה')) all.push('מסך שגיאה: ' + t.slice(0, 160));
    [['מסך', t], ['חלון', dt], ['הודעה', tt]].forEach(x => { if (BAD.test(x[1])) all.push('טקסט חשוד ב' + x[0] + ': ' + (x[1].match(/.{0,45}(undefined|NaN|\[object).{0,30}/) || [''])[0]); });
    if (all.length) found.push([what, [...new Set(all)].join(' || ')]); errs = [];
  };
  let clicks = 0;
  for (const r of ROUTES) {
    await reset(r); await check(r + ' (טעינה)');
    const n = await p.$$eval('main [data-act]', els => els.length);
    for (let i = 0; i < n; i++) {
      await reset(r);
      const el = (await p.$$('main [data-act]'))[i]; if (!el) continue;
      const act = await el.getAttribute('data-act'); if (SKIP.has(act)) continue;
      const label = (await el.textContent()).trim().slice(0, 25);
      try { await el.evaluate(e => e.click()); clicks++; } catch (e) { continue; }
      await check(r + ' → ' + act + ' "' + label + '"');
      if (await p.evaluate(() => document.getElementById('dlg').open)) {
        const inner = await p.$$eval('#dlg [data-act]', els => els.map(e => e.dataset.act));
        await p.evaluate(() => { const s = document.getElementById('dlg-save'); if (s) s.click(); }); await check(r + ' → ' + act + ' → שמירה');
        if (await p.evaluate(() => document.getElementById('dlg').open && !!document.getElementById('dlg-save'))) { await p.evaluate(() => document.getElementById('dlg-save').click()); await check(r + ' → ' + act + ' → שמירה ×2'); }
        for (let j = 0; j < inner.length && j < 14; j++) {
          if (SKIP.has(inner[j]) || inner[j] === 'closeModal') continue;
          await reset(r); const e2 = (await p.$$('main [data-act]'))[i]; if (!e2) break; await e2.evaluate(e => e.click()); await p.waitForTimeout(15);
          const btn = (await p.$$('#dlg [data-act]'))[j]; if (!btn) continue;
          try { await btn.evaluate(e => e.click()); clicks++; } catch (e) {}
          await check(r + ' → ' + act + ' → [' + inner[j] + ']');
          if (await p.evaluate(() => document.getElementById('dlg').open && !!document.getElementById('dlg-save'))) { await p.evaluate(() => document.getElementById('dlg-save').click()); await check(r + ' → ' + act + ' → [' + inner[j] + '] → שמירה'); }
          if (await p.evaluate(() => document.getElementById('cfm').open)) { await p.evaluate(() => document.getElementById('cfm-y').click()); await check(r + ' → ' + act + ' → [' + inner[j] + '] → אישור'); }
        }
      }
      if (await p.evaluate(() => document.getElementById('cfm').open)) { await p.evaluate(() => document.getElementById('cfm-y').click()); await check(r + ' → ' + act + ' → אישור'); }
    }
  }
  console.log('נלחצו ' + clicks + ' כפתורים ב־' + ROUTES.length + ' מסכים. ממצאים: ' + found.length);
  const seen = new Set();
  found.forEach(f => { const k = f[1].slice(0, 80); if (seen.has(k)) return; seen.add(k); console.log('• ' + f[0] + '\n    ' + f[1].slice(0, 320)); });
  await b.close();
})();
