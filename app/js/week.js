'use strict';
const Week = {
  ws: null, sel: null,
  detail(){ const d = Week.sel && Week.sel >= Week.ws && Week.sel <= U.addDays(Week.ws, 6) ? Week.sel : (U.today() >= Week.ws && U.today() <= U.addDays(Week.ws, 6) ? U.today() : Week.ws), it = Week.dayItems(d);
    return `<aside class="daydetail card" aria-label="פרטי היום"><h2>${U.fmtLong(d)}</h2><p class="hint">${L.mode[S.dayMode(d)]}</p>${it.meals.map(Food.mealRow).join('')}${it.workouts.map(Actv.row).join('')}${!it.meals.length && !it.workouts.length ? '<div class="empty"><p>אין פריטים ביום זה.</p></div>' : ''}<div class="row"><button class="pri" data-act="planMeal" data-date="${d}">+ ארוחה</button><button data-act="workoutForm" data-date="${d}" data-status="${d < U.today() ? 'done' : 'planned'}">+ פעילות</button></div></aside>`; },
  cloneMeal(m, date){ const n = U.clone(m); n.id = U.uid(); n.date = date; n.status = 'planned'; n.createdAt = Date.now(); delete n.demo; delete n.retro; delete n.note;
    n.items = Food.buildItems((m.items || []).map(i => ({name:i.name, qty:i.qty, unit:i.unit}))); return n; },
  cloneWorkout(w, date){ const n = U.clone(w); n.id = U.uid(); n.date = date; n.status = 'planned'; n.doneMinutes = 0; delete n.effort; delete n.note; delete n.stepsDone; delete n.demo; return n; },
  planned(date){ return {meals:S.db.meals.filter(m => m.date === date && m.status === 'planned'), workouts:S.db.workouts.filter(w => w.date === date && w.status === 'planned')}; },
  // תצוגה מקדימה לפני החלה: entries = [{date, meals, workouts}]
  applyPlan(title, entries, opts){
    opts = opts || {};
    entries = entries.filter(e => e.meals.length || e.workouts.length);
    if (!entries.length) { UI.toast('אין פריטים להעתקה.'); return; }
    const anyExisting = entries.some(e => { const p = Week.planned(e.date); return p.meals.length || p.workouts.length; });
    UI.modal({title, saveLabel:'אישור והחלה',
      body:`<p class="sub">תצוגה מקדימה: כך ישתנה התכנון בתאריכים שנבחרו. רישומים שכבר בוצעו אינם משתנים.${opts.note ? ' ' + U.esc(opts.note) + '.' : ''}</p><div class="tw"><table><thead><tr><th>תאריך</th><th>תכנון קיים</th><th>יתווסף</th></tr></thead><tbody>
        ${entries.map(e => { const p = Week.planned(e.date); return `<tr><td>${U.fmtLong(e.date)}</td><td>${p.meals.map(m => U.esc(L.meal[m.mealType] + ': ' + Food.title(m))).concat(p.workouts.map(w => U.esc('פעילות: ' + w.name))).join('<br>') || 'אין'}</td>
          <td>${e.meals.map(m => U.esc(L.meal[m.mealType] + ': ' + Food.title(m))).concat(e.workouts.map(w => U.esc('פעילות: ' + w.name))).join('<br>')}</td></tr>`; }).join('')}</tbody></table></div>
        ${anyExisting ? `<fieldset><legend>יש כבר תכנון בחלק מהתאריכים</legend><label class="chk"><input type="radio" name="how" value="add" checked> להוסיף לתכנון הקיים</label><label class="chk"><input type="radio" name="how" value="replace"> להחליף את התכנון הקיים בתאריכים אלה (פריטים נעולים 🔒 יישמרו)</label></fieldset>` : ''}
        ${entries.some(e => e.workouts.some(w => Week.conflict(e.date, w.time, w.plannedMinutes))) ? '<p class="note">⚠ חלק מהפעילויות חופפות להתחייבות קבועה שהזנת. אפשר לשנות שעה אחרי השמירה.</p>' : ''}`,
      onSave(f){
        const snapM = U.clone(S.db.meals), snapW = U.clone(S.db.workouts), rep = f.elements.how && f.elements.how.value === 'replace';
        entries.forEach(e => {
          if (rep) { S.db.meals = S.db.meals.filter(m => !(m.date === e.date && m.status === 'planned' && !m.locked)); S.db.workouts = S.db.workouts.filter(w => !(w.date === e.date && w.status === 'planned' && !w.locked)); }
          e.meals.forEach(m => S.db.meals.push(Week.cloneMeal(m, e.date))); e.workouts.forEach(w => S.db.workouts.push(Week.cloneWorkout(w, e.date)));
        });
        S.save(); S.log(title.replace(' — תצוגה מקדימה', '') + ': עודכן התכנון ל־' + entries.length + ' ימים'); Fun.did('plan');
        UI.toast('התכנון עודכן' + (entries.length ? ' — ' + entries.map(e => U.dayName(e.date) + ' ' + U.fmtShort(e.date)).join(', ') : '') + '.', {undo(){ S.db.meals = snapM; S.db.workouts = snapW; S.save(); }});
      }});
  },
  conflict(date, time, minutes){ if (!time) return null; const dw = U.dow(date), m = t => +t.slice(0, 2) * 60 + +t.slice(3), s = m(time), e = s + (minutes || 20);
    return (S.db.commitments || []).find(c => c.days.includes(dw) && m(c.from) < e && m(c.to) > s) || null; },
  dayItems(date){ return {date, meals:S.db.meals.filter(m => m.date === date), workouts:S.db.workouts.filter(w => w.date === date)}; },
  view(){
    if (!Week.ws) Week.ws = U.weekStart(U.today());
    const ws = Week.ws, t = U.today(), days = U.range(ws, U.addDays(ws, 6));
    return `<div class="card"><div class="row between"><h2>לוח שבועי: ${U.fmt(ws)} – ${U.fmt(U.addDays(ws, 6))}</h2><div class="row"><button class="sm ghost" data-act="weekNav" data-n="-7">→ שבוע קודם</button><button class="sm ghost" data-act="weekNav" data-n="0">השבוע</button><button class="sm ghost" data-act="weekNav" data-n="7">שבוע הבא ←</button></div></div>
      <details class="weektools"><summary class="btn sm">פעולות על השבוע: שכפול, תבניות, פריט גמיש…</summary><div class="row"><button class="sm" data-act="weekDup">שכפול השבוע לשבוע הבא</button><button class="sm" data-act="weekSaveTpl">שמירת השבוע כתבנית</button><button class="sm" data-act="weekApplyTpl">החלת תבנית שבוע…</button><a class="btn sm" href="#food/shop">רשימת קניות</a>
      <button class="sm" data-act="weekRangeTpl">אירוע זמני / תכנון מתחלף…</button><button class="sm" data-act="flexAdd">+ פריט גמיש לשבוע</button><button class="sm" data-act="commitForm">התחייבויות קבועות (${(S.db.commitments || []).length})</button><button class="sm" data-act="icsExport">יצוא ליומן חיצוני</button></div>
      <p class="hint">לחיצה על פריט פותחת אפשרויות: שינוי יום או שעה, העתקה, נעילה, עריכה ומחיקה. במחשב אפשר גם לגרור פריט ליום אחר.</p></details>
      ${S.db.workouts.filter(w => w.flex && w.flexWeek === ws).length ? `<div class="memo">🔀 <strong>פריטים גמישים השבוע:</strong> ${S.db.workouts.filter(w => w.flex && w.flexWeek === ws).map(w => `${U.esc(w.name)} <button class="sm" data-act="flexPlace" data-id="${w.id}">קביעת יום</button>`).join(' · ')}</div>` : ''}</div>
      <div class="weekwrap">
      <div class="week">${days.map(d => { const it = Week.dayItems(d);
        it.meals.sort((a, b) => (a.time || '').localeCompare(b.time || '')); it.workouts.sort((a, b) => (a.time || '').localeCompare(b.time || ''));
        return `<section class="day${d === t ? ' today' : ''}${d === Week.sel ? ' sel' : ''}" data-drop="${d}" aria-label="${U.fmtLong(d)}"><h3><button class="link" data-act="weekSel" data-date="${d}">${U.dayName(d)} ${U.fmtShort(d)}${d === t ? ' · היום' : ''}</button></h3><div class="hint">${L.mode[S.dayMode(d)]}</div>
          ${it.meals.map(m => `<button class="pl" draggable="true" data-drag="meals:${m.id}" data-act="itemMenu" data-coll="meals" data-id="${m.id}">${m.locked ? '🔒 ' : ''}🍽 ${L.meal[m.mealType].replace('ארוחת ', '')}: ${U.esc(Food.title(m).slice(0, 40))}<br>${badge(m.status)}</button>`).join('')}
          ${it.workouts.map(w => { const cf = Week.conflict(d, w.time, w.plannedMinutes); return `<button class="pl${w.type === 'rest' ? ' rest' : ''}" draggable="true" data-drag="workouts:${w.id}" data-act="itemMenu" data-coll="workouts" data-id="${w.id}">${w.locked ? '🔒 ' : ''}${w.type === 'rest' ? '🛌' : '🚶'} <bdi>${w.time || ''}</bdi> ${U.esc(w.name)}<br>${badge(w.status)}${cf ? `<br><span class="unk">⚠ חופף ל„${U.esc(cf.title)}”</span>` : ''}</button>`; }).join('')}
          <div class="row" style="margin-top:6px"><button class="sm" data-act="planMeal" data-date="${d}">+ ארוחה</button><button class="sm" data-act="workoutForm" data-date="${d}" data-status="${d < t ? 'done' : 'planned'}">+ פעילות</button>${it.meals.length || it.workouts.length ? `<button class="sm ghost" data-act="dayCopy" data-date="${d}">העתקת היום</button>` : ''}</div></section>`; }).join('')}</div>${Week.detail()}</div>`;
  }
};
Act.weekNav = d => { Week.ws = d.n === '0' ? U.weekStart(U.today()) : U.addDays(Week.ws, +d.n); App.render(); };
Act.planMeal = d => {
  const past = d.date < U.today(), tp = S.db.templates.filter(t => !t.archived), rc = S.db.recipes.filter(r => !r.archived);
  UI.modal({title:'הוספת ארוחה ל' + U.fmtLong(d.date), body:`<h3>מתבנית</h3><div class="row">${tp.map(t => `<button type="button" class="sm" data-act="planTpl" data-id="${t.id}" data-date="${d.date}">📋 ${U.esc(t.name)}</button>`).join('') || '<span class="hint">אין תבניות</span>'}</div>
    <h3>ממתכון</h3><div class="row">${rc.map(r => `<button type="button" class="sm" data-act="recipePlan" data-id="${r.id}" data-date="${d.date}">🍲 ${U.esc(r.name)}</button>`).join('')}</div>
    <h3>ארוחה אחרת</h3><button type="button" class="sm pri" data-act="mealForm" data-date="${d.date}" data-status="${past ? 'done' : 'planned'}"${past ? ' data-retro="1"' : ''}>רישום חופשי או לפי רכיבים</button>`});
};
Act.planTpl = d => { const t = S.get('templates', d.id), m = Food.fromTemplate(t, d.date, d.date < U.today() ? 'done' : 'planned'); S.upsert('meals', m); UI.close(); App.render(); UI.toast('„' + t.name + '” נוספה ל' + U.fmtLong(d.date) + '.', {undo(){ S.remove('meals', m.id); }}); };
Act.itemMenu = d => {
  const x = S.get(d.coll, d.id), isMeal = d.coll === 'meals', name = isMeal ? L.meal[x.mealType] + ' — ' + Food.title(x) : x.name;
  UI.modal({title:name.slice(0, 60), saveLabel:'שמירת יום ושעה',
    body:`<p>${badge(x.status)}</p><div class="grid g2"><div><label for="im-d">תאריך</label><input id="im-d" type="date" name="date" value="${x.date}"></div><div><label for="im-t">שעה</label><input id="im-t" type="time" name="time" value="${x.time || ''}"></div></div>
      <p class="hint">לשינוי יום או שעה: לעדכן את השדות וללחוץ „שמירת יום ושעה”. להעתקה: לבחור תאריך וללחוץ „העתקה לתאריך שנבחר”.</p>`,
    footer:`<button type="button" data-act="itemCopy" data-coll="${d.coll}" data-id="${d.id}">העתקה לתאריך שנבחר</button><button type="button" data-act="itemLock" data-coll="${d.coll}" data-id="${d.id}">${x.locked ? '🔓 ביטול נעילה' : '🔒 נעילה'}</button><button type="button" class="ghost" data-act="${isMeal ? 'mealForm' : 'workoutForm'}" data-id="${d.id}">עריכת פרטים</button><button type="button" class="danger" data-act="${isMeal ? 'mealDel' : 'workoutDel'}" data-id="${d.id}">מחיקה</button>`,
    onSave(f){ const date = UI.val(f, 'date'); if (!date) return false; const prev = U.clone(x); if (prev.date !== date || prev.time !== UI.val(f, 'time')) x.moved = (x.moved || 0) + 1; x.date = date; x.time = UI.val(f, 'time'); if (x.flex) { x.flex = false; } S.save();
      const cf = !isMeal && Week.conflict(x.date, x.time, x.plannedMinutes); if (cf) setTimeout(() => UI.toast('⚠ שימו לב: הפעילות חופפת ל„' + cf.title + '”.'), 300); UI.toast('הפריט הועבר ל' + U.fmtLong(date) + (x.time ? ' בשעה ' + x.time : '') + '.', {undo(){ S.upsert(d.coll, prev); }}); }});
};
Act.moveItem = Act.itemMenu;
Act.itemCopy = d => { const f = UI.cur.form, date = UI.val(f, 'date'), x = S.get(d.coll, d.id); if (!date) return;
  const n = d.coll === 'meals' ? Week.cloneMeal(x, date) : Week.cloneWorkout(x, date); n.time = UI.val(f, 'time') || x.time; S.upsert(d.coll, n); UI.close(); App.render(); UI.toast('הפריט הועתק ל' + U.fmtLong(date) + '.', {undo(){ S.remove(d.coll, n.id); }}); };
Act.dayCopy = d => UI.modal({title:'העתקת ' + U.fmtLong(d.date), saveLabel:'המשך לתצוגה מקדימה', body:`<label for="dc">לאיזה תאריך להעתיק את כל היום?</label><input id="dc" type="date" name="date" value="${U.addDays(d.date, 1)}">`,
  onSave(f){ const to = UI.val(f, 'date'); if (!to || to === d.date) { UI.toast('יש לבחור תאריך אחר.'); return false; } const it = Week.dayItems(d.date); setTimeout(() => Week.applyPlan('העתקת יום — תצוגה מקדימה', [{date:to, meals:it.meals, workouts:it.workouts}]), 0); }});
Act.weekDup = () => Week.applyPlan('שכפול השבוע לשבוע הבא — תצוגה מקדימה', U.range(Week.ws, U.addDays(Week.ws, 6)).map(d => { const it = Week.dayItems(d); return {date:U.addDays(d, 7), meals:it.meals, workouts:it.workouts}; }));
Act.weekSaveTpl = () => {
  const days = U.range(Week.ws, U.addDays(Week.ws, 6)).map(d => { const it = Week.dayItems(d); return {meals:U.clone(it.meals), workouts:U.clone(it.workouts)}; });
  const n = days.reduce((s, x) => s + x.meals.length + x.workouts.length, 0);
  if (!n) { UI.toast('אין פריטים בשבוע זה לשמירה כתבנית.'); return; }
  UI.modal({title:'שמירת השבוע כתבנית', body:`<label for="wn0">שם התבנית</label><input id="wn0" name="name" placeholder="לדוגמה: שבוע רגיל, שבוע עמוס"><p class="hint">התבנית תכלול ${n} פריטים.</p>`,
    onSave(f){ const name = UI.val(f, 'name'); if (!name) { UI.toast('יש לתת שם לתבנית.'); return false; } S.upsert('weekTemplates', {id:U.uid(), name, days}); UI.toast('תבנית השבוע נשמרה.'); }});
};
Act.weekApplyTpl = () => {
  const ts = S.db.weekTemplates; if (!ts.length) { UI.toast('אין עדיין תבניות שבוע. אפשר לשמור שבוע קיים כתבנית.'); return; }
  UI.modal({title:'החלת תבנית שבוע', saveLabel:'המשך לתצוגה מקדימה',
    body:`<label for="wt0">תבנית</label><select id="wt0" name="tpl">${ts.map(t => `<option value="${t.id}">${U.esc(t.name)}</option>`).join('')}</select>
      <label for="wd0">שבוע היעד (כל תאריך בשבוע)</label><input id="wd0" type="date" name="date" value="${U.addDays(Week.ws, 7)}">
      <fieldset><legend>על אילו ימים להחיל?</legend><div class="row">${U.DAYS.map((n, i) => `<label class="chk"><input type="checkbox" name="day" value="${i}" checked> ${n}</label>`).join('')}</div></fieldset>
      <p><button type="button" class="sm danger" data-act="weekTplDel">מחיקת התבנית שנבחרה</button></p>`,
    onSave(f){ const t = S.get('weekTemplates', UI.val(f, 'tpl')), date = UI.val(f, 'date'); if (!date) return false; const ws = U.weekStart(date), sel = UI.multi(f, 'day').map(Number);
      const entries = sel.map(i => ({date:U.addDays(ws, i), meals:t.days[i].meals, workouts:t.days[i].workouts}));
      if (!entries.some(e => e.meals.length || e.workouts.length)) { UI.toast('בימים שנבחרו אין פריטים בתבנית.'); return false; }
      Week.ws = ws; setTimeout(() => Week.applyPlan('החלת „' + t.name + '” — תצוגה מקדימה', entries), 0); }});
};
Act.weekTplDel = () => { const id = UI.val(UI.cur.form, 'tpl'), t = S.get('weekTemplates', id); UI.close(); UI.confirm('למחוק את תבנית השבוע „' + U.esc(t.name) + '”?', () => { S.remove('weekTemplates', id); UI.toast('התבנית נמחקה.', {undo(){ S.upsert('weekTemplates', t); }}); }, {yes:'מחיקה', danger:true}); };

Act.weekSel = d => { Week.sel = d.date; App.render(); };
Act.itemLock = d => { const x = S.get(d.coll, d.id); x.locked = !x.locked; S.save(); UI.close(); App.render(); UI.toast(x.locked ? 'הפריט ננעל — לא יוחלף בהחלת תבנית.' : 'הנעילה הוסרה.'); };
/* גרירה בין ימים (במקלדת: לחיצה על פריט ← שינוי תאריך) */
document.addEventListener('dragstart', e => { const el = e.target.closest && e.target.closest('[data-drag]'); if (el) { e.dataTransfer.setData('text/plain', el.dataset.drag); e.dataTransfer.effectAllowed = 'move'; } });
document.addEventListener('dragover', e => { const z = e.target.closest && e.target.closest('[data-drop]'); if (z) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', e => { const z = e.target.closest && e.target.closest('[data-drop]'); if (z) z.classList.remove('over'); });
document.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('[data-drop]'); if (!z) return; e.preventDefault(); const v = e.dataTransfer.getData('text/plain'); if (!v) return; const [coll, id] = v.split(':'), x = S.get(coll, id); if (!x || x.date === z.dataset.drop) { App.render(); return; }
  const prev = U.clone(x); x.date = z.dataset.drop; x.moved = (x.moved || 0) + 1; S.save(); App.render(); UI.toast('הועבר ל' + U.fmtLong(x.date) + '.', {undo(){ S.upsert(coll, prev); }}); });
/* פריט גמיש */
Act.flexAdd = () => UI.modal({title:'פריט גמיש לשבוע', body:`<p class="sub">פעילות שצריכה להתבצע השבוע — היום ייקבע אחר כך.</p><label for="fx">פעילות</label><select id="fx" name="a">${S.db.activities.filter(a => !a.archived && a.type !== 'rest').map(a => `<option value="${a.id}">${U.esc(a.name)}</option>`).join('')}</select>`,
  onSave(f){ const a = S.get('activities', UI.val(f, 'a')); S.db.workouts.push({id:U.uid(), date:'', flex:true, flexWeek:Week.ws, time:'', activityId:a.id, name:a.name, type:a.type, status:'planned', plannedMinutes:a.minutes, doneMinutes:0}); S.save(); UI.toast('נוסף פריט גמיש לשבוע.'); }});
Act.flexPlace = d => { const w = S.get('workouts', d.id); UI.modal({title:'קביעת יום — ' + w.name, saveLabel:'קביעה', body:`<div class="grid g2"><div><label for="fp1">תאריך</label><input id="fp1" type="date" name="date" value="${w.flexWeek >= U.today() ? w.flexWeek : U.today()}"></div><div><label for="fp2">שעה</label><input id="fp2" type="time" name="time" value="18:00"></div></div>`,
  onSave(f){ const date = UI.val(f, 'date'); if (!date) return false; const prev = U.clone(w); w.date = date; w.time = UI.val(f, 'time'); w.flex = false; S.save(); UI.toast('נקבע ל' + U.fmtLong(date) + '.', {undo(){ S.upsert('workouts', prev); }}); }}); };
/* התחייבויות קבועות */
Act.commitForm = () => { const cs = S.db.commitments = S.db.commitments || [];
  UI.modal({title:'התחייבויות קבועות', saveLabel:'הוספה', body:`<p class="sub">למשל שיעור קבוע או משמרת. פעילות שתיקבע בזמן חופף תסומן באזהרה.</p>${cs.map(c => `<div class="item row between"><span>${U.esc(c.title)} · ${c.days.map(i => U.DAYS[i]).join(', ')} · <bdi>${c.from}–${c.to}</bdi></span><button type="button" class="sm ghost" data-act="commitDel" data-id="${c.id}">מחיקה</button></div>`).join('')}
    <h3>התחייבות חדשה</h3><label for="ct">שם</label><input id="ct" name="t" placeholder="לדוגמה: שיעור ערב"><div class="grid g2"><div><label for="cf">משעה</label><input id="cf" type="time" name="f" value="19:00"></div><div><label for="cto">עד שעה</label><input id="cto" type="time" name="to" value="20:30"></div></div>
    <div class="row">${U.DAYS.map((n, i) => `<label class="chk"><input type="checkbox" name="d" value="${i}"> ${n}</label>`).join('')}</div>`,
    onSave(f){ const t = UI.val(f, 't'), days = UI.multi(f, 'd').map(Number); if (!t || !days.length) { UI.toast('יש לתת שם ולבחור יום.'); return false; } cs.push({id:U.uid(), title:t, from:UI.val(f, 'f'), to:UI.val(f, 'to'), days}); S.save(); UI.toast('נשמר.'); }}); };
Act.commitDel = d => { S.db.commitments = S.db.commitments.filter(c => c.id !== d.id); S.save(); UI.close(); Act.commitForm(); };
/* תבנית על טווח תאריכים / תכנון מתחלף */
Act.weekRangeTpl = () => { const ts = S.db.weekTemplates; if (!ts.length) { UI.toast('אין עדיין תבניות שבוע. שמרו שבוע קיים כתבנית.'); return; }
  UI.modal({title:'אירוע זמני או תכנון מתחלף', saveLabel:'המשך לתצוגה מקדימה', body:`<p class="sub">החלת תבנית על טווח תאריכים (למשל נסיעה או חופשה), או החלפה בין שבוע א׳ לשבוע ב׳.</p>
    <div class="grid g2"><div><label for="r1">מתאריך</label><input id="r1" type="date" name="from" value="${U.addDays(Week.ws, 7)}"></div><div><label for="r2">עד תאריך</label><input id="r2" type="date" name="to" value="${U.addDays(Week.ws, 13)}"></div></div>
    <label for="r3">תבנית (שבוע א׳)</label><select id="r3" name="a">${ts.map(t => `<option value="${t.id}">${U.esc(t.name)}</option>`).join('')}</select>
    <label for="r4">לסירוגין עם (שבוע ב׳) <span class="hint">(לא חובה)</span></label><select id="r4" name="b"><option value="">ללא</option>${ts.map(t => `<option value="${t.id}">${U.esc(t.name)}</option>`).join('')}</select>`,
    onSave(f){ const from = UI.val(f, 'from'), to = UI.val(f, 'to'); if (!from || !to || to < from) { UI.toast('יש לבחור טווח תקין.'); return false; } if (U.range(from, to).length > 120) { UI.toast('הטווח ארוך מדי (עד 120 יום).'); return false; }
      const A = S.get('weekTemplates', UI.val(f, 'a')), B = UI.val(f, 'b') ? S.get('weekTemplates', UI.val(f, 'b')) : null, w0 = U.weekStart(from);
      const entries = U.range(from, to).map(d => { const wi = Math.round((U.d(U.weekStart(d)) - U.d(w0)) / 6048e5), T = B && wi % 2 ? B : A, day = T.days[U.dow(d)]; return {date:d, meals:day.meals, workouts:day.workouts}; });
      setTimeout(() => Week.applyPlan('החלת ' + A.name + (B ? ' / ' + B.name : '') + ' — תצוגה מקדימה', entries), 0); }}); };
