'use strict';
/* ---------- סביבת התנסות (נתוני דוגמה נפרדים שאפשר לאפס) ---------- */
const Sandbox = {
  on(){ try { return localStorage.getItem('bekitzbi_env') === 'sandbox'; } catch(e){ return false; } },
  enter(){ localStorage.setItem('bekitzbi_env', 'sandbox'); S.KEY = S.HOME ? S.HOME + '_sandbox' : 'bekitzbi_sheli_sandbox'; S.load(); if (!S.db.profile) Sandbox.reset(true); location.hash = '#today'; App.render(); },
  leave(){ localStorage.setItem('bekitzbi_env', 'personal'); S.KEY = S.HOME || 'bekitzbi_sheli_v1'; S.load(); location.hash = '#today'; App.render(); UI.toast('חזרת ליומן האישי.'); },
  reset(silent){ localStorage.removeItem('bekitzbi_demo_server_sandbox'); S.db = S.blank(); const p = S.defaultProfile(); p.name = 'משתמש לדוגמה'; p.env = 'yeshiva'; p.manage.weight = true; S.db.profile = p;
    S.db.habits = [{id:'h1', name:'לתכנן שלוש ארוחות השבוע', weeklyTarget:3, time:'', archived:false}, {id:'h2', name:'לתעד פעילות פעמיים השבוע', weeklyTarget:2, time:'', archived:false}];
    Seed.demo(S.db); Seed.week(S.db); S.save(); if (!silent) { App.render(); UI.toast('סביבת ההתנסות אופסה לשבוע לדוגמה.'); } }
};
if (Sandbox.on()) S.KEY = 'bekitzbi_sheli_sandbox';
Act.sandboxEnter = () => UI.confirm('לעבור לסביבת התנסות? היומן האישי שלך נשמר בנפרד ולא ישתנה.', () => Sandbox.enter(), {yes:'מעבר'});
Act.sandboxLeave = () => Sandbox.leave();
Act.sandboxReset = () => UI.confirm('לאפס את סביבת ההתנסות לשבוע לדוגמה?', () => Sandbox.reset(), {yes:'איפוס'});

/* ---------- סל מחזור ---------- */
Act.trashRestore = d => { const t = S.db.trash.find(x => x.id === d.id); S.db.trash = S.db.trash.filter(x => x.id !== d.id); S.db[t.coll].push(t.item); S.save(); App.render(); UI.toast('הפריט שוחזר.'); };
Act.trashPurge = d => UI.confirm('למחוק סופית? אי אפשר לבטל.', () => { S.db.trash = S.db.trash.filter(x => x.id !== d.id); S.save(); }, {yes:'מחיקה סופית', danger:true});
const purgeTrash = () => { const lim = Date.now() - 30 * 864e5, n = S.db.trash.length; S.db.trash = S.db.trash.filter(t => t.at > lim); if (S.db.trash.length !== n) S.save(); };

/* ---------- סימון לבדיקה, נפתח לאחרונה ---------- */
Act.flagItem = d => { const x = S.get(d.coll, d.id); x.flag = !x.flag; S.save(); App.render(); UI.toast(x.flag ? 'סומן לבדיקה. יופיע ב„הכנה לפגישה” ובתור הבדיקה.' : 'הסימון הוסר.'); };
const Recent = { add(kind, id, title){ S.db.recent = S.db.recent.filter(r => !(r.kind === kind && r.id === id)); S.db.recent.unshift({kind, id, title, at:Date.now()}); S.db.recent = S.db.recent.slice(0, 12); S.save(); } };

/* ---------- חיפוש ביומן ---------- */
const Search = {
  ui: {q:'', type:'all', from:'', to:''},
  // פירוש משפט פשוט: „ארוחות ערב שאכלתי בישיבה”, „פעילות בבוקר בחודש האחרון”
  parse(q){ const n = U.norm(q), f = {words:[]};
    Object.keys(L.meal).forEach(k => { if (n.includes(U.norm(L.meal[k]))) f.meal = k; }); if (/ארוחות? ערב/.test(n)) f.meal = 'dinner'; if (/ארוחות? בוקר/.test(n)) f.meal = 'breakfast'; if (/ארוחות? צהריים/.test(n)) f.meal = 'lunch';
    if (/פעילות|אימון|אימונים|הליכה/.test(n)) f.type = 'workouts'; else if (/ארוח|אכלתי|מאכל/.test(n)) f.type = 'meals';
    if (/בישיבה|חדר אוכל/.test(n)) f.mode = 'yeshiva'; if (/מחוץ לבית/.test(n)) f.mode = 'out'; if (/עמוס/.test(n)) f.mode = 'busy'; if (/שבת/.test(n)) f.mode = 'shabbat';
    if (/בבוקר/.test(n) && f.type === 'workouts') f.morning = true;
    if (/חודש האחרון|בחודש האחרון/.test(n)) f.from = U.addDays(U.today(), -30); if (/השבוע/.test(n)) f.from = U.weekStart(U.today()); if (/תכננתי|מתוכנ/.test(n)) f.planned = true; if (/דילגתי|דולג/.test(n)) f.status = 'skipped'; if (/להשלמה|חסר/.test(n)) f.status = 'draft';
    const stop = /^(הצג|לי|את|ה?ארוחות?|ש?אכלתי|ש?שמרתי|באילו|ימים|ימי|ב?חודש|ה?אחרון|השבוע|פעילות|אימונים?|בבוקר|בערב|בצהריים|ערב|בוקר|צהריים|בישיבה|תכננתי|מתוכננות?|עם|של|כל|בהם|שבהם|ב?יום|בחדר|אוכל|דילגתי|ש?|ו?)$/;
    f.words = n.split(' ').filter(w => w.length > 1 && !stop.test(w)); return f; },
  run(){ const u = Search.ui, f = Search.parse(u.q), from = u.from || f.from || '', to = u.to || '', type = u.type !== 'all' ? u.type : f.type, out = [];
    const txtM = m => U.norm([Food.title(m), m.text, m.note, m.served, m.eaten, (m.circ || []).join(' '), (m.items || []).map(i => i.name).join(' ')].join(' ')), txtW = w => U.norm([w.name, w.note, w.skipReason].join(' '));
    const okDate = d => d && (!from || d >= from) && (!to || d <= to);
    if (type !== 'workouts') S.db.meals.forEach(m => { if (!okDate(m.date)) return; if (f.meal && m.mealType !== f.meal) return; if (f.mode && (m.dayMode || S.dayMode(m.date)) !== f.mode && !(f.mode === 'yeshiva' && m.mode === 'hall')) return; if (f.planned && !m.wasPlanned) return; if (f.status && m.status !== f.status) return; const t = txtM(m); if (f.words.some(w => !t.includes(w))) return; out.push({k:'meals', x:m}); });
    if (type !== 'meals') S.db.workouts.forEach(w => { if (!okDate(w.date)) return; if (f.morning && !(w.time && w.time < '12:00')) return; if (f.mode && S.dayMode(w.date) !== f.mode) return; if (f.planned && !w.wasPlanned) return; if (f.status && w.status !== f.status) return; const t = txtW(w); if (f.words.some(x => !t.includes(x))) return; out.push({k:'workouts', x:w}); });
    return {f, out:out.sort((a, b) => (b.x.date + (b.x.time || '')).localeCompare(a.x.date + (a.x.time || '')))}; }
};
Act.searchRun = () => { const fm = document.getElementById('sf'); Object.assign(Search.ui, {q:fm.elements.q.value, type:fm.elements.type.value, from:fm.elements.from.value, to:fm.elements.to.value}); App.render(); };
Act.searchSave = () => { Act.searchRun(); if (!Search.ui.q && Search.ui.type === 'all') return; S.db.savedSearches.push({id:U.uid(), name:Search.ui.q || 'חיפוש', ui:U.clone(Search.ui)}); S.save(); App.render(); UI.toast('החיפוש נשמר.'); };
Act.searchLoad = d => { Search.ui = U.clone(S.db.savedSearches.find(x => x.id === d.id).ui); App.render(); };
Act.searchDel = d => { S.db.savedSearches = S.db.savedSearches.filter(x => x.id !== d.id); S.save(); App.render(); };
Views.search = () => { const u = Search.ui, r = u.q || u.type !== 'all' || u.from ? Search.run() : null;
  return `<h1>🔎 חיפוש ביומן</h1><form id="sf" class="card" onsubmit="return false"><label for="sq">מה לחפש? אפשר לכתוב משפט</label><input id="sq" name="q" type="search" value="${U.esc(u.q)}" placeholder="לדוגמה: ארוחות ערב שאכלתי בישיבה · לא הספקתי להכין · פעילות בבוקר בחודש האחרון">
    <div class="grid g3"><div><label for="st">סוג</label><select id="st" name="type">${opt(['all','meals','workouts'], u.type, {all:'הכול', meals:'ארוחות', workouts:'פעילות'})}</select></div><div><label for="sf1">מתאריך</label><input id="sf1" type="date" name="from" value="${u.from}"></div><div><label for="sf2">עד תאריך</label><input id="sf2" type="date" name="to" value="${u.to}"></div></div>
    <div class="row" style="margin-top:10px"><button class="pri" data-act="searchRun">חיפוש</button><button data-act="searchSave">שמירת החיפוש</button></div></form>
    ${S.db.savedSearches.length ? `<div class="row">${S.db.savedSearches.map(s => `<span class="chipbtn"><button class="sm" data-act="searchLoad" data-id="${s.id}">⭐ ${U.esc(s.name)}</button><button class="sm ghost" data-act="searchDel" data-id="${s.id}" aria-label="מחיקת החיפוש השמור">✕</button></span>`).join('')}</div>` : ''}
    ${r ? `<section class="card"><h2>${r.out.length} תוצאות</h2><p class="hint">הבנתי: ${[r.f.meal && L.meal[r.f.meal], r.f.type === 'meals' ? 'ארוחות' : r.f.type === 'workouts' ? 'פעילות' : '', r.f.mode && L.mode[r.f.mode], r.f.morning && 'בבוקר', r.f.from && 'מ־' + U.fmt(r.f.from), r.f.planned && 'שתוכננו', r.f.status && L.status[r.f.status], r.f.words.length && 'מילים: ' + r.f.words.join(', ')].filter(Boolean).join(' · ') || 'הכול'}</p>
      ${r.out.slice(0, 100).map(it => it.k === 'meals' ? `<div class="item row between"><span>${U.fmtLong(it.x.date)} · ${L.meal[it.x.mealType]}: ${U.esc(Food.title(it.x))} ${badge(it.x.status)}</span><button class="sm" data-act="mealForm" data-id="${it.x.id}">פתיחה</button></div>` : `<div class="item row between"><span>${U.fmtLong(it.x.date)} <bdi>${it.x.time || ''}</bdi> · ${U.esc(it.x.name)} ${badge(it.x.status)}</span><button class="sm" data-act="workoutForm" data-id="${it.x.id}">פתיחה</button></div>`).join('') || '<div class="empty"><p>לא נמצאו רשומות. אפשר לנסות מילה אחרת או להרחיב את הטווח.</p></div>'}</section>` : ''}`; };

/* ---------- יבוא מדידות מקובץ CSV ---------- */
const Imp = {
  csv(text){ const rows = [], lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim()); const sep = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ';' : ',';
    lines.forEach(l => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur.trim()); cur = ''; } else cur += ch; } out.push(cur.trim()); rows.push(out); }); return rows; },
  date(v){ v = String(v || '').trim(); let m;
    if ((m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + U.pad(+m[2]) + '-' + U.pad(+m[3]);
    if ((m = v.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + U.pad(+m[2]) + '-' + U.pad(+m[1]); } return null; },
  weight(v, unit){ const n = U.num(String(v || '').replace(/[^\d.,-]/g, '')); if (n == null) return null; return unit === 'lb' ? U.r1(n * 0.4536) : n; }
};
Act.importPick = () => document.getElementById('imp-file').click();
Act.importFile = (d, el) => { const file = el.files[0]; if (!file) return; el.value = ''; const rd = new FileReader();
  rd.onload = () => { let rows; try { rows = Imp.csv(rd.result); } catch(e){ rows = []; } if (rows.length < 2) { UI.modal({title:'לא ניתן לייבא', body:'<p class="note">הקובץ ריק או אינו קובץ CSV תקין. לא בוצע שום שינוי.</p>'}); return; }
    const head = rows[0], guess = re => Math.max(0, head.findIndex(h => re.test(h)));
    Imp.rows = rows; Imp.name = file.name;
    UI.modal({title:'יבוא מדידות — מיפוי עמודות', saveLabel:'המשך לתצוגה מקדימה', body:`<p>קובץ: ${U.esc(file.name)} · ${rows.length - 1} שורות</p>
      <div class="grid g2"><div><label for="ic1">עמודת תאריך</label><select id="ic1" name="cd">${head.map((h, i) => `<option value="${i}"${i === guess(/date|תאריך/i) ? ' selected' : ''}>${U.esc(h)}</option>`).join('')}</select></div>
      <div><label for="ic2">עמודת משקל</label><select id="ic2" name="cw">${head.map((h, i) => `<option value="${i}"${i === guess(/weight|משקל|kg/i) ? ' selected' : ''}>${U.esc(h)}</option>`).join('')}</select></div>
      <div><label for="ic3">עמודת מותניים (לא חובה)</label><select id="ic3" name="cx"><option value="">ללא</option>${head.map((h, i) => `<option value="${i}">${U.esc(h)}</option>`).join('')}</select></div>
      <div><label for="ic4">יחידת משקל בקובץ</label><select id="ic4" name="unit"><option value="kg">ק״ג</option><option value="lb">ליברות (יומר לק״ג)</option></select></div></div>
      <p class="hint">דוגמה מהשורה הראשונה: ${U.esc(rows[1].join(' | '))}</p>`,
      onSave(f){ const cd = +UI.val(f, 'cd'), cw = +UI.val(f, 'cw'), cx = UI.val(f, 'cx'), unit = UI.val(f, 'unit'), items = [];
        rows.slice(1).forEach((r, i) => { const date = Imp.date(r[cd]), w = Imp.weight(r[cw], unit), x = cx === '' ? null : U.num(r[+cx]); const dup = date && S.db.measurements.find(m => m.date === date);
          items.push({i, date, weight:w, waist:x, bad:!date || (w == null && x == null) || (w != null && (w < 20 || w > 400)), dup, raw:r.join(' | ')}); });
        setTimeout(() => Imp.preview(items), 0); }});
  }; rd.readAsText(file); };
Imp.preview = items => UI.modal({title:'תצוגה מקדימה ליבוא', saveLabel:'יבוא השורות שנבחרו', body:`<p class="sub">שורות חשודות או כפולות מסומנות. בחרו מה לעשות בכל אחת.</p><div class="tw"><table><thead><tr><th>תאריך</th><th>משקל</th><th>מותניים</th><th>מצב</th><th>פעולה</th></tr></thead><tbody>${items.map(it => `<tr><td>${it.date ? U.fmt(it.date) : '<span class="unk">לא זוהה</span>'}</td><td>${it.weight == null ? '—' : it.weight}</td><td>${it.waist == null ? '—' : it.waist}</td>
  <td>${it.bad ? '<span class="unk">שורה לא תקינה</span>' : it.dup ? `<span class="unk">כבר קיימת מדידה בתאריך זה (${it.dup.weight ?? '—'})</span>` : 'חדשה'}</td><td><select name="a${it.i}" aria-label="פעולה">${it.bad ? '<option value="skip">דילוג</option>' : it.dup ? '<option value="skip">דילוג</option><option value="replace">החלפת הקיימת</option><option value="add">הוספה בנוסף</option>' : '<option value="add">יבוא</option><option value="skip">דילוג</option>'}</select></td></tr>`).join('')}</tbody></table></div>`,
  onSave(f){ let n = 0; items.forEach(it => { const a = f.elements['a' + it.i].value; if (a === 'skip') return; const m = {id:U.uid(), date:it.date, weight:it.weight, waist:it.waist, hips:null, chest:null, note:'', source:'file', importedFrom:Imp.name};
    if (a === 'replace') { Object.assign(it.dup, {weight:it.weight, waist:it.waist ?? it.dup.waist, source:'file'}); } else S.db.measurements.push(m); n++; });
    S.db.imports.push({at:Date.now(), file:Imp.name, count:n}); S.save(); S.log('יובאו ' + n + ' מדידות מקובץ'); UI.toast('יובאו ' + n + ' מדידות.'); }});

/* ---------- יצוא ליומן חיצוני (ICS) ---------- */
Act.icsExport = () => UI.modal({title:'יצוא ליומן חיצוני', saveLabel:'יצירת קובץ יומן', body:`<p class="sub">ייווצר קובץ ‎.ics עם הפעילויות המתוכננות מהיום ואילך, לפתיחה ביומן של Outlook, Google ועוד.</p><label class="chk"><input type="radio" name="d" value="full" checked> שם הפעילות ומשכה</label><label class="chk"><input type="radio" name="d" value="plain"> רק „פעילות” — בלי פרטים אישיים</label>`,
  onSave(f){ const plain = f.querySelector('[name=d]:checked').value === 'plain', ws = S.db.workouts.filter(w => w.status === 'planned' && w.date >= U.today());
    const dt = (d, t) => d.replace(/-/g, '') + 'T' + (t || '09:00').replace(':', '') + '00';
    const ics = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//BekitzbiSheli//HE','CALSCALE:GREGORIAN'].concat(...ws.map(w => { const s = U.d(w.date); const [h, m] = (w.time || '09:00').split(':').map(Number); s.setHours(h, m + (w.plannedMinutes || 20)); const e = U.iso(s) + 'T' + U.pad(s.getHours()) + U.pad(s.getMinutes()) + '00';
      return ['BEGIN:VEVENT', 'UID:' + w.id + '@bekitzbi', 'DTSTAMP:' + dt(U.today(), '00:00'), 'DTSTART:' + dt(w.date, w.time), 'DTEND:' + e.replace(/-/g, ''), 'SUMMARY:' + (plain ? 'פעילות' : w.name + ' (' + (w.plannedMinutes || '') + ' דק׳)'), 'END:VEVENT']; }), ['END:VCALENDAR']).join('\r\n');
    U.download('bekitzbi-activities.ics', ics, 'text/calendar;charset=utf-8'); UI.toast('נוצר קובץ יומן עם ' + ws.length + ' פעילויות.'); }});

/* ---------- בדיקת התראות ---------- */
Act.notifyTest = () => { if (!Rem.supported()) { UI.modal({title:'בדיקת התראות', body:'<p>המכשיר או הדפדפן אינם תומכים בהתראות מערכת. התזכורות יוצגו בתוך התוכנה כשהיא פתוחה.</p>'}); return; }
  const go = () => { try { new Notification('בקצב שלי', {body: S.p().privateNotif ? 'יש תזכורת חדשה' : 'זו התראת בדיקה — הכול עובד.', lang:'he', dir:'rtl'}); UI.modal({title:'בדיקת התראות', body:'<p>✔ נשלחה התראת בדיקה. אם לא ראית אותה, בדקו את הגדרות ההתראות של Windows (מצב „ריכוז” או „נא לא להפריע”).</p>'}); } catch(e){ UI.toast('שליחת ההתראה נכשלה: ' + e.message); } };
  if (Notification.permission === 'granted') go(); else Notification.requestPermission().then(p => p === 'granted' ? go() : UI.modal({title:'בדיקת התראות', body:'<p>ההרשאה להתראות לא ניתנה. התזכורות יוצגו בתוך התוכנה בלבד.</p>'})); };

/* ---------- עוזר מקומי (כללים, בלי אינטרנט) ---------- */
const Assist = {
  week(){ const [a, b] = [U.weekStart(U.today()), U.addDays(U.weekStart(U.today()), 6)], r = Weekly.data(a, b);
    return `<p>השבוע (${U.fmt(a)}–${U.fmt(b)}): תועדו <button class="link" data-act="weeklyList" data-k="${Weekly.list('ארוחות שתועדו', r.mLogged)}">${r.mLogged.length} ארוחות</button>, בוצעו <button class="link" data-act="weeklyList" data-k="${Weekly.list('פעילויות שבוצעו', r.wDone.concat(r.wPart))}">${r.wDone.length + r.wPart.length} פעילויות</button> (${U.r1(r.minutes)} דק׳), דולגו ${r.wSkip.length}, ואין דיווח על ${r.wNoRep.length}. ימים עם תיעוד: ${r.withLog.length} מתוך ${r.days.length}.</p>${r.mDraft.length ? `<p>${r.mDraft.length} דיווחים מחכים להשלמה — <a href="#complete">להשלמות</a>.</p>` : ''}`; },
  open(){ const l = Complete.list(), q = Share.waitingForMe(), dec = Decisions.due(), ideas = (S.db.ideas || []).filter(i => i.status === 'open'), ds = Object.values(S.db.daySummaries).filter(s => !s.saved && s.date < U.today());
    return `<ul class="plain"><li>✎ דיווחים להשלמה: <a href="#complete">${l.drafts.length}</a></li><li>🗓 מתוכנן בלי דיווח: <a href="#complete">${l.overdue.length}</a></li><li>💬 מחכה לתגובה שלך: <a href="#work">${q.length}</a></li><li>🧪 שינויים שהגיע זמן לבדוק: <a href="#decisions">${dec.length}</a></li><li>💡 רעיונות פתוחים: <a href="#ideas">${ideas.length}</a></li><li>🌙 סיכומי יום שלא הושלמו: ${ds.length}</li>${S.db.resume ? '<li>↩ דיווח שהופסק באמצע — <button class="link" data-act="mealForm" data-resume="1">המשך</button></li>' : ''}</ul>`; },
  plans(place, mins){ const eq = (S.p().equipByPlace || {})[place] || ''; return S.db.activities.filter(a => !a.archived && a.type !== 'rest' && (!place || a.place === place || a.place === 'כל מקום') && (!mins || a.minutes <= mins || (a.shortMinutes && a.shortMinutes <= mins)) && (!a.equipment || !place || eq.includes(a.equipment) || place === 'חדר כושר')); },
  recipes(f){ const avoid = (S.p().avoid || '').split(/[,،]/).map(U.norm).filter(Boolean), have = Object.keys(S.db.fridge);
    return S.db.recipes.filter(r => !r.archived && (!f.max || (r.prepMinutes || 999) <= f.max) && (!f.kosher || r.tags.includes(f.kosher)) && !avoid.some(a => U.norm(r.name + ' ' + r.ingredients.map(i => i.name).join(' ')).includes(a)) && (!f.ing || r.ingredients.some(i => U.norm(i.name).includes(U.norm(f.ing)))))
      .map(r => ({r, miss:r.ingredients.filter(i => !have.includes(U.norm(i.name))).length})).sort((a, b) => a.miss - b.miss); },
  planDiff(ws){ const snap = S.db.planSnapshots[ws]; if (!snap) return null; const cur = Assist.planItems(ws), byId = {}; cur.forEach(c => byId[c.id] = c);
    const moved = [], removed = [], added = cur.filter(c => !snap.items.some(s => s.id === c.id));
    snap.items.forEach(s => { const c = byId[s.id]; if (!c) removed.push(s); else if (c.date !== s.date || c.time !== s.time) moved.push({s, c}); }); return {snap, moved, removed, added}; },
  planItems(ws){ const we = U.addDays(ws, 6); return S.db.meals.filter(m => m.date >= ws && m.date <= we && m.wasPlanned).map(m => ({id:m.id, date:m.date, time:m.time || '', title:L.meal[m.mealType] + ': ' + Food.title(m)})).concat(S.db.workouts.filter(w => w.date >= ws && w.date <= we && w.wasPlanned).map(w => ({id:w.id, date:w.date, time:w.time || '', title:'פעילות: ' + w.name}))); }
};
Act.assistDraftTomorrow = d => {
  const date = d.date || U.addDays(U.today(), 1), p = S.p(), plan = [];
  L.timed.forEach(k => { if (!p.mealTimes[k] || S.db.meals.some(m => m.date === date && m.mealType === k)) return; const t = S.db.templates.find(x => !x.archived && x.mealType === k); if (t) plan.push({k:'meals', mealType:k, tpl:t, time:p.mealTimes[k]}); });
  const free = p.freeMinutes || 20, a = Assist.plans('', free)[0];
  if (a && (p.trainDays || []).includes(U.dow(date)) && !S.db.workouts.some(w => w.date === date)) plan.push({k:'workouts', a, time:'18:00'});
  UI.modal({title:'טיוטה ל' + U.fmtLong(date), saveLabel: plan.length ? 'אישור והוספה לתכנון' : '', body: plan.length ? `<p class="sub">הטיוטה נבנתה מהתבניות שבחרת, מזמני הארוחות ומהזמן הפנוי שהגדרת (${free} דק׳). שום דבר לא נשמר לפני אישור.</p><ul class="plain">${plan.map((x, i) => `<li><label class="chk"><input type="checkbox" name="i" value="${i}" checked> <bdi>${x.time}</bdi> · ${x.k === 'meals' ? L.meal[x.mealType] + ': ' + U.esc(x.tpl.name) : 'פעילות: ' + U.esc(x.a.name) + ' (' + x.a.minutes + ' דק׳)'}</label></li>`).join('')}</ul>`
    : '<p>אין מה להציע: אין תבניות מתאימות לארוחות הפתוחות, או שהיום כבר מתוכנן. אפשר ליצור תבניות במסך „אוכל”.</p>',
    onSave: plan.length ? f => { const sel = UI.multi(f, 'i').map(Number), made = []; sel.forEach(i => { const x = plan[i]; if (x.k === 'meals') { const m = Food.fromTemplate(x.tpl, date, 'planned', x.mealType); S.db.meals.push(m); made.push(['meals', m.id]); } else { const w = {id:U.uid(), date, time:x.time, activityId:x.a.id, name:x.a.name, type:x.a.type, status:'planned', plannedMinutes:x.a.minutes, doneMinutes:0}; S.db.workouts.push(w); made.push(['workouts', w.id]); } });
      S.save(); UI.toast('נוספו ' + made.length + ' פריטים לתכנון של ' + U.fmtLong(date) + '.', {undo(){ made.forEach(m => S.remove(m[0], m[1])); }}); } : null});
};
Act.assistQ = d => { Assist.cur = d.k; App.render(); };
Act.assistRecipes = () => { const f = document.getElementById('arf'); Assist.rf = {max:U.num(f.elements.max.value), kosher:f.elements.kosher.value, ing:f.elements.ing.value.trim()}; App.render(); };
Act.assistPlans = () => { const f = document.getElementById('apf'); Assist.pf = {place:f.elements.place.value, mins:U.num(f.elements.mins.value)}; App.render(); };
Act.snapNow = () => { const ws = U.weekStart(U.today()); S.db.planSnapshots[ws] = {at:Date.now(), items:Assist.planItems(ws)}; S.save(); App.render(); UI.toast('נשמר צילום של התכנון הנוכחי להשוואה.'); };
Views.assistant = () => {
  const k = Assist.cur || 'week', Q = [['week','„סכם לי את השבוע”'],['tomorrow','„תכין לי טיוטה למחר”'],['open','„מה השארתי פתוח?”'],['plans','„איזו תוכנית כבר שמרתי?”'],['meeting','„תכין שאלות לפגישה”'],['shop','„סדר לי את רשימת הקניות”'],['recipe','„מצא לי מתכון מהמאגר”'],['diff','„מה השתנה בתוכנית?”']];
  let ans = '';
  if (k === 'week') ans = Assist.week();
  else if (k === 'tomorrow') ans = `<p>הטיוטה תיבנה מהתבניות ומהזמנים שהגדרת, ותוצג לאישור לפני שמירה.</p><button class="pri" data-act="assistDraftTomorrow">הכנת טיוטה למחר</button>`;
  else if (k === 'open') ans = Assist.open();
  else if (k === 'plans') { const pf = Assist.pf || {}, l = Assist.plans(pf.place, pf.mins); ans = `<form id="apf" class="row" onsubmit="return false"><select name="place" aria-label="מקום" style="width:auto"><option value="">כל מקום</option>${opt(['בית','בחוץ','חדר כושר','בריכה'], pf.place)}</select><select name="mins" aria-label="זמן פנוי" style="width:auto"><option value="">כל זמן</option>${opt(['10','20','30'], pf.mins ? String(pf.mins) : '', {'10':'עד 10 דק׳','20':'עד 20 דק׳','30':'עד 30 דק׳'})}</select><button class="sm" data-act="assistPlans">הצגה</button></form>
    ${l.map(a => `<div class="item row between"><span>${U.esc(a.name)} · ${a.minutes} דק׳${a.shortMinutes ? ' (קצרה: ' + a.shortMinutes + ')' : ''} · ${U.esc(a.place)} · ${a.equipment ? U.esc(a.equipment) : 'בלי ציוד'}</span><button class="sm" data-act="workoutForm" data-aid="${a.id}" data-status="planned">קביעה</button></div>`).join('') || '<p>לא נמצאו תוכניות מתאימות. ציוד לפי מקום מוגדר בהגדרות.</p>'}`; }
  else if (k === 'meeting') ans = `<p>אאסוף שאלות פתוחות, שינויים שניסית ורשומות שסימנת לבדיקה — לעריכה לפני שיתוף.</p><button class="pri" data-act="meetingPrep">הכנת שאלות לפגישה</button>`;
  else if (k === 'shop') { const sh = Food.shopping(U.weekStart(U.today())); ans = `<p>ברשימה של השבוע ${sh.lines.length} שורות מ־${sh.count} ארוחות מתוכננות, מקובצות לפי מחלקות, ומה שסימנת „יש בבית” מסומן.</p><a class="btn pri" href="#food/shop">לרשימת הקניות</a>`; }
  else if (k === 'recipe') { const rf = Assist.rf || {}, l = Assist.recipes(rf); ans = `<form id="arf" class="row" onsubmit="return false"><input name="max" inputmode="numeric" placeholder="עד כמה דקות הכנה" aria-label="זמן הכנה מרבי" value="${rf.max || ''}" style="width:160px"><select name="kosher" aria-label="כשרות" style="width:auto"><option value="">כל סוג</option>${opt(L.kosher, rf.kosher)}</select><input name="ing" placeholder="רכיב" aria-label="רכיב" value="${U.esc(rf.ing || '')}" style="width:140px"><button class="sm" data-act="assistRecipes">חיפוש</button></form>
    ${l.map(x => `<div class="item row between"><span>${U.esc(x.r.name)} · ${x.r.prepMinutes ?? '?'} דק׳ · ${x.r.tags.join(', ')} · ${x.miss ? 'חסרים ' + x.miss + ' רכיבים' : 'כל הרכיבים בבית'}</span><button class="sm" data-act="recipePlan" data-id="${x.r.id}">הוספה לתכנון</button></div>`).join('') || '<p>לא נמצא מתכון מתאים.</p>'}`; }
  else if (k === 'diff') { const df = Assist.planDiff(U.weekStart(U.today()));
    ans = df ? `<p>השוואה לתכנון המקורי מ־${new Date(df.snap.at).toLocaleString('he-IL')}:</p><h3>הוזז (${df.moved.length})</h3><ul class="plain">${df.moved.map(x => `<li>${U.esc(x.c.title)}: ${U.dayName(x.s.date)} <bdi>${x.s.time}</bdi> ← ${U.dayName(x.c.date)} <bdi>${x.c.time}</bdi></li>`).join('') || '<li>אין</li>'}</ul><h3>נוסף (${df.added.length})</h3><ul class="plain">${df.added.map(x => `<li>${U.esc(x.title)} · ${U.dayName(x.date)}</li>`).join('') || '<li>אין</li>'}</ul><h3>הוסר (${df.removed.length})</h3><ul class="plain">${df.removed.map(x => `<li>${U.esc(x.title)} · ${U.dayName(x.date)}</li>`).join('') || '<li>אין</li>'}</ul><button class="sm" data-act="snapNow">עדכון הצילום להיום</button>`
      : `<p>אין עדיין צילום של התכנון המקורי לשבוע זה.</p><button class="pri" data-act="snapNow">שמירת התכנון הנוכחי כמקורי</button>`; }
  return `<h1>🧠 עוזר מקומי</h1><p class="info">העוזר פועל לפי כללים, במכשיר בלבד ובלי אינטרנט. שום מידע אינו נשלח. כל שינוי מוצג לאישור לפני שמירה.</p>
    <div class="row">${Q.map(q => `<button class="sm" aria-pressed="${q[0] === k}" data-act="assistQ" data-k="${q[0]}">${q[1]}</button>`).join('')}</div><section class="card">${ans}</section>`;
};
Views.trash = () => { purgeTrash(); const N = {meals:'ארוחה', workouts:'פעילות', measurements:'מדידה', templates:'תבנית', recipes:'מתכון'};
  return `<h1>🗑 סל מחזור</h1><p class="sub">פריטים שנמחקו נשמרים כאן 30 יום.</p><section class="card">${S.db.trash.slice().reverse().map(t => `<div class="item row between"><span>${N[t.coll] || t.coll}: ${U.esc(t.item.mealType ? Food.title(t.item) : t.item.name || (t.item.weight ? t.item.weight + ' ק״ג' : ''))} · ${t.item.date ? U.fmt(t.item.date) : ''} · נמחק ${new Date(t.at).toLocaleDateString('he-IL')}</span><span class="row"><button class="sm pri" data-act="trashRestore" data-id="${t.id}">שחזור</button><button class="sm danger" data-act="trashPurge" data-id="${t.id}">מחיקה סופית</button></span></div>`).join('') || '<div class="empty"><p>סל המחזור ריק.</p></div>'}</section>
    <section class="card"><h2>🚩 תור בדיקה</h2>${S.db.meals.concat(S.db.workouts, S.db.measurements).filter(x => x.flag).map(x => `<div class="item row between"><span>${U.fmt(x.date)} · ${x.mealType ? U.esc(Food.title(x)) : U.esc(x.name || 'מדידה ' + (x.weight ?? ''))}</span><button class="sm" data-act="flagItem" data-coll="${x.mealType ? 'meals' : x.activityId !== undefined ? 'workouts' : 'measurements'}" data-id="${x.id}">הסרת הסימון</button></div>`).join('') || '<p class="hint">אין פריטים שסומנו לבדיקה.</p>'}</section>`; };
