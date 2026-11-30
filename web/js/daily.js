'use strict';
/* ---------- כללים מותנים (תכנון מותנה מראש) ---------- */
const Rules = {
  KINDS: {yeshiva:'כשאני ביום בישיבה', out:'כשאני מחוץ לבית', busy:'ביום עמוס', shabbat:'בשבת או בחג', regular:'ביום רגיל'},
  ACTIONS: {hall:'פתח את דיווח הארוחה במצב חדר אוכל', quick:'פתח את הדיווח הקצר בטקסט חופשי', recent:'פתח את הדיווח מהארוחות האחרונות', short:'הצע גרסה קצרה לפעילויות'},
  list(){ return S.db.rules || (S.db.rules = [{id:'r1', when:'yeshiva', then:'hall', on:true}, {id:'r2', when:'busy', then:'short', on:true}]); },
  mealMode(date){ const m = S.dayMode(date), r = Rules.list().find(x => x.on && x.when === m && ['hall','quick','recent'].includes(x.then)); return r ? r.then : null; },
  shortDay(date){ const m = S.dayMode(date); return Rules.list().some(x => x.on && x.when === m && x.then === 'short'); }
};
Act.ruleAdd = () => UI.modal({title:'כלל חדש', body:`<label for="rw">מתי</label><select id="rw" name="when">${opt(Object.keys(Rules.KINDS), 'yeshiva', Rules.KINDS)}</select><label for="rth">מה לעשות</label><select id="rth" name="then">${opt(Object.keys(Rules.ACTIONS), 'quick', Rules.ACTIONS)}</select>`,
  onSave(f){ Rules.list().push({id:U.uid(), when:UI.val(f, 'when'), then:UI.val(f, 'then'), on:true}); S.save(); UI.toast('הכלל נשמר. אפשר לשנות או לכבות אותו בכל עת.'); }});
Act.ruleToggle = (d, el) => { const r = Rules.list().find(x => x.id === d.id); r.on = el.checked; S.save(); App.render(); };
Act.ruleDel = d => { S.db.rules = Rules.list().filter(x => x.id !== d.id); S.save(); App.render(); };

/* ---------- מצב דיווח פשוט ---------- */
const Simple = { on(){ const u = S.p().simpleUntil; return !!u && u >= U.today(); } };
Act.simpleOn = () => UI.modal({title:'מצב „דיווח פשוט” לתקופה עמוסה', saveLabel:'הפעלה', body:`<p>במצב זה מוסתרים שדות מתקדמים, ומוצגים רק דיווח, סקירה קצרה ופעולה להמשך.</p><label for="su">עד תאריך</label><input id="su" type="date" name="until" value="${U.addDays(U.today(), 6)}">`,
  onSave(f){ S.db.profile.simpleUntil = UI.val(f, 'until'); S.save(); UI.toast('מצב דיווח פשוט פעיל עד ' + U.fmt(S.db.profile.simpleUntil) + '.'); }});
Act.simpleOff = () => { S.db.profile.simpleUntil = ''; S.save(); App.render(); UI.toast('חזרת לתצוגה המלאה.'); };

/* ---------- משוב והישגים ---------- */
const Fun = {
  BADGES: {log:['📝','דיווח ראשון'], log10:['📒','10 דיווחים'], plan:['🗓','תכננת שבוע'], summary:['🌙','סיכמת יום'], week:['🏁','סיכמת את השבוע ובחרת מה לשנות'], back:['👋','חזרת אחרי הפסקה'], complete:['✔','השלמת את היומן']},
  quiet(){ const p = S.p(); return p.quietMode || (p.quietUntil && p.quietUntil >= U.today()); },
  did(k){
    const a = S.db.achievements; if (k === 'log') { a.logCount = (a.logCount || 0) + 1; if (a.logCount >= 10 && !a.log10) Fun.award('log10'); }
    if (!a[k] && Fun.BADGES[k]) Fun.award(k); S.save();
  },
  award(k){ S.db.achievements[k] = Date.now(); if (Fun.quiet()) return; setTimeout(() => UI.toast(Fun.BADGES[k][0] + ' ' + Fun.BADGES[k][1]), 2600); },
  celebrate(msg){ if (Fun.quiet()) { UI.toast(msg); return; } const p = S.p(); UI.toast('✨ ' + msg);
    if (p.animations && !p.reduceMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const c = document.createElement('div'); c.className = 'confetti'; c.innerHTML = '🌿🍏✨🥕🌿'.split('').filter(x => x.trim()).map((e, i) => `<span style="--i:${i}">${e}</span>`).join(''); document.body.appendChild(c); setTimeout(() => c.remove(), 1600); } }
};

/* ---------- השלמות ---------- */
const Complete = {
  list(){ const t = U.today(), now = U.nowTime();
    const drafts = S.db.meals.filter(m => m.status === 'draft').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const late = tm => { const a = +tm.slice(0, 2) * 60 + +tm.slice(3), b = +now.slice(0, 2) * 60 + +now.slice(3); return b - a >= 120; };
    const overdue = S.db.meals.filter(m => m.status === 'planned' && (m.date < t || (m.date === t && m.time && late(m.time)))).concat(S.db.workouts.filter(w => w.status === 'planned' && w.date && w.date < t))
      .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    return {drafts, overdue};
  },
  count(){ const l = Complete.list(); return l.drafts.length + l.overdue.length; },
  next(afterId){ const ds = Complete.list().drafts; if (!ds.length) { UI.toast('אין עוד דיווחים להשלמה. כל הכבוד!'); Fun.did('complete'); App.render(); return; } Food.openMeal({id:ds[0].id, seq:true}); }
};
Act.seqStart = () => Complete.next();
Act.seqAll = () => { const M = UI.cur; M.allKnown = true; UI.submit(); if (UI.cur === M) M.allKnown = false; };
Act.seqNext = () => { const M = UI.cur, ds = Complete.list().drafts, i = ds.findIndex(x => x.id === M.draft.id); UI.close(); const n = ds[i + 1]; if (n) Food.openMeal({id:n.id, seq:true}); else { UI.toast('זה היה הדיווח האחרון ברשימה.'); App.render(); } };
Act.allKnown = d => { const m = S.get('meals', d.id), prev = U.clone(m); m.status = 'done'; m.incompleteKnown = true; S.save(); App.render(); UI.toast('הדיווח יצא מהרשימה ונשמר כפי שהוא.', {undo(){ S.upsert('meals', prev); }}); };
Act.noReport = d => { const x = S.get(d.coll, d.id), prev = U.clone(x); x.status = 'skipped'; x.skipReason = 'לא דווח'; S.save(); App.render(); UI.toast('סומן כדולג.', {undo(){ S.upsert(d.coll, prev); }}); };
Views.complete = () => {
  const l = Complete.list();
  return `<h1>✎ השלמות</h1><p class="sub">דיווחים חלקיים ופריטים מתוכננים שעבר זמנם. אפשר לעבור ביניהם ברצף, ולסמן „זה כל מה שאני זוכר” כדי להוציא דיווח מהרשימה.</p>
    <section class="card"><div class="row between"><h2>דיווחים להשלמה (${l.drafts.length})</h2>${l.drafts.length ? '<button class="pri" data-act="seqStart">השלמה ברצף ▶</button>' : ''}</div>
    ${l.drafts.map(m => `<div class="item"><div class="row between"><div class="grow"><div class="t">${U.fmtLong(m.date)} · ${L.meal[m.mealType]}</div><div class="m">${U.esc(Food.title(m))}</div></div>${badge('draft')}</div>
      <div class="row"><button class="sm pri" data-act="mealForm" data-id="${m.id}">השלמה</button><button class="sm" data-act="allKnown" data-id="${m.id}">זה כל מה שאני זוכר</button></div></div>`).join('') || '<div class="empty"><p>אין דיווחים שמחכים להשלמה.</p></div>'}</section>
    <section class="card"><h2>מתוכנן ועדיין בלי דיווח (${l.overdue.length})</h2><p class="hint">„דולג” = החלטת לא לבצע. „אין דיווח” = עדיין לא ידוע מה קרה.</p>
    ${l.overdue.map(x => { const isM = !!x.mealType, coll = isM ? 'meals' : 'workouts';
      return `<div class="item"><div class="row between"><div class="grow"><div class="t">${U.fmtLong(x.date)} · ${isM ? L.meal[x.mealType] + ' — ' + U.esc(Food.title(x)) : 'פעילות — ' + U.esc(x.name)}</div><div class="m">אין דיווח</div></div>${badge('planned')}</div>
      <div class="row">${isM ? `<button class="sm pri" data-act="mealStatus" data-id="${x.id}" data-st="done">אכלתי את המתוכנן</button><button class="sm" data-act="mealForm" data-id="${x.id}">דיווח אחר</button>` : `<button class="sm pri" data-act="workoutDone" data-id="${x.id}">בוצע</button><button class="sm" data-act="workoutForm" data-id="${x.id}">בוצע חלקית / פרטים</button>`}
      <button class="sm" data-act="${isM ? 'mealStatusRaw' : 'workoutSkip'}" data-id="${x.id}" data-st="skipped">דולג</button></div></div>`; }).join('') || '<div class="empty"><p>אין פריטים פתוחים.</p></div>'}</section>`;
};

/* ---------- „יש לי חצי דקה” ---------- */
Views.quick = () => {
  const t = App.ctxDate();
  return `<h1>⏱ יש לי חצי דקה</h1><p class="sub">שלושה דברים קצרים ל${U.fmtLong(t)}. כל שדה לא חובה.</p><form id="qf" class="card" onsubmit="return false">
    <label for="q1">מה אכלתי? <span class="hint">(טקסט חופשי)</span></label><div class="row"><select name="mt" aria-label="ארוחה" style="width:auto">${opt(Object.keys(L.meal), Food.guessType(), L.meal)}</select><input id="q1" name="meal" class="grow" placeholder="לדוגמה: מרק ולחם בחדר האוכל"></div>
    <label for="q2">פעילות שעשיתי</label><div class="row"><input id="q2" name="act" class="grow" placeholder="לדוגמה: הליכה"><input name="min" inputmode="numeric" aria-label="דקות" placeholder="דקות" style="width:100px"></div>
    <fieldset><legend>איך אני מרגיש? (אנרגיה)</legend><div class="seg">${[1,2,3,4,5].map(i => `<label class="chk"><input type="radio" name="en" value="${i}"> ${i}</label>`).join('')}</div></fieldset>
    <button class="pri" data-act="quickSave">שמירה</button></form>`;
};
Act.quickSave = () => {
  const f = document.getElementById('qf'); if (f.dataset.busy) return; f.dataset.busy = 1;
  const t = App.ctxDate(), meal = f.elements.meal.value.trim(), act = f.elements.act.value.trim(), en = U.num((f.querySelector('[name=en]:checked') || {}).value), made = [];
  if (meal) { const m = {id:U.uid(), date:t, mealType:f.elements.mt.value, time: t === U.today() ? U.nowTime() : '', status:'done', mode:'quick', text:meal, items:[], circ:[], createdAt:Date.now()}; S.db.meals.push(m); made.push(['meals', m.id]); }
  if (act) { const a = S.db.activities.find(x => U.norm(x.name) === U.norm(act)); const w = {id:U.uid(), date:t, time:U.nowTime(), activityId:a ? a.id : '', name:a ? a.name : act, type:a ? a.type : 'other', status:'done', plannedMinutes:null, doneMinutes:U.num(f.elements.min.value) || 0}; S.db.workouts.push(w); made.push(['workouts', w.id]); }
  if (en) { let fl = S.db.feelings.find(x => x.date === t); if (!fl) { fl = {id:U.uid(), date:t, sleep:null, energy:null, hunger:null, note:''}; S.db.feelings.push(fl); made.push(['feelings', fl.id]); } fl.energy = en; }
  if (!made.length && !en) { delete f.dataset.busy; UI.toast('לא מולא שום שדה.'); return; }
  S.save(); Fun.did('log'); location.hash = '#today';
  UI.toast('נשמר: ' + [meal && 'ארוחה', act && 'פעילות', en && 'תחושה'].filter(Boolean).join(', ') + ' ל' + U.dayName(t) + '.', {undo(){ made.forEach(x => S.remove(x[0], x[1])); }});
};

/* ---------- „מה מתאים לי כרגע?” ---------- */
const NowWhat = {
  OPTS: [['unavailable','🍽','האוכל שתכננתי לא זמין'],['lesstime','⏳','יש לי פחות זמן ממה שחשבתי'],['hall','🍲','אני בחדר אוכל'],['away','👋','לא נכנסתי כמה ימים'],['shop','🛒','אני הולך לסופר'],['close','🌙','אני רוצה לסגור את היום'],['ask','💬','יש לי שאלה למאמן']],
  card(){ return `<section class="card nowwhat"><h2>🧭 מה מתאים לי כרגע?</h2><div class="grid g3">${NowWhat.OPTS.map(o => `<button class="choice" data-act="nowWhat" data-k="${o[0]}"><span aria-hidden="true">${o[1]}</span> ${o[2]}</button>`).join('')}</div></section>`; }
};
Act.nowWhat = d => {
  const t = U.today();
  if (d.k === 'hall') return Food.openMeal({mode:'hall'});
  if (d.k === 'close') { location.hash = '#daysum'; return; }
  if (d.k === 'shop') { location.hash = '#food/basket'; return; }
  if (d.k === 'away') return Act.backAfterBreak();
  if (d.k === 'ask') return Share.askCoach();
  if (d.k === 'unavailable') {
    const ms = S.db.meals.filter(m => m.date === t && m.status === 'planned');
    if (!ms.length) return UI.modal({title:'האוכל שתכננתי לא זמין', body:`<p>אין ארוחה מתוכננת להיום. אפשר לתעד את מה שנאכל בפועל.</p>`, footer:'<button type="button" class="pri" data-act="mealForm" data-mode="quick">דיווח חופשי</button>'});
    return UI.modal({title:'האוכל שתכננתי לא זמין', body:`<p class="sub">בחרו את הארוחה, ויוצגו החלופות ששמרת — או דיווח חופשי של מה שנאכל.</p>${ms.map(m => `<div class="item"><div class="t">${L.meal[m.mealType]} — ${U.esc(Food.title(m))}</div><div class="row"><button type="button" class="sm pri" data-act="mealSwap" data-id="${m.id}">חלופות שמורות</button><button type="button" class="sm" data-act="mealForm" data-id="${m.id}" data-mode="quick">דיווח חופשי במקומה</button></div></div>`).join('')}`});
  }
  if (d.k === 'lesstime') {
    const ws = S.db.workouts.filter(w => w.date === t && w.status === 'planned');
    return UI.modal({title:'יש לי פחות זמן', body: ws.length ? ws.map(w => { const a = S.get('activities', w.activityId), alt = a && a.altId && S.get('activities', a.altId);
      return `<div class="item"><div class="t">${w.time || ''} ${U.esc(w.name)} · ${w.plannedMinutes || '?'} דק׳</div><div class="row">${a && a.shortMinutes && !w.short ? `<button type="button" class="sm pri" data-act="planShort" data-id="${w.id}">גרסה קצרה שמורה (${a.shortMinutes} דק׳)</button>` : ''}${alt ? `<button type="button" class="sm" data-act="planAlt" data-id="${w.id}">חלופה: ${U.esc(alt.name)}</button>` : ''}<button type="button" class="sm" data-act="itemMenu" data-coll="workouts" data-id="${w.id}">שינוי מועד</button></div>
      ${!(a && a.shortMinutes) && !alt ? '<p class="hint">לפעילות זו לא נשמרה גרסה קצרה. אפשר לשנות מועד או לתעד מה שבוצע בפועל.</p>' : ''}</div>`; }).join('') : '<p>אין פעילות מתוכננת להיום. אפשר לתעד פעילות קצרה שבוצעה.</p>', footer:'<button type="button" data-act="workoutForm">תיעוד מה שבוצע</button>'});
  }
};
Act.backAfterBreak = () => {
  const last = S.db.meals.concat(S.db.workouts).filter(isLogged).map(x => x.date).sort().pop();
  UI.modal({title:'ברוך שובך', body:`<p>${last ? 'הדיווח האחרון היה ב' + U.fmtLong(last) + '.' : 'עדיין אין דיווחים.'} אין צורך להשלים הכול.</p>
    <div class="grid g3"><button type="button" class="big pri" data-act="breakToday"><span class="ic" aria-hidden="true">☀️</span>להתחיל מהיום</button><button type="button" class="big" data-act="breakRecall"><span class="ic" aria-hidden="true">🧠</span>להשלים רק מה שזוכרים</button><button type="button" class="big" data-act="breakTpl"><span class="ic" aria-hidden="true">📋</span>להמשיך תבנית קודמת</button></div>`});
};
Act.breakToday = () => { S.db.meals.filter(m => m.status === 'planned' && m.date < U.today()).forEach(m => { m.status = 'skipped'; m.skipReason = 'תקופת הפסקה'; }); S.db.workouts.filter(w => w.status === 'planned' && w.date && w.date < U.today()).forEach(w => { w.status = 'skipped'; w.skipReason = 'תקופת הפסקה'; }); S.save(); Fun.did('back'); UI.close(); location.hash = '#today'; App.render(); UI.toast('מתחילים מהיום. פריטים ישנים שלא דווחו סומנו כ„תקופת הפסקה”.'); };
Act.breakRecall = () => { UI.close(); Fun.did('back'); location.hash = '#complete'; };
Act.breakTpl = () => { UI.close(); Fun.did('back'); location.hash = '#food/week'; setTimeout(() => Act.weekApplyTpl(), 50); };

/* ---------- סיכום יומי ---------- */
const DaySum = {
  HARD: ['לא היה זמן','השעה לא התאימה','האוכל לא היה זמין','עייפות','אירוע או נסיעה','שום דבר מיוחד'],
  HELP: ['להכין אוכל מראש','לקבוע פעילות קצרה','לתכנן ארוחה אחת קבועה','ללכת לישון מוקדם יותר','לדווח מייד אחרי הארוחה'],
  GOOD: ['דיווחתי בזמן','הייתה פעילות','אכלתי מסודר','שתיתי מים','נשארתי רגוע'],
  date(){ const h = new Date().getHours(); return DaySum.d || (h < 4 ? U.addDays(U.today(), -1) : U.today()); },
  get(d){ return S.db.daySummaries[d] || (S.db.daySummaries[d] = {date:d, step:0, hard:[], help:[], good:[], goodText:'', tomorrow:'', kind:'', saved:false}); }
};
Act.daysumDate = (d, el) => { DaySum.d = el.value || null; App.render(); };
Act.daysumYesterday = () => { DaySum.d = U.addDays(U.today(), -1); App.render(); };
Act.daysumStep = d => { const s = DaySum.get(DaySum.date()); DaySum.read(s); s.step = Math.max(0, Math.min(3, s.step + +d.n)); S.save(); App.render(); };
DaySum.read = s => { const f = document.getElementById('dsf'); if (!f) return;
  if (f.querySelector('[name=hard]')) { s.hard = UI.multi(f, 'hard'); s.hardText = f.elements.hardText.value; }
  if (f.querySelector('[name=help]')) { s.help = UI.multi(f, 'help'); s.tomorrow = f.elements.tomorrow.value; }
  if (f.querySelector('[name=good]')) { s.good = UI.multi(f, 'good'); s.goodText = f.elements.goodText.value; s.kind = (f.querySelector('[name=kind]:checked') || {}).value || ''; } };
Act.daysumSave = () => { const s = DaySum.get(DaySum.date()); DaySum.read(s); s.saved = true; s.savedAt = Date.now(); S.save(); Fun.did('summary'); DaySum.d = null; location.hash = '#today'; Fun.celebrate('סיכמת את היום. ' + (s.tomorrow ? 'ההערה למחר תופיע במסך הבית.' : '')); };
Act.daysumDraft = () => { const s = DaySum.get(DaySum.date()); DaySum.read(s); S.save(); UI.toast('הסיכום נשמר כטיוטה. אפשר לחזור אליו מתי שרוצים.'); };
Act.voiceRec = async d => {
  const date = DaySum.date();
  if (Act._rec) { Act._rec.stop(); return; }
  try { const st = await navigator.mediaDevices.getUserMedia({audio:true}); const r = new MediaRecorder(st), ch = []; Act._rec = r;
    r.ondataavailable = e => ch.push(e.data); r.onstop = () => { st.getTracks().forEach(t => t.stop()); Act._rec = null; const fr = new FileReader(); fr.onload = () => { S.db.voiceNotes[date] = {data:fr.result, at:Date.now()}; S.save(); App.render(); UI.toast('ההקלטה נשמרה במכשיר בלבד.'); }; fr.readAsDataURL(new Blob(ch, {type:r.mimeType})); };
    r.start(); setTimeout(() => { if (r.state === 'recording') r.stop(); }, 60000); App.render(); UI.toast('מקליט… (עד דקה). לחיצה נוספת עוצרת.');
  } catch(e){ UI.toast('לא ניתן להקליט במכשיר זה או שההרשאה לא ניתנה. אפשר לכתוב הערה במקום.'); }
};
Act.voiceDel = () => { delete S.db.voiceNotes[DaySum.date()]; S.save(); App.render(); UI.toast('ההקלטה נמחקה.'); };
Views.daysum = () => {
  const d = DaySum.date(), s = DaySum.get(d), ms = S.db.meals.filter(m => m.date === d), ws = S.db.workouts.filter(w => w.date === d), hs = S.db.habitLog.filter(l => l.date === d);
  const steps = ['מה בוצע', 'מה היה קשה', 'מה יעזור מחר', 'סיום'];
  const ck = (name, list, sel) => `<div class="row">${list.map(x => `<label class="chk chip"><input type="checkbox" name="${name}" value="${U.esc(x)}"${(sel || []).includes(x) ? ' checked' : ''}> ${U.esc(x)}</label>`).join('')}</div>`;
  let body;
  if (s.step === 0) {
    const missing = ms.filter(m => m.status === 'draft' || m.status === 'planned').concat(ws.filter(w => w.status === 'planned'));
    body = `<h2>1. מה בוצע — מה שכבר ידוע מהיומן</h2><p class="hint">לחיצה על פריט פותחת אותו לתיקון.</p>
      <ul class="plain">${ms.filter(isLogged).map(m => `<li><button class="link" data-act="mealForm" data-id="${m.id}">🍽 ${L.meal[m.mealType]}: ${U.esc(Food.title(m))}</button> ${badge(m.status)}</li>`).join('')}
      ${ws.filter(isLogged).map(w => `<li><button class="link" data-act="workoutForm" data-id="${w.id}">🚶 ${U.esc(w.name)} · ${w.doneMinutes || 0} דק׳</button> ${badge(w.status)}</li>`).join('')}
      ${hs.filter(l => l.status === 'done').map(l => { const h = S.get('habits', l.habitId); return h ? `<li>✅ ${U.esc(h.name)}</li>` : ''; }).join('')}</ul>
      ${!ms.filter(isLogged).length && !ws.filter(isLogged).length ? '<p>לא נרשם עדיין דבר ביום זה. אפשר להוסיף עכשיו:</p>' : ''}
      ${missing.length ? `<h3>מה חסר ביומן</h3>${missing.map(x => x.mealType ? `<div class="row"><span>${L.meal[x.mealType]}: ${U.esc(Food.title(x))} ${badge(x.status)}</span><button class="sm" data-act="mealForm" data-id="${x.id}">השלמה</button>${x.status === 'planned' ? `<button class="sm ghost" data-act="mealStatusRaw" data-id="${x.id}" data-st="skipped">דילוג</button>` : ''}</div>`
        : `<div class="row"><span>${U.esc(x.name)} ${badge(x.status)}</span><button class="sm" data-act="workoutForm" data-id="${x.id}">עדכון</button><button class="sm ghost" data-act="workoutSkip" data-id="${x.id}">דילוג</button></div>`).join('')}` : ''}
      <div class="row"><button class="sm" data-act="mealForm" data-date="${d}">+ ארוחה</button><button class="sm" data-act="workoutForm" data-date="${d}">+ פעילות</button></div>`;
  } else if (s.step === 1) body = `<h2>2. מה היה קשה?</h2>${ck('hard', DaySum.HARD, s.hard)}<label for="ht">במילים שלי <span class="hint">(לא חובה)</span></label><input id="ht" name="hardText" value="${U.esc(s.hardText || '')}">`;
  else if (s.step === 2) body = `<h2>3. מה יעזור מחר?</h2>${ck('help', DaySum.HELP, s.help)}<label for="tm">הערה למחר — תוצג במסך הבית</label><input id="tm" name="tomorrow" value="${U.esc(s.tomorrow || '')}" placeholder="לדוגמה: להוציא את הקופסה מהמקפיא בערב">`;
  else body = `<h2>סיום</h2><h3>דבר אחד שהלך טוב</h3>${ck('good', DaySum.GOOD, s.good)}<input name="goodText" aria-label="דבר שהלך טוב במילים שלי" placeholder="או במילים שלי" value="${U.esc(s.goodText || '')}">
    <fieldset><legend>איזה יום זה היה?</legend><label class="chk"><input type="radio" name="kind" value="regular"${s.kind === 'regular' ? ' checked' : ''}> יום רגיל</label><label class="chk"><input type="radio" name="kind" value="unusual"${s.kind === 'unusual' ? ' checked' : ''}> יום חריג</label></fieldset>
    <h3>הקלטת הערה קצרה <span class="hint">(לא חובה, נשמרת במכשיר בלבד)</span></h3>${S.db.voiceNotes[d] ? `<audio controls src="${S.db.voiceNotes[d].data}"></audio> <button class="sm ghost" data-act="voiceDel">מחיקת ההקלטה</button>` : `<button class="sm" data-act="voiceRec">${Act._rec ? '⏹ עצירת הקלטה' : '🎙 הקלטה'}</button>`}`;
  return `<h1>🌙 סיכום היום</h1><div class="row between"><p class="sub">${U.fmtLong(d)}${d !== U.today() ? ' (אתמול)' : ''} · שלב ${s.step + 1} מתוך 4: ${steps[s.step]}</p>
    <div class="row">${d === U.today() ? '<button class="sm ghost" data-act="daysumYesterday">סיכום אתמול</button>' : ''}<input type="date" aria-label="תאריך הסיכום" value="${d}" data-chg="daysumDate" style="width:auto"></div></div>
    <div class="progressdots" aria-hidden="true">${steps.map((x, i) => `<span class="${i <= s.step ? 'on' : ''}"></span>`).join('')}</div>
    <form id="dsf" class="card" onsubmit="return false">${body}</form>
    <div class="row">${s.step > 0 ? '<button class="ghost" data-act="daysumStep" data-n="-1">חזרה</button>' : ''}${s.step < 3 ? '<button class="pri" data-act="daysumStep" data-n="1">המשך</button><button class="ghost" data-act="daysumStep" data-n="1">דילוג על השאלה</button>' : '<button class="pri" data-act="daysumSave">סיום הסיכום</button>'}<button class="ghost" data-act="daysumDraft">שמירה כטיוטה</button></div>`;
};

/* ---------- הקשר תאריך, כפתור דיווח גלובלי ---------- */
Act.fabReport = () => { const d = App.ctxDate(); Food.openMeal({date:d, status: d > U.today() ? 'planned' : 'done'}); };
Act.gotoDay = d => { Food.ui.date = d.date; location.hash = '#food/diary'; App.render(); };
Act.privToggle = () => { App.priv = !App.priv; App.render(); UI.toast(App.priv ? 'מצב פרטי: מספרים והערות אישיות מוסתרים במסכים.' : 'מצב פרטי כבוי.'); };
Act.dismissResume = () => { S.db.resume = null; S.save(); App.render(); };
Act.dismissChanges = () => { S.db.profile.lastSeenChanges = Date.now(); S.save(); App.render(); };
