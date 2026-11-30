'use strict';
const Prog = {
  ui: {period:'week', ref:null, wk:null, chart:'12', from:null, to:null, report:''},
  range(){ const u = Prog.ui; if (u.period === 'week') { const ws = U.weekStart(u.ref); return [ws, U.addDays(ws, 6)]; } const d = U.d(u.ref); return [U.iso(new Date(d.getFullYear(), d.getMonth(), 1)), U.iso(new Date(d.getFullYear(), d.getMonth() + 1, 0))]; },
  acts(a, b){ return S.db.workouts.filter(w => w.date >= a && w.date <= b && (w.status === 'done' || w.status === 'partial')); },
  bar(n, t){ const pc = t ? Math.min(100, Math.round(n / t * 100)) : 0; return `<div class="bar" role="img" aria-label="${n} מתוך ${t}"><i style="width:${pc}%"></i></div>`; },
  chart(ms, a, b){
    // גרף משקל: נקודה לכל מדידה, ימים ללא מדידה נשארים ריקים; כל ערך מופיע גם בטבלה
    if (!ms.length) return '<p class="sub">אין מדידות בטווח זה.</p>';
    const W = 700, H = 230, pl = 46, pr = 16, pt = 22, pb = 34, days = Math.max(1, (U.d(b) - U.d(a)) / 864e5);
    const vs = ms.map(m => m.weight), lo = Math.min(...vs), hi = Math.max(...vs), pad = Math.max(0.5, (hi - lo) * 0.2), y0 = lo - pad, y1 = hi + pad;
    const X = d => pl + (U.d(d) - U.d(a)) / 864e5 / days * (W - pl - pr), Y = v => pt + (y1 - v) / (y1 - y0) * (H - pt - pb);
    const pts = ms.map(m => [X(m.date), Y(m.weight), m]);
    const ticks = [y0, (y0 + y1) / 2, y1];
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="גרף מדידות משקל. הערכים המלאים מופיעים בטבלה שמתחת." direction="ltr">
      ${ticks.map(v => `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" stroke-opacity=".18"/><text x="${pl - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="currentColor">${U.r1(v)}</text>`).join('')}
      <polyline fill="none" stroke="var(--pri)" stroke-width="2" points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}"/>
      ${pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="5" fill="var(--pri)" stroke="var(--card)" stroke-width="2"><title>${U.fmt(p[2].date)}: ${p[2].weight} ק״ג</title></circle>${pts.length <= 14 || i === 0 || i === pts.length - 1 ? `<text x="${p[0].toFixed(1)}" y="${(p[1] - 10).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">${p[2].weight}</text>` : ''}`).join('')}
      <text x="${pl}" y="${H - 10}" font-size="12" fill="currentColor">${U.fmtShort(a)}</text><text x="${W - pr}" y="${H - 10}" text-anchor="end" font-size="12" fill="currentColor">${U.fmtShort(b)}</text></svg>`;
  },
  weekReport(ws){
    const we = U.addDays(ws, 6), ms = S.db.meals.filter(m => m.date >= ws && m.date <= we), wk = S.db.workouts.filter(w => w.date >= ws && w.date <= we);
    const dn = x => x.status === 'done' || x.status === 'partial';
    const r = {mealsPlanned:ms.filter(m => m.wasPlanned).length, mealsPlannedDone:ms.filter(m => m.wasPlanned && dn(m)).length, mealsLogged:ms.filter(dn).length,
      actPlanned:wk.filter(w => w.wasPlanned).length, actPlannedDone:wk.filter(w => w.wasPlanned && dn(w)).length, actDone:wk.filter(dn), minutes:wk.filter(dn).reduce((s, w) => s + (w.doneMinutes || 0), 0),
      busy:U.range(ws, we).filter(d => S.db.dayModes[d] === 'busy'), habits:S.db.habits.filter(h => !h.archived).map(h => ({h, n:Habit.weekDone(h.id, ws)}))};
    r.empty = !ms.length && !wk.length && !r.habits.some(x => x.n);
    return r;
  },
  rows(a, b, inc){
    const out = [];
    if (inc.meals) S.db.meals.filter(m => m.date >= a && m.date <= b).forEach(m => { const t = Food.totals(m);
      out.push([m.date, 'ארוחה', L.meal[m.mealType] + ': ' + Food.title(m), L.status[m.status], (m.items || []).map(i => i.name + ' ' + (i.qty == null ? 'כמות לא ידועה' : i.qty + ' ' + i.unit)).join('; '), S.p().showCalories ? (t.kcal == null ? 'לא ידוע' : t.kcal + (t.complete ? '' : ' (חלקי)')) : '', m.note || '']); });
    if (inc.activity) S.db.workouts.filter(w => w.date >= a && w.date <= b).forEach(w => out.push([w.date, 'פעילות', w.name, L.status[w.status], (w.doneMinutes || 0) + ' דק׳ מתוך ' + (w.plannedMinutes || '?'), '', (w.effort ? 'מאמץ ' + w.effort + '/10. ' : '') + (w.note || '')]));
    if (inc.habits) S.db.habitLog.filter(l => l.date >= a && l.date <= b).forEach(l => { const h = S.get('habits', l.habitId); if (h) out.push([l.date, 'הרגל', h.name, L.status[l.status], '', '', l.time ? 'נדחה ל־' + l.time : '']); });
    if (inc.weight) S.db.measurements.filter(m => m.date >= a && m.date <= b).forEach(m => out.push([m.date, 'מדידה', 'משקל והיקפים', '', [m.weight != null ? 'משקל ' + m.weight + ' ק״ג' : '', m.waist != null ? 'מותניים ' + m.waist + ' ס״מ' : '', m.hips != null ? 'ירכיים ' + m.hips + ' ס״מ' : '', m.chest != null ? 'חזה ' + m.chest + ' ס״מ' : ''].filter(Boolean).join('; '), '', m.note || '']));
    if (inc.feeling) S.db.feelings.filter(f => f.date >= a && f.date <= b).forEach(f => out.push([f.date, 'תחושה', 'שינה, אנרגיה ורעב', '', `שינה ${f.sleep == null ? '—' : f.sleep} שעות; אנרגיה ${f.energy || '—'}; רעב ${f.hunger || '—'}`, '', f.note || '']));
    out.sort((x, y) => x[0].localeCompare(y[0]));
    return out;
  },
  inc(){ const f = document.getElementById('exp'); const g = k => !!(f.elements[k] && f.elements[k].checked); Prog.ui.from = f.elements.from.value; Prog.ui.to = f.elements.to.value; return {meals:g('meals'), activity:g('activity'), habits:g('habits'), weight:g('weight'), feeling:g('feeling')}; },
  reportHtml(a, b, inc){
    const rows = Prog.rows(a, b, inc);
    return `<h2>בקצב שלי — דוח לתקופה ${U.fmt(a)} – ${U.fmt(b)}</h2><p>הופק בתאריך ${U.fmt(U.today())}. ${rows.length} רשומות.</p>
      ${rows.length ? `<table><thead><tr><th>תאריך</th><th>סוג</th><th>פריט</th><th>מצב</th><th>פירוט</th>${S.p().showCalories ? '<th>קלוריות</th>' : ''}<th>הערה</th></tr></thead><tbody>${rows.map(r => `<tr><td>${U.fmt(r[0])}</td><td>${r[1]}</td><td>${U.esc(r[2])}</td><td>${r[3]}</td><td>${U.esc(r[4])}</td>${S.p().showCalories ? `<td>${r[5]}</td>` : ''}<td>${U.esc(r[6])}</td></tr>`).join('')}</tbody></table>` : '<p>אין רשומות בטווח ובמדדים שנבחרו.</p>'}`;
  }
};
Act.progPeriod = d => { Prog.ui.period = d.p; App.render(); };
Act.progNav = d => { const u = Prog.ui; if (d.n === '0') u.ref = U.today(); else if (u.period === 'week') u.ref = U.addDays(u.ref, 7 * +d.n); else { const x = U.d(u.ref); u.ref = U.iso(new Date(x.getFullYear(), x.getMonth() + +d.n, 1)); } App.render(); };
Act.wkNav = d => { Prog.ui.wk = d.n === '0' ? U.weekStart(U.today()) : U.addDays(Prog.ui.wk, 7 * +d.n); App.render(); };
Act.chartRange = (d, el) => { Prog.ui.chart = el.value; App.render(); };
Act.measureForm = d => {
  const ex = d.id ? S.get('measurements', d.id) : null, m = ex ? U.clone(ex) : {id:U.uid(), date:U.today(), weight:null, waist:null, hips:null, chest:null, note:''}, v = x => x == null ? '' : x;
  UI.modal({title: ex ? 'תיקון מדידה' : 'מדידה חדשה', body:`<label for="md">תאריך</label><input id="md" type="date" name="date" value="${m.date}">
    <div class="grid g2"><div><label for="mw">משקל (ק״ג)</label><input id="mw" name="weight" inputmode="decimal" value="${v(m.weight)}"></div><div><label for="m1">היקף מותניים (ס״מ)</label><input id="m1" name="waist" inputmode="decimal" value="${v(m.waist)}"></div>
    <div><label for="m2">היקף ירכיים (ס״מ)</label><input id="m2" name="hips" inputmode="decimal" value="${v(m.hips)}"></div><div><label for="m3">היקף חזה (ס״מ)</label><input id="m3" name="chest" inputmode="decimal" value="${v(m.chest)}"></div></div>
    <label for="mn">הערה</label><input id="mn" name="note" value="${U.esc(m.note || '')}"><p class="hint">כל השדות לבחירה. אפשר למלא רק חלק מהם.</p>`,
    onSave(f){ Object.assign(m, {date:UI.val(f, 'date'), weight:U.num(UI.val(f, 'weight')), waist:U.num(UI.val(f, 'waist')), hips:U.num(UI.val(f, 'hips')), chest:U.num(UI.val(f, 'chest')), note:UI.val(f, 'note')});
      if (!m.date) { UI.toast('יש לבחור תאריך.'); return false; } if (m.weight == null && m.waist == null && m.hips == null && m.chest == null) { UI.toast('יש להזין ערך אחד לפחות.'); return false; }
      if (m.weight != null && (m.weight < 20 || m.weight > 400)) { UI.toast('ערך המשקל אינו נראה תקין. כדאי לבדוק את ההקלדה.'); return false; }
      const prev = ex ? U.clone(ex) : null; S.upsert('measurements', m); UI.toast('המדידה נשמרה.', {undo(){ if (prev) S.upsert('measurements', prev); else S.remove('measurements', m.id); }}); }});
};
Act.measureDel = d => { const m = S.get('measurements', d.id); UI.confirm('למחוק את המדידה מתאריך ' + U.fmt(m.date) + '?', () => { S.trash('measurements', d.id); UI.toast('המדידה הועברה לסל המחזור.', {undo(){ S.upsert('measurements', m); }}); }, {yes:'מחיקה', danger:true}); };
Act.weekNote = () => { S.db.weeklyNotes[Prog.ui.wk] = document.getElementById('wk-note').value; S.save(); UI.toast('ההערה לשבוע הבא נשמרה.'); };
Act.copyDoneActs = () => { const ws = Prog.ui.wk, r = Prog.weekReport(ws); Week.applyPlan('העתקת הפעילויות שבוצעו לשבוע הבא — תצוגה מקדימה', U.range(ws, U.addDays(ws, 6)).map(d => ({date:U.addDays(d, 7), meals:[], workouts:r.actDone.filter(w => w.date === d)}))); };
Act.expCsv = () => { const inc = Prog.inc(), u = Prog.ui; if (!u.from || !u.to || u.from > u.to) { UI.toast('יש לבחור טווח תאריכים תקין.'); return; }
  const q = s => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
  const rows = Prog.rows(u.from, u.to, inc), head = ['תאריך','יום','סוג','פריט','מצב','פירוט'].concat(S.p().showCalories ? ['קלוריות'] : [], ['הערה']);
  const csv = '﻿' + [head.map(q).join(',')].concat(rows.map(r => [U.fmt(r[0]), U.dayName(r[0]), r[1], r[2], r[3], r[4]].concat(S.p().showCalories ? [r[5]] : [], [r[6]]).map(q).join(','))).join('\r\n');
  Prog.lastCsv = csv; U.download('bekitzbi-report-' + u.from + '_' + u.to + '.csv', csv, 'text/csv;charset=utf-8'); UI.toast('קובץ ה־CSV נוצר (' + rows.length + ' רשומות).'); };
Act.expPreview = () => { const inc = Prog.inc(), u = Prog.ui; if (!u.from || !u.to || u.from > u.to) { UI.toast('יש לבחור טווח תאריכים תקין.'); return; } u.report = Prog.reportHtml(u.from, u.to, inc); u.inc = inc; App.render(); };
Act.expPrint = () => { document.getElementById('print-area').innerHTML = Prog.ui.report; window.print(); };

Views.progress = sub => {
  const p = S.p(), u = Prog.ui, t = U.today(); sub = sub || 'summary';
  if (!u.ref) u.ref = t; if (!u.wk) u.wk = U.weekStart(t); if (!u.from) { u.from = U.addDays(t, -29); u.to = t; }
  const showW = p.showWeight;
  if (sub === 'measures' && !showW) sub = 'summary';
  if (sub === 'weekly') { location.hash = '#weekly'; return ''; }
  let h = `<h1>📈 התקדמות</h1><nav class="pins" aria-label="סיכומים והחלטות"><a class="btn pri" href="#weekly">📊 סיכום שבוע</a><a class="btn" href="#decisions">🧪 מה ניסיתי</a><a class="btn" href="#ideas">💡 תיבת רעיונות</a><a class="btn" href="#search">🔎 חיפוש ביומן</a><a class="btn" href="#assistant">🧠 עוזר מקומי</a><a class="btn" href="#work">🤝 עבודה משותפת</a></nav>
    ${UI.tabs('progress', sub, [['summary','סיכום']].concat(showW ? [['measures','משקל והיקפים']] : [], [['feeling','תחושה כללית'],['export','יצוא והדפסה']]))}`;
  if (sub === 'summary') {
    const [a, b] = Prog.range(), acts = Prog.acts(a, b), mins = acts.reduce((s, w) => s + (w.doneMinutes || 0), 0), byType = {};
    acts.forEach(w => { const k = L.atype[w.type] || 'אחר'; (byType[k] = byType[k] || {n:0, m:0, names:{}}); byType[k].n++; byType[k].m += w.doneMinutes || 0; byType[k].names[w.name] = 1; });
    const weeks = u.period === 'week' ? 1 : Math.round(((U.d(b) - U.d(a)) / 864e5 + 1) / 7 * 10) / 10;
    const hs = S.db.habits.filter(x => !x.archived).map(x => ({h:x, n:S.db.habitLog.filter(l => l.habitId === x.id && l.status === 'done' && l.date >= a && l.date <= b).length, t:Math.round(x.weeklyTarget * weeks)}));
    const ml = S.db.meals.filter(m => m.date >= a && m.date <= b && (m.status === 'done' || m.status === 'partial')).length;
    const ms = S.db.measurements.filter(m => m.weight != null && m.date >= a && m.date <= b).sort((x, y) => x.date.localeCompare(y.date));
    h += `<div class="card"><div class="row between"><div class="seg"><button aria-pressed="${u.period === 'week'}" data-act="progPeriod" data-p="week">לפי שבוע</button><button aria-pressed="${u.period === 'month'}" data-act="progPeriod" data-p="month">לפי חודש</button></div>
      <div class="row"><button class="sm ghost" data-act="progNav" data-n="-1">→ הקודם</button><button class="sm ghost" data-act="progNav" data-n="0">הנוכחי</button><button class="sm ghost" data-act="progNav" data-n="1">הבא ←</button></div></div><h2>${U.fmt(a)} – ${U.fmt(b)}</h2></div>
      ${p.manage.activity ? `<div class="card"><h2>🚶 פעילות</h2>${acts.length ? `<p><strong>${acts.length}</strong> פעילויות · <strong>${U.r1(mins)}</strong> דקות שבוצעו</p>
        <div class="tw"><table><thead><tr><th>סוג</th><th>מספר פעילויות</th><th>דקות</th><th>פעילויות בולטות</th></tr></thead><tbody>${Object.keys(byType).sort((x, y) => byType[y].m - byType[x].m).map(k => `<tr><td>${k}</td><td>${byType[k].n}</td><td>${U.r1(byType[k].m)}</td><td>${U.esc(Object.keys(byType[k].names).join(', '))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="sub">לא תועדה פעילות בתקופה זו.</p>'}</div>` : ''}
      ${p.manage.habits ? `<div class="card"><h2>✅ הרגלים</h2>${hs.map(x => `<div class="item"><div class="row between"><span class="t">${U.esc(x.h.name)}</span><span>הושלם ${x.n} פעמים מתוך יעד של ${x.t}</span></div>${Prog.bar(x.n, x.t)}</div>`).join('') || '<p class="sub">לא הוגדרו הרגלים.</p>'}</div>` : ''}
      ${p.manage.meals ? `<div class="card"><h2>🥗 ארוחות</h2><p>${ml ? `תועדו ${ml} ארוחות בתקופה זו.` : 'לא תועדו ארוחות בתקופה זו.'}</p></div>` : ''}
      ${showW ? `<div class="card"><h2>⚖️ משקל</h2>${ms.length ? `<p>${ms.length} מדידות בתקופה. ראשונה: ${ms[0].weight} ק״ג (${U.fmt(ms[0].date)})${ms.length > 1 ? ` · אחרונה: ${ms[ms.length - 1].weight} ק״ג (${U.fmt(ms[ms.length - 1].date)}) · הפרש: ${U.r1(ms[ms.length - 1].weight - ms[0].weight)} ק״ג` : ''}</p>` : '<p class="sub">אין מדידות משקל בתקופה זו.</p>'}<a class="btn sm" href="#progress/measures">לכל המדידות</a></div>` : ''}`;
  } else if (sub === 'measures') {
    const n = +u.chart, a = U.addDays(t, -7 * n + 1), all = S.db.measurements.slice().sort((x, y) => y.date.localeCompare(x.date));
    const ms = all.filter(m => m.weight != null && m.date >= a && m.date <= t).reverse();
    const by = u.period === 'month' ? (d => d.slice(0, 7)) : (d => U.weekStart(d)), grp = {};
    ms.forEach(m => { (grp[by(m.date)] = grp[by(m.date)] || []).push(m.weight); });
    const keys = []; if (u.period === 'month') { for (let d = U.d(a); U.iso(d).slice(0, 7) <= t.slice(0, 7); d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) keys.push(U.iso(d).slice(0, 7)); } else for (let d = U.weekStart(a); d <= t; d = U.addDays(d, 7)) keys.push(d);
    h += `<div class="card"><div class="row between"><h2>משקל</h2><div class="row"><button class="pri" data-act="measureForm">+ מדידה חדשה</button><button data-act="importPick">יבוא מקובץ CSV…</button><input type="file" id="imp-file" accept=".csv,text/csv,.txt" hidden data-chg="importFile"><select aria-label="טווח הגרף" data-chg="chartRange" style="width:auto">${opt(['4','12','26','52'], u.chart, {'4':'4 שבועות אחרונים','12':'12 שבועות אחרונים','26':'חצי שנה','52':'שנה'})}</select></div></div>
      ${Prog.chart(ms, a, t)}
      <div class="row"><strong>מגמה:</strong><div class="seg"><button class="sm" aria-pressed="${u.period !== 'month'}" data-act="progPeriod" data-p="week">לפי שבוע</button><button class="sm" aria-pressed="${u.period === 'month'}" data-act="progPeriod" data-p="month">לפי חודש</button></div></div>
      <div class="tw"><table><thead><tr><th>${u.period === 'month' ? 'חודש' : 'שבוע שמתחיל ב־'}</th><th>מספר מדידות</th><th>ממוצע (ק״ג)</th></tr></thead><tbody>${keys.map(k => { const g = grp[k]; return `<tr><td>${u.period === 'month' ? k.slice(5) + '/' + k.slice(0, 4) : U.fmt(k)}</td><td>${g ? g.length : 0}</td><td>${g ? U.r1(g.reduce((s, x) => s + x, 0) / g.length) : '— אין מדידה'}</td></tr>`; }).join('')}</tbody></table></div></div>
      <div class="card"><h2>כל המדידות</h2><div class="tw"><table><thead><tr><th>תאריך</th><th>משקל</th><th>מותניים</th><th>ירכיים</th><th>חזה</th><th>הערה</th><th>פעולות</th></tr></thead><tbody>
      ${all.map(m => `<tr><td>${U.fmt(m.date)}</td><td>${m.weight == null ? '—' : m.weight + ' ק״ג'}</td><td>${m.waist == null ? '—' : m.waist + ' ס״מ'}</td><td>${m.hips == null ? '—' : m.hips + ' ס״מ'}</td><td>${m.chest == null ? '—' : m.chest + ' ס״מ'}</td><td>${U.esc(m.note || '')}${m.flag ? ' <span class="unk">🚩 לבדיקה</span>' : ''}<div class="hint">מקור: ${{file:'יבוא מקובץ', device:'ייבוא ממכשיר'}[m.source] || 'הזנה ידנית'}</div></td>
        <td><button class="sm ghost" data-act="measureForm" data-id="${m.id}">תיקון</button> <button class="sm ghost" data-act="flagItem" data-coll="measurements" data-id="${m.id}">${m.flag ? 'הסרת סימון' : 'סימון כחשודה'}</button> <button class="sm ghost" data-act="measureDel" data-id="${m.id}">מחיקה</button></td></tr>`).join('') || '<tr><td colspan="7">אין עדיין מדידות.</td></tr>'}</tbody></table></div></div>`;
  } else if (sub === 'feeling') {
    const fs = S.db.feelings.slice().sort((x, y) => y.date.localeCompare(x.date)).slice(0, 30);
    const actDay = d => Prog.acts(d, d).reduce((s, w) => s + (w.doneMinutes || 0), 0);
    const avg = arr => arr.length ? U.r1(arr.reduce((s, x) => s + x, 0) / arr.length) : null;
    const withA = fs.filter(f => f.energy && actDay(f.date) > 0).map(f => f.energy), noA = fs.filter(f => f.energy && !actDay(f.date)).map(f => f.energy);
    const obs = [];
    if (withA.length >= 2 && noA.length >= 2) obs.push(`בימים שבהם תועדה פעילות, האנרגיה שתועדה הייתה בממוצע ${avg(withA)} (${withA.length} ימים). בימים ללא פעילות מתועדת: ${avg(noA)} (${noA.length} ימים).`);
    const sl = fs.filter(f => f.sleep != null && f.hunger); const lo = sl.filter(f => f.sleep < 7).map(f => f.hunger), hi = sl.filter(f => f.sleep >= 7).map(f => f.hunger);
    if (lo.length >= 2 && hi.length >= 2) obs.push(`בימים עם פחות מ־7 שעות שינה, הרעב שתועד היה בממוצע ${avg(lo)}. בימים עם 7 שעות ומעלה: ${avg(hi)}.`);
    h += `<div class="card"><div class="row between"><h2>תחושה כללית</h2><button class="pri" data-act="feelForm">+ תיעוד</button></div>
      <div class="tw"><table><thead><tr><th>תאריך</th><th>שינה (שעות)</th><th>אנרגיה</th><th>רעב</th><th>דקות פעילות</th><th>מצב היום</th><th>הערה</th><th></th></tr></thead><tbody>
      ${fs.map(f => `<tr><td>${U.fmt(f.date)}</td><td>${f.sleep == null ? '—' : f.sleep}</td><td>${f.energy || '—'}</td><td>${f.hunger || '—'}</td><td>${actDay(f.date) || '—'}</td><td>${L.mode[S.dayMode(f.date)]}</td><td>${U.esc(f.note || '')}</td><td><button class="sm ghost" data-act="feelForm" data-date="${f.date}">עריכה</button></td></tr>`).join('') || '<tr><td colspan="8">אין עדיין תיעוד.</td></tr>'}</tbody></table></div></div>
      <div class="card"><h2>תצפיות מהיומן</h2>${obs.length ? '<ul>' + obs.map(o => `<li>${o}</li>`).join('') + '</ul>' : '<p class="sub">כשיצטבר תיעוד של כמה ימים, יוצגו כאן תצפיות.</p>'}<p class="hint">אלה תצפיות מתוך היומן בלבד. הן אינן מצביעות על סיבה ותוצאה ואינן המלצה.</p></div>`;
  } else if (sub === 'weekly') {
    const ws = u.wk, r = Prog.weekReport(ws);
    const fb = [];
    if (r.empty) fb.push('בשבוע זה לא נרשם תיעוד. אפשר להמשיך מכאן, גם ברישום אחד.');
    else { if (p.manage.activity) fb.push(r.actPlanned ? `השבוע תכננת ${r.actPlanned} פעילויות וביצעת ${r.actPlannedDone}.` + (r.actDone.length ? ' אפשר להעתיק לשבוע הבא את הפעילויות שהתאימו לך.' : '') : (r.actDone.length ? `השבוע תועדו ${r.actDone.length} פעילויות, בלי תכנון מראש.` : 'השבוע לא תוכננה ולא תועדה פעילות.'));
      if (p.manage.meals) fb.push(r.mealsPlanned ? `תכננת ${r.mealsPlanned} ארוחות, ומתוכן ${r.mealsPlannedDone} סומנו כבוצעו. בסך הכול תועדו ${r.mealsLogged} ארוחות.` : `תועדו ${r.mealsLogged} ארוחות.`); }
    h += `<div class="card"><div class="row between"><h2>דוח שבועי: ${U.fmt(ws)} – ${U.fmt(U.addDays(ws, 6))}</h2><div class="row"><button class="sm ghost" data-act="wkNav" data-n="-1">→ שבוע קודם</button><button class="sm ghost" data-act="wkNav" data-n="0">השבוע</button><button class="sm ghost" data-act="wkNav" data-n="1">שבוע הבא ←</button></div></div>
      ${fb.map(x => `<p>${x}</p>`).join('')}
      <div class="tw"><table><thead><tr><th>תחום</th><th>תוכנן</th><th>בוצע מתוך המתוכנן</th><th>בוצע בסך הכול</th></tr></thead><tbody>
      ${p.manage.meals ? `<tr><td>ארוחות</td><td>${r.mealsPlanned}</td><td>${r.mealsPlannedDone}</td><td>${r.mealsLogged}</td></tr>` : ''}${p.manage.activity ? `<tr><td>פעילויות</td><td>${r.actPlanned}</td><td>${r.actPlannedDone}</td><td>${r.actDone.length} (${U.r1(r.minutes)} דק׳)</td></tr>` : ''}</tbody></table></div>
      ${p.manage.habits && r.habits.length ? `<h3>הרגלים</h3>${r.habits.map(x => `<div class="item"><div class="row between"><span>${U.esc(x.h.name)}</span><span>${x.n} מתוך ${x.h.weeklyTarget}</span></div>${Prog.bar(x.n, x.h.weeklyTarget)}</div>`).join('')}` : ''}
      <h3>ימים עמוסים</h3><p>${r.busy.length ? r.busy.map(U.fmtLong).join(' · ') : 'לא סומנו ימים עמוסים בשבוע זה.'}</p>
      ${r.actDone.length ? `<button data-act="copyDoneActs">העתקת הפעילויות שבוצעו לשבוע הבא</button>` : ''}
      <label for="wk-note">מה ארצה לשנות בשבוע הבא?</label><textarea id="wk-note" rows="3">${U.esc(S.db.weeklyNotes[ws] || '')}</textarea><p><button class="pri" data-act="weekNote">שמירת ההערה</button></p></div>`;
  } else if (sub === 'export') {
    const ck = (k, lbl, on) => `<label class="chk"><input type="checkbox" name="${k}"${(u.inc ? u.inc[k] : on) ? ' checked' : ''}> ${lbl}</label>`;
    h += `<div class="card no-print"><h2>יצוא דוח</h2><form id="exp" onsubmit="return false"><div class="grid g2"><div><label for="ef">מתאריך</label><input id="ef" type="date" name="from" value="${u.from}"></div><div><label for="et">עד תאריך</label><input id="et" type="date" name="to" value="${u.to}"></div></div>
      <fieldset><legend>אילו מדדים לכלול?</legend>${ck('meals', 'ארוחות', true)}${ck('activity', 'פעילות', true)}${ck('habits', 'הרגלים', true)}${showW ? ck('weight', 'משקל והיקפים', false) : ''}${ck('feeling', 'תחושה כללית', false)}</fieldset>
      <div class="row"><button type="button" class="pri" data-act="expCsv">יצוא לקובץ CSV</button><button type="button" data-act="expPreview">תצוגה נקייה להדפסה</button></div></form></div>
      ${u.report ? `<div class="card"><div class="row no-print"><button class="pri" data-act="expPrint">🖨 הדפסה</button></div><div class="tw">${u.report}</div></div>` : ''}`;
  }
  return h;
};
