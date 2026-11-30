'use strict';
const REASONS = ['השעה לא התאימה','לא היה זמן','עייפות','מזג אוויר','אירוע או נסיעה','אחר'];
/* ---------- החלטות / „מה ניסיתי” ---------- */
const Decisions = {
  ST: {planned:'מתוכנן', trial:'בניסיון', summarized:'סוכם', stopped:'הופסק'},
  all(){ return S.db.decisions || (S.db.decisions = []); },
  refresh(){ const t = U.today(); Decisions.all().forEach(d => { if (d.status === 'planned' && d.weekOf <= t) { d.status = 'trial'; d.history.push({at:Date.now(), text:'התחיל ניסיון'}); } }); },
  active(){ Decisions.refresh(); return Decisions.all().filter(d => d.status === 'trial'); },
  due(){ const t = U.today(); return Decisions.all().filter(d => d.status === 'trial' && U.addDays(d.weekOf, 6) < t); },
  add(text, weekOf, source, extra){ const d = Object.assign({id:U.uid(), createdAt:Date.now(), fromWeek:Weekly.range()[0], weekOf, source:source || 'weekly', original:text, current:text, status: weekOf <= U.today() ? 'trial' : 'planned', history:[{at:Date.now(), text:'נבחר: ' + text}], outcome:'', verdict:''}, extra || {}); Decisions.all().push(d); S.save(); return d; },
  badge(st){ return `<span class="badge dec-${st}">${Decisions.ST[st]}</span>`; }
};
Act.decVerdict = d => {
  const x = Decisions.all().find(y => y.id === d.id);
  UI.modal({title:'האם השינוי התאים?', saveLabel:'שמירה',
    body:`<p><strong>${U.esc(x.current)}</strong></p>${x.current !== x.original ? `<p class="hint">ההחלטה המקורית: ${U.esc(x.original)}</p>` : ''}
      <label for="dvo">ההתרשמות שלי</label><input id="dvo" name="outcome" placeholder="לדוגמה: הבוקר התאים לי יותר השבוע" value="${U.esc(x.outcome || '')}">
      <fieldset><legend>מה הלאה?</legend><label class="chk"><input type="radio" name="v" value="continue" checked> להמשיך</label><label class="chk"><input type="radio" name="v" value="change"> לשנות</label><label class="chk"><input type="radio" name="v" value="stop"> להפסיק</label></fieldset>
      <label for="dvn">אם בחרת לשנות — מה הגרסה החדשה?</label><input id="dvn" name="next" value="${U.esc(x.current)}">`,
    onSave(f){ const v = f.querySelector('[name=v]:checked').value; x.outcome = UI.val(f, 'outcome'); x.verdict = v;
      if (v === 'stop') { x.status = 'stopped'; x.history.push({at:Date.now(), text:'הופסק' + (x.outcome ? ': ' + x.outcome : '')}); }
      else if (v === 'continue') { x.status = 'summarized'; x.history.push({at:Date.now(), text:'סוכם — ממשיכים' + (x.outcome ? ': ' + x.outcome : '')}); Decisions.add(x.current, U.addDays(U.weekStart(U.today()), 7) > U.today() ? U.weekStart(U.today()) : U.today(), 'continue', {parent:x.id}); }
      else { const n = UI.val(f, 'next') || x.current; x.history.push({at:Date.now(), text:'שונה ל: ' + n + (x.outcome ? ' (' + x.outcome + ')' : '')}); x.current = n; x.weekOf = U.weekStart(U.today()) < U.today() ? U.addDays(U.weekStart(U.today()), 7) : U.weekStart(U.today()); x.status = 'planned'; }
      S.save(); UI.toast('נשמר. ' + (v === 'continue' ? 'ממשיכים עם השינוי.' : v === 'stop' ? 'השינוי הופסק ונשמר בהיסטוריה.' : 'הגרסה החדשה תיכנס לניסיון.')); }});
};
Act.decStatus = d => { const x = Decisions.all().find(y => y.id === d.id); x.status = d.st; x.history.push({at:Date.now(), text:'מצב: ' + Decisions.ST[d.st]}); S.save(); App.render(); };
Act.decEdit = d => { const x = Decisions.all().find(y => y.id === d.id); UI.modal({title:'עדכון הגרסה שחלה בפועל', body:`<p class="hint">ההחלטה המקורית נשמרת: ${U.esc(x.original)}</p><label for="de">הגרסה שחלה בפועל</label><input id="de" name="t" value="${U.esc(x.current)}">`,
  onSave(f){ const t = UI.val(f, 't'); if (!t) return false; x.history.push({at:Date.now(), text:'עודכן: ' + t}); x.current = t; S.save(); UI.toast('עודכן.'); }}); };
Act.decNew = d => UI.modal({title:'שינוי שאני רוצה לנסות', body:`<label for="dn">מה לנסות?</label><input id="dn" name="t" placeholder="לדוגמה: להזיז את ההליכה לבוקר"><label for="dw">החל מהשבוע של</label><input id="dw" type="date" name="w" value="${d.week || U.addDays(U.weekStart(U.today()), 7)}">`,
  onSave(f){ const t = UI.val(f, 't'); if (!t) { UI.toast('יש לכתוב מה לנסות.'); return false; } Decisions.add(t, U.weekStart(UI.val(f, 'w') || U.today()), d.src || 'manual'); if (d.idea) { const i = S.db.ideas.find(x => x.id === d.idea); if (i) i.status = 'planned'; S.save(); } Fun.did('week'); UI.toast('נוסף ל„מה ניסיתי”.'); }});
Views.decisions = sub => {
  Decisions.refresh(); const all = Decisions.all().slice().sort((a, b) => b.createdAt - a.createdAt), due = Decisions.due();
  sub = sub || 'now';
  let h = `<h1>🧪 מה ניסיתי</h1>${UI.tabs('decisions', sub, [['now','השבוע'],['history','החלטות שלי — היסטוריה']])}`;
  if (sub === 'now') {
    h += `${due.length ? `<section class="card ask"><h2>הגיע הזמן לבדוק</h2>${due.map(x => `<div class="item row between"><span>${U.esc(x.current)} · בניסיון מאז ${U.fmt(x.weekOf)}</span><button class="pri sm" data-act="decVerdict" data-id="${x.id}">האם השינוי התאים?</button></div>`).join('')}</section>` : ''}
      <section class="card"><div class="row between"><h2>השינויים שלי</h2><button class="pri" data-act="decNew">+ שינוי לנסות</button></div>
      ${['trial','planned','summarized','stopped'].map(st => { const l = all.filter(x => x.status === st && (st === 'trial' || st === 'planned' || Date.now() - x.createdAt < 60 * 864e5)); return `<h3>${Decisions.badge(st)} (${l.length})</h3>${l.map(x => `<div class="item"><div class="row between"><div class="grow"><div class="t">${U.esc(x.current)}</div><div class="m">${x.current !== x.original ? 'ההחלטה המקורית: ' + U.esc(x.original) + ' · ' : ''}מהשבוע של ${U.fmt(x.weekOf)}${x.outcome ? ' · התרשמות: „' + U.esc(x.outcome) + '”' : ''}</div></div>
        <div class="row">${st === 'planned' ? `<button class="sm" data-act="decStatus" data-id="${x.id}" data-st="trial">להתחיל עכשיו</button>` : ''}${st === 'trial' ? `<button class="sm pri" data-act="decVerdict" data-id="${x.id}">סיכום</button><button class="sm" data-act="decEdit" data-id="${x.id}">עדכון הגרסה בפועל</button>` : ''}${st === 'trial' || st === 'planned' ? `<button class="sm ghost" data-act="decStatus" data-id="${x.id}" data-st="stopped">הפסקה</button>` : ''}</div></div></div>`).join('') || '<p class="hint">אין.</p>'}`; }).join('')}</section>`;
  } else {
    h += `<section class="card"><h2>היסטוריית החלטות</h2>${all.length ? `<div class="tw"><table><thead><tr><th>ההחלטה</th><th>מצב</th><th>שבוע ההחלטה</th><th>מה קרה</th></tr></thead><tbody>${all.map(x => `<tr><td>${U.esc(x.original)}${x.current !== x.original ? '<br><span class="hint">בפועל: ' + U.esc(x.current) + '</span>' : ''}</td><td>${Decisions.badge(x.status)}</td>
      <td><button class="link" data-act="weeklyGoto" data-w="${x.fromWeek}">${U.fmt(x.fromWeek)}</button></td><td>${x.history.map(hh => `<div class="hint">${new Date(hh.at).toLocaleDateString('he-IL')} · ${U.esc(hh.text)}</div>`).join('')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><p>עדיין לא נבחרו שינויים. אפשר לבחור שינוי מתוך הסיכום השבועי.</p><a class="btn pri" href="#weekly">לסיכום השבועי</a></div>'}</section>`;
  }
  return h;
};
/* ---------- תיבת רעיונות ---------- */
Act.ideaAdd = () => { const f = document.getElementById('idf'), t = f.elements.t.value.trim(); if (!t) return; (S.db.ideas = S.db.ideas || []).push({id:U.uid(), text:t, at:Date.now(), status:'open'}); S.save(); App.render(); UI.toast('הרעיון נשמר. אפשר להפוך אותו לתוכנית מתוך הסיכום.'); };
Act.ideaDel = d => { const i = S.db.ideas.find(x => x.id === d.id); S.db.ideas = S.db.ideas.filter(x => x.id !== d.id); S.save(); App.render(); UI.toast('נמחק.', {undo(){ S.db.ideas.push(i); S.save(); }}); };
Act.ideaPlan = d => { const i = S.db.ideas.find(x => x.id === d.id); Act.decNew({idea:i.id, src:'idea'}); setTimeout(() => { if (UI.cur) UI.cur.form.elements.t.value = i.text; }, 0); };
Views.ideas = () => { const ideas = (S.db.ideas || []).slice().reverse();
  return `<h1>💡 תיבת רעיונות</h1><p class="sub">מקום לרשום רעיון בלי לקבוע אותו ביומן. בסיכום השבועי אפשר להפוך רעיון לתוכנית.</p>
    <form id="idf" class="card row" onsubmit="return false"><input name="t" class="grow" aria-label="רעיון חדש" placeholder="לדוגמה: לנסות להכין מראש ביום חמישי"><button class="pri" data-act="ideaAdd">שמירת רעיון</button></form>
    <section class="card">${ideas.map(i => `<div class="item row between"><span>${i.status === 'planned' ? '✔ ' : ''}${U.esc(i.text)} <span class="hint">· ${new Date(i.at).toLocaleDateString('he-IL')}${i.status === 'planned' ? ' · הפך לתוכנית' : ''}</span></span><span class="row">${i.status === 'open' ? `<button class="sm pri" data-act="ideaPlan" data-id="${i.id}">להפוך לתוכנית</button>` : ''}<button class="sm ghost" data-act="ideaDel" data-id="${i.id}">מחיקה</button></span></div>`).join('') || '<div class="empty"><p>אין עדיין רעיונות.</p></div>'}</section>`; };

/* ---------- סיכום שבועי ---------- */
const Weekly = {
  ui: {kind:'week', ws:null, from:null, to:null, cmp:'prev'},
  range(){ const u = Weekly.ui, t = U.today(); if (!u.ws) { u.ws = U.weekStart(t); if (U.dow(t) < 3 && !u.touched) u.kind = 'last7'; }
    if (u.kind === 'last7') return [U.addDays(t, -6), t]; if (u.kind === 'custom' && u.from && u.to) return [u.from, u.to]; return [u.ws, U.addDays(u.ws, 6)]; },
  data(a, b){
    const ms = S.db.meals.filter(m => m.date >= a && m.date <= b), ws = S.db.workouts.filter(w => w.date >= a && w.date <= b && w.type !== 'rest'), t = U.today();
    const noRep = x => x.status === 'planned' && (x.date < t);
    const days = U.range(a, b > t ? t : b), withLog = days.filter(d => ms.some(m => m.date === d && isLogged(m)) || ws.some(w => w.date === d && isLogged(w)) || S.db.habitLog.some(l => l.date === d));
    const r = {a, b, ms, ws, days, withLog,
      mPlan: ms.filter(m => m.wasPlanned), mLogged: ms.filter(isLogged), mDraft: ms.filter(m => m.status === 'draft'), mSkip: ms.filter(m => m.status === 'skipped'), mNoRep: ms.filter(noRep),
      wPlan: ws.filter(w => w.wasPlanned), wDone: ws.filter(w => w.status === 'done'), wPart: ws.filter(w => w.status === 'partial'), wSkip: ws.filter(w => w.status === 'skipped' || w.status === 'postponed'), wNoRep: ws.filter(noRep), wFuture: ws.filter(w => w.status === 'planned' && w.date >= t),
      minutes: ws.filter(isLogged).reduce((s, w) => s + (w.doneMinutes || 0), 0),
      habits: S.db.habits.filter(h => !h.archived).map(h => ({h, n:S.db.habitLog.filter(l => l.habitId === h.id && l.status === 'done' && l.date >= a && l.date <= b).length}))};
    r.timeBad = ws.filter(w => w.skipReason === 'השעה לא התאימה' || /השעה לא התאימה|שעה לא מתאימה/.test(w.note || ''));
    r.modeCount = {}; days.forEach(d => { const m = S.dayMode(d); r.modeCount[m] = (r.modeCount[m] || 0) + 1; });
    r.mainMode = Object.keys(r.modeCount).sort((x, y) => r.modeCount[y] - r.modeCount[x])[0];
    return r;
  },
  similarWeek(r){ for (let i = 1; i <= 12; i++) { const ws = U.addDays(U.weekStart(r.a), -7 * i), x = Weekly.data(ws, U.addDays(ws, 6)); if (x.mainMode === r.mainMode && (x.mLogged.length || x.wPlan.length)) return x; } return null; },
  list(title, arr){ Weekly._lists = Weekly._lists || {}; const k = 'l' + Object.keys(Weekly._lists).length; Weekly._lists[k] = {title, arr}; return k; },
  num(n, title, arr, cls){ return `<button class="num ${cls || ''}" data-act="weeklyList" data-k="${Weekly.list(title, arr)}" aria-label="${title}: ${n}. לחיצה פותחת את הרשומות">${n}</button>`; }
};
Act.weeklyList = d => { const L0 = Weekly._lists[d.k];
  UI.modal({title:L0.title, body: L0.arr.length ? L0.arr.map(x => x.mealType ? `<div class="item row between"><span>${U.fmtLong(x.date)} · ${L.meal[x.mealType]}: ${U.esc(Food.title(x))} ${badge(x.status)}</span><button type="button" class="sm" data-act="mealForm" data-id="${x.id}">פתיחה</button></div>`
    : `<div class="item row between"><span>${U.fmtLong(x.date)} <bdi>${x.time || ''}</bdi> · ${U.esc(x.name)} ${badge(x.status)}${x.skipReason ? ' · ' + U.esc(x.skipReason) : ''}</span><button type="button" class="sm" data-act="workoutForm" data-id="${x.id}">פתיחה</button></div>`).join('') : '<p>אין רשומות.</p>'}); };
Act.weeklyKind = (d, el) => { Weekly.ui.touched = true; Weekly.ui.kind = el.value; App.render(); };
Act.weeklyNav = d => { Weekly.ui.kind = 'week'; Weekly.ui.ws = d.n === '0' ? U.weekStart(U.today()) : U.addDays(Weekly.ui.ws || U.weekStart(U.today()), 7 * +d.n); App.render(); };
Act.weeklyGoto = d => { Weekly.ui.kind = 'week'; Weekly.ui.ws = d.w; location.hash = '#weekly'; App.render(); };
Act.weeklyRange = () => { const f = document.getElementById('wkr'); Weekly.ui.from = f.elements.from.value; Weekly.ui.to = f.elements.to.value; App.render(); };
Act.weeklyCmp = (d, el) => { Weekly.ui.cmp = el.value; App.render(); };
Act.weeklyQ = () => { const f = document.getElementById('wq'), [a, b] = Weekly.range(); const rv = S.db.weekReviews[a] = S.db.weekReviews[a] || {}; rv.worked = f.elements.worked.value; rv.hard = f.elements.hard.value; rv.change = f.elements.change.value; rv.at = Date.now(); S.save();
  if (rv.change.trim() && !Decisions.all().some(x => x.fromWeek === a && x.original === rv.change.trim())) { Decisions.add(rv.change.trim(), U.addDays(U.weekStart(b), 7), 'weekly'); Fun.did('week'); Fun.celebrate('סיכמת את השבוע ובחרת מה לשנות.'); } else UI.toast('התשובות נשמרו.'); App.render(); };
/* העברת פעילות לשבוע הבא בשעה חדשה — עם תצוגה מקדימה */
Act.moveNextWeek = d => {
  const ids = d.ids ? d.ids.split(',') : [d.id], items = ids.map(id => S.get('workouts', id)).filter(Boolean);
  const nextWs = U.addDays(U.weekStart(items[0].date), 7);
  UI.modal({title: items.length > 1 ? 'שינוי שעה לשבוע הבא' : 'העברה לשבוע הבא בשעה חדשה', saveLabel:'המשך לתצוגה מקדימה',
    body:`<p class="sub">נתוני השבוע הנוכחי נשמרים כפי שהם. ייווצר תכנון חדש בשבוע של ${U.fmt(nextWs)}.</p>
      <div class="grid g2"><div><label for="mnt">שעה חדשה</label><input id="mnt" type="time" name="time" value="07:30"></div><div><label for="mnd">יום</label><select id="mnd" name="day"><option value="same">אותו יום בשבוע</option>${U.DAYS.map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select></div></div>
      <ul class="plain">${items.map(w => `<li>${U.esc(w.name)} · היה: ${U.dayName(w.date)} <bdi>${w.time || '—'}</bdi> ${badge(w.status)}</li>`).join('')}</ul>`,
    onSave(f){ const time = UI.val(f, 'time'), day = UI.val(f, 'day');
      const entries = {}; items.forEach(w => { const date = U.addDays(nextWs, day === 'same' ? U.dow(w.date) : +day); const c = U.clone(w); c.time = time; (entries[date] = entries[date] || {date, meals:[], workouts:[]}).workouts.push(c); });
      setTimeout(() => Week.applyPlan('תצוגה מקדימה — השבוע הבא', Object.values(entries).sort((x, y) => x.date.localeCompare(y.date)), {movedFrom: items.map(w => w.id), note:'פעילויות שיזוזו לשעה ' + time}), 0); }});
};
Act.timeIdea = d => { (S.db.ideas = S.db.ideas || []).push({id:U.uid(), text:'לנסות שעה אחרת ל: ' + d.names, at:Date.now(), status:'open'}); S.save(); UI.toast('נשמר בתיבת הרעיונות.'); };
Act.nextWeekDraft = () => {
  const [a, b] = Weekly.range(), nextWs = U.addDays(U.weekStart(b), 1) > b ? U.addDays(U.weekStart(a), 7) : U.addDays(U.weekStart(b), 7);
  const items = S.db.meals.filter(m => m.date >= a && m.date <= b && m.status !== 'skipped').map(m => ({k:'meals', x:m})).concat(S.db.workouts.filter(w => w.date >= a && w.date <= b && w.status !== 'skipped').map(w => ({k:'workouts', x:w})));
  UI.modal({title:'טיוטת השבוע הבא — ' + U.fmt(nextWs), saveLabel:'המשך לתצוגה מקדימה',
    body:`<p class="sub">בחרו מה להעתיק ושנו יום או שעה לפני השמירה. שום דבר לא נשמר עד האישור בתצוגה המקדימה.</p>${items.length ? `<div class="tw"><table><thead><tr><th>להעתיק</th><th>פריט</th><th>יום</th><th>שעה</th></tr></thead><tbody>${items.map((it, i) => `<tr><td><input type="checkbox" name="c" value="${i}"${isLogged(it.x) || it.x.status === 'planned' ? ' checked' : ''} aria-label="להעתיק"></td><td>${it.k === 'meals' ? L.meal[it.x.mealType] + ': ' + U.esc(Food.title(it.x)) : '🚶 ' + U.esc(it.x.name)} ${badge(it.x.status)}</td>
      <td><select name="d${i}" aria-label="יום">${U.DAYS.map((n, j) => `<option value="${j}"${j === U.dow(it.x.date) ? ' selected' : ''}>${n}</option>`).join('')}</select></td><td><input type="time" name="t${i}" value="${it.x.time || ''}" aria-label="שעה"></td></tr>`).join('')}</tbody></table></div>` : '<p>אין פריטים בטווח.</p>'}`,
    onSave(f){ const sel = UI.multi(f, 'c').map(Number); if (!sel.length) { UI.toast('לא נבחרו פריטים.'); return false; }
      const entries = {}; sel.forEach(i => { const it = items[i], date = U.addDays(nextWs, +f.elements['d' + i].value), c = U.clone(it.x); c.time = f.elements['t' + i].value; const e = entries[date] = entries[date] || {date, meals:[], workouts:[]}; e[it.k].push(c); });
      setTimeout(() => Week.applyPlan('טיוטת השבוע הבא — תצוגה מקדימה', Object.values(entries).sort((x, y) => x.date.localeCompare(y.date)), {note:'טיוטה מהסיכום'}), 0); }});
};
Act.weeklyPrint = () => { const hide = document.getElementById('wk-hide') && document.getElementById('wk-hide').checked; const el = document.getElementById('weekly-core').cloneNode(true); el.querySelectorAll('button.num').forEach(b => { const s = document.createElement('strong'); s.textContent = hide ? '•' : b.textContent; b.replaceWith(s); }); el.querySelectorAll('.no-print,button,select,input,textarea').forEach(x => x.remove()); document.getElementById('print-area').innerHTML = `<h1>בקצב שלי — סיכום</h1>` + el.innerHTML; window.print(); };
Views.weekly = () => {
  const [a, b] = Weekly.range(), r = Weekly.data(a, b), p = S.p(), u = Weekly.ui, rv = S.db.weekReviews[a] || {}, t = U.today(); Weekly._lists = {};
  const nextWs = U.addDays(U.weekStart(b), 7), chosen = Decisions.all().filter(x => x.weekOf === nextWs || (x.fromWeek === a)), due = Decisions.due();
  const cmp = u.cmp === 'similar' ? Weekly.similarWeek(r) : (() => { const ws = U.addDays(U.weekStart(a), -7); return Weekly.data(ws, U.addDays(ws, 6)); })();
  const diff = (x, y) => { const d = x - y; return d === 0 ? 'כמו בשבוע ההשוואה' : (d > 0 ? '+' : '') + d + ' לעומת שבוע ההשוואה'; };
  const fb = [];
  if (!r.mLogged.length && !r.wDone.length && !r.wPart.length) fb.push('בתקופה זו לא נרשם תיעוד. אפשר להתחיל מכאן, גם ברישום אחד.');
  else { if (r.wPlan.length) fb.push(`השבוע תכננת ${r.wPlan.length} פעילויות וביצעת ${r.wDone.length + r.wPart.length}${r.wPart.length ? ' (מתוכן ' + r.wPart.length + ' חלקית)' : ''}.` + (r.wDone.length ? ' אפשר להעתיק לשבוע הבא את הפעילויות שהתאימו לך.' : ''));
    if (p.feedback === 'full') { fb.push(`תועדו ${r.mLogged.length} ארוחות ב־${r.withLog.length} מתוך ${r.days.length} ימים.`); if (r.wNoRep.length) fb.push(`על ${r.wNoRep.length} פעילויות אין עדיין דיווח — אפשר להשלים או לסמן שדולגו.`); } }
  const tb = r.timeBad, tbNames = [...new Set(tb.map(w => w.name))].join(', ');
  return `<h1>📊 סיכום שבוע</h1>
    <div class="card no-print"><div class="row between"><div class="row"><label for="wk-k" class="sr">סוג טווח</label><select id="wk-k" data-chg="weeklyKind" style="width:auto">${opt(['week','last7','custom'], u.kind, {week:'שבוע קלנדרי', last7:'שבעה ימים אחרונים', custom:'טווח לבחירה'})}</select>
      ${u.kind === 'week' ? '<button class="sm ghost" data-act="weeklyNav" data-n="-1">→ קודם</button><button class="sm ghost" data-act="weeklyNav" data-n="0">השבוע</button><button class="sm ghost" data-act="weeklyNav" data-n="1">הבא ←</button>' : ''}
      ${u.kind === 'custom' ? `<form id="wkr" class="row" onsubmit="return false"><input type="date" name="from" aria-label="מתאריך" value="${u.from || U.addDays(t, -13)}" style="width:auto"><input type="date" name="to" aria-label="עד תאריך" value="${u.to || t}" style="width:auto"><button class="sm" data-act="weeklyRange">הצגה</button></form>` : ''}</div>
      <div class="row"><label class="chk"><input type="checkbox" id="wk-hide"> להסתיר מספרים בהדפסה</label><button class="sm" data-act="weeklyPrint">🖨 הדפסה</button></div></div></div>
    <div id="weekly-core"><h2>${U.fmt(a)} – ${U.fmt(b)}</h2>
    ${due.length ? `<section class="card ask"><h2>🧪 הגיע הזמן לבדוק את מה שניסית</h2>${due.map(x => `<div class="item row between"><span>${U.esc(x.current)}</span><button class="pri sm" data-act="decVerdict" data-id="${x.id}">האם השינוי התאים?</button></div>`).join('')}</section>` : ''}
    <div class="grid g3 sum3">
      <section class="card"><h3>🗓 מה תוכנן</h3><p>${Weekly.num(r.mPlan.length, 'ארוחות שתוכננו', r.mPlan)} ארוחות</p><p>${Weekly.num(r.wPlan.length, 'פעילויות שתוכננו', r.wPlan)} פעילויות</p></section>
      <section class="card"><h3>✔ מה תועד</h3><p>${Weekly.num(r.mLogged.length, 'ארוחות שתועדו', r.mLogged)} ארוחות${r.mDraft.length ? ` (${Weekly.num(r.mDraft.length, 'להשלמה', r.mDraft, 'warn')} להשלמה)` : ''}</p>
        <p>${Weekly.num(r.wDone.length, 'פעילויות שבוצעו', r.wDone)} בוצעו · ${Weekly.num(r.wPart.length, 'בוצעו חלקית', r.wPart)} חלקית · ${Weekly.num(r.wSkip.length, 'דולגו', r.wSkip)} דולגו · ${Weekly.num(r.wNoRep.length, 'אין דיווח', r.wNoRep, 'warn')} <span class="unk">אין דיווח</span></p>
        <p class="hint">ימים עם תיעוד: ${r.withLog.length} מתוך ${r.days.length}${r.days.length - r.withLog.length ? ' · <span class="unk">מידע חלקי</span>' : ''}</p></section>
      <section class="card primary"><h3>🧪 מה בחרתי לנסות בשבוע הבא</h3>${chosen.length ? `<ul class="plain">${chosen.map(x => `<li>${U.esc(x.current)} ${Decisions.badge(x.status)}</li>`).join('')}</ul>` : '<p class="hint">עדיין לא נבחר שינוי.</p>'}<button class="pri" data-act="decNew" data-week="${nextWs}">בחירת שינוי לשבוע הבא</button></section></div>
    ${fb.map(x => `<p class="feedback">${x}</p>`).join('')}
    ${tb.length >= 2 ? `<section class="card insight"><p><strong>ב־${tb.length === 2 ? 'שתי' : tb.length} פעילויות השבוע כתבת שהשעה לא התאימה לך. רוצה לנסות שעה אחרת בשבוע הבא?</strong></p>
      <div class="row"><button class="pri" data-act="moveNextWeek" data-ids="${tb.map(w => w.id).join(',')}">שינוי שעה</button><button data-act="timeIdea" data-names="${U.esc(tbNames)}">שמירה כרעיון למועד אחר</button><button class="ghost" data-act="weeklyList" data-k="${Weekly.list('פעילויות שהשעה לא התאימה', tb)}">פתיחת הרשומות</button></div></section>` : ''}
    ${r.wSkip.length + r.wNoRep.length + r.wPart.length ? `<section class="card"><h2>פעילויות שלא בוצעו במלואן</h2>${r.wPart.concat(r.wSkip, r.wNoRep).map(w => `<div class="item row between"><span>${U.fmtLong(w.date)} <bdi>${w.time || ''}</bdi> · ${U.esc(w.name)} ${w.status === 'planned' ? '<span class="badge st-draft">אין דיווח</span>' : badge(w.status)}${w.skipReason ? ' · ' + U.esc(w.skipReason) : ''}</span>
      <span class="row">${w.status === 'planned' ? `<button class="sm" data-act="workoutForm" data-id="${w.id}">דיווח</button>` : ''}<button class="sm pri" data-act="moveNextWeek" data-id="${w.id}">העברה לשבוע הבא בשעה חדשה</button></span></div>`).join('')}</section>` : ''}
    ${p.manage.habits && r.habits.length ? `<section class="card"><h2>הרגלים</h2>${r.habits.map(x => `<div class="item"><div class="row between"><span>${U.esc(x.h.name)}</span><span>${x.n} מתוך ${x.h.weeklyTarget}</span></div>${Prog.bar(x.n, x.h.weeklyTarget)}</div>`).join('')}</section>` : ''}
    <section class="card"><div class="row between"><h2>השוואה</h2><select data-chg="weeklyCmp" aria-label="השוואה ל" style="width:auto">${opt(['prev','similar'], u.cmp, {prev:'לשבוע הקודם', similar:'לשבוע דומה (' + L.mode[r.mainMode] + ')'})}</select></div>
      ${cmp ? `<p class="hint">שבוע ההשוואה: ${U.fmt(cmp.a)} – ${U.fmt(cmp.b)} · אופי עיקרי: ${L.mode[cmp.mainMode]}</p><div class="tw"><table><thead><tr><th>מדד</th><th>התקופה הנוכחית</th><th>שבוע ההשוואה</th><th>הבדל</th></tr></thead><tbody>
        <tr><td>ארוחות שתועדו</td><td>${r.mLogged.length}</td><td>${cmp.mLogged.length}</td><td>${diff(r.mLogged.length, cmp.mLogged.length)}</td></tr>
        <tr><td>פעילויות שבוצעו (כולל חלקית)</td><td>${r.wDone.length + r.wPart.length}</td><td>${cmp.wDone.length + cmp.wPart.length}</td><td>${diff(r.wDone.length + r.wPart.length, cmp.wDone.length + cmp.wPart.length)}</td></tr>
        <tr><td>דקות פעילות</td><td>${U.r1(r.minutes)}</td><td>${U.r1(cmp.minutes)}</td><td>${diff(Math.round(r.minutes), Math.round(cmp.minutes))}</td></tr>
        <tr><td>ימים עם תיעוד</td><td>${r.withLog.length}</td><td>${cmp.withLog.length}</td><td>${diff(r.withLog.length, cmp.withLog.length)}</td></tr></tbody></table></div>` : '<p class="hint">לא נמצא שבוע דומה להשוואה.</p>'}</section>
    <section class="card"><h2>שלוש שאלות לסגירת השבוע</h2><form id="wq" onsubmit="return false"><label for="q-w">מה עבד?</label><input id="q-w" name="worked" value="${U.esc(rv.worked || '')}"><label for="q-h">מה היה קשה?</label><input id="q-h" name="hard" value="${U.esc(rv.hard || '')}">
      <label for="q-c">מה לשנות? <span class="hint">(יתווסף ל„מה ניסיתי” לשבוע הבא)</span></label><input id="q-c" name="change" value="${U.esc(rv.change || '')}"><p><button class="pri" data-act="weeklyQ">שמירת התשובות</button></p></form></section></div>
    <section class="card no-print"><h2>מכאן לשבוע הבא</h2><div class="row"><button class="pri" data-act="nextWeekDraft">פתיחת טיוטה לשבוע הבא</button><a class="btn" href="#ideas">תיבת הרעיונות (${(S.db.ideas || []).filter(i => i.status === 'open').length})</a><a class="btn" href="#decisions">מה ניסיתי</a><button data-act="shareSummary">שליחת סיכום מקוצר לאיש מקצוע…</button></div></section>`;
};
/* סיבת דילוג */
Act.workoutSkip = d => { const w = S.get('workouts', d.id);
  UI.modal({title:'דילוג על „' + w.name + '”', saveLabel:'סימון כדולג', body:`<fieldset><legend>למה? (לא חובה — עוזר בסיכום השבועי)</legend>${REASONS.map(x => `<label class="chk"><input type="radio" name="r" value="${x}"> ${x}</label>`).join('')}</fieldset>`,
    onSave(f){ const prev = U.clone(w), rr = f.querySelector('[name=r]:checked'); w.status = 'skipped'; w.doneMinutes = 0; w.skipReason = rr ? rr.value : ''; S.save(); UI.toast('הפעילות סומנה כדולגה.', {undo(){ S.upsert('workouts', prev); }}); }}); };
