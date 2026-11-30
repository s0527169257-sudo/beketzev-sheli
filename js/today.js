'use strict';
const Habit = {
  log(hid, date){ return S.db.habitLog.find(l => l.habitId === hid && l.date === date); },
  weekDone(hid, ws){ const we = U.addDays(ws, 6); return S.db.habitLog.filter(l => l.habitId === hid && l.status === 'done' && l.date >= ws && l.date <= we).length; },
  set(hid, date, status, time){
    const ex = Habit.log(hid, date), prev = ex ? U.clone(ex) : null;
    const l = ex || {id:U.uid(), habitId:hid, date}; l.status = status; l.time = time || ''; S.upsert('habitLog', l);
    App.render();
    UI.toast('ההרגל עודכן: ' + L.status[status] + (time ? ' לשעה ' + time : ''), {undo(){ if (prev) S.upsert('habitLog', prev); else S.remove('habitLog', l.id); }});
  },
  row(h, date){
    const l = Habit.log(h.id, date), n = Habit.weekDone(h.id, U.weekStart(date));
    return `<div class="item"><div class="row between"><div class="grow"><div class="t">${U.esc(h.name)}</div><div class="m">השבוע: ${n} מתוך ${h.weeklyTarget}${h.time ? ' · שעה רגילה: ' + h.time : ''}</div></div>
      ${l ? badge(l.status) + (l.status === 'postponed' && l.time ? `<span class="m">ל־${l.time}</span>` : '') : '<span class="m">טרם עודכן היום</span>'}</div>
      <div class="row" style="margin-top:6px"><button class="sm ${l && l.status === 'done' ? '' : 'pri'}" data-act="habitSet" data-id="${h.id}" data-st="done" data-date="${date}">✔ בוצע</button><button class="sm" data-act="habitPostpone" data-id="${h.id}" data-date="${date}">⏰ דחייה לשעה אחרת</button><button class="sm" data-act="habitSet" data-id="${h.id}" data-st="skipped" data-date="${date}">⤼ דילוג</button></div></div>`;
  }
};
Act.habitSet = d => { Habit.set(d.id, d.date, d.st); if (UI.cur) UI.close(); };
Act.habitPostpone = d => UI.modal({title:'דחיית ההרגל לשעה אחרת', saveLabel:'דחייה', body:`<label for="hp">לאיזו שעה?</label><input id="hp" type="time" name="time" value="${U.nowTime()}">`, onSave(f){ const t = UI.val(f, 'time'); if (!t) return false; Habit.set(d.id, d.date, 'postponed', t); }});
Act.habitQuick = () => { const hs = S.db.habits.filter(h => !h.archived);
  UI.modal({title:'עדכון הרגל', body: hs.length ? hs.map(h => Habit.row(h, U.today())).join('') : '<p>עדיין לא הוגדרו הרגלים.</p>', footer:'<button type="button" data-act="habitForm">+ הרגל חדש</button>'}); };
Act.habitForm = d => {
  const ex = d.id ? S.get('habits', d.id) : null, h = ex ? U.clone(ex) : {id:U.uid(), name:'', weeklyTarget:3, time:'', archived:false};
  UI.modal({title: ex ? 'עריכת הרגל' : 'הרגל חדש', body:`<label for="hn">שם ההרגל</label><input id="hn" name="name" value="${U.esc(h.name)}" placeholder="לדוגמה: לשתות מים בבוקר">
    <label for="hw">יעד שבועי (מספר פעמים)</label><input id="hw" name="target" inputmode="numeric" value="${h.weeklyTarget}"><label for="ht">שעה רגילה <span class="hint">(לא חובה)</span></label><input id="ht" type="time" name="time" value="${h.time || ''}">`,
    onSave(f){ h.name = UI.val(f, 'name'); if (!h.name) { UI.toast('יש לתת שם להרגל.'); return false; } h.weeklyTarget = Math.max(1, Math.round(U.num(UI.val(f, 'target')) || 1)); h.time = UI.val(f, 'time'); S.upsert('habits', h); UI.toast('ההרגל נשמר.'); }});
};
Act.setMode = d => { const t = U.today(); S.db.dayModes[t] = d.m; S.save(); App.render(); UI.toast('מצב היום: ' + L.mode[d.m] + '. ההצעות עודכנו; הרישומים שכבר בוצעו נשארו כפי שהם.'); };
Act.logActivity = () => {
  const ws = S.db.workouts.filter(w => w.date === U.today() && w.status === 'planned');
  if (!ws.length) return Actv.openWorkout({});
  UI.modal({title:'רישום פעילות', body:`<h3>פעילות מתוכננת להיום</h3>${ws.map(Actv.row).join('')}`, footer:'<button type="button" class="pri" data-act="workoutForm">+ פעילות ספונטנית</button>'});
};
Act.changePlan = () => {
  const t = U.today(), ms = S.db.meals.filter(m => m.date === t && m.status === 'planned'), ws = S.db.workouts.filter(w => w.date === t && w.status === 'planned');
  UI.modal({title:'שינוי התוכנית להיום', body:`<h3>ארוחות מתוכננות</h3>${ms.map(m => `<div class="item"><div class="t">${L.meal[m.mealType]} — ${U.esc(Food.title(m))}</div><div class="row"><button type="button" class="sm pri" data-act="mealSwap" data-id="${m.id}">בחירת ארוחה חלופית</button><button type="button" class="sm" data-act="moveItem" data-coll="meals" data-id="${m.id}">הזזה</button></div></div>`).join('') || '<p class="sub">אין ארוחות מתוכננות להיום.</p>'}
    <h3>פעילויות מתוכננות</h3>${ws.map(w => { const a = S.get('activities', w.activityId), alt = a && a.altId && S.get('activities', a.altId);
      return `<div class="item"><div class="t">${w.time || ''} — ${U.esc(w.name)}${w.short ? ' (גרסה קצרה)' : ''}</div><div class="row"><button type="button" class="sm pri" data-act="moveItem" data-coll="workouts" data-id="${w.id}">הזזה לשעה או ליום אחר</button>
      ${a && a.shortMinutes && !w.short ? `<button type="button" class="sm" data-act="planShort" data-id="${w.id}">מעבר לגרסה הקצרה (${a.shortMinutes} דק׳)</button>` : ''}${alt ? `<button type="button" class="sm" data-act="planAlt" data-id="${w.id}">החלפה לחלופה: ${U.esc(alt.name)}</button>` : ''}</div></div>`; }).join('') || '<p class="sub">אין פעילויות מתוכננות להיום.</p>'}`});
};
Act.planShort = d => { UI.close(); Act.workoutShort(d); };
Act.planAlt = d => { const w = S.get('workouts', d.id), prev = U.clone(w), alt = S.get('activities', S.get('activities', w.activityId).altId); Object.assign(w, {activityId:alt.id, name:alt.name, type:alt.type, plannedMinutes:alt.minutes, short:false}); S.save(); UI.close(); App.render(); UI.toast('הפעילות הוחלפה ל„' + alt.name + '”.', {undo(){ S.upsert('workouts', prev); }}); };
Act.mealSwap = d => {
  const m = S.get('meals', d.id), p = S.p(), busy = S.dayMode(m.date) === 'busy';
  const avoid = (p.avoid || '').split(/[,،\n]/).map(U.norm).filter(Boolean), bad = s => avoid.some(a => U.norm(s).includes(a));
  const kos = p.kosherPref; // העדפת סוג ארוחה (אופציונלי)
  let alts = S.db.templates.filter(t => !t.archived && t.mealType === m.mealType && t.id !== m.templateId).map(t => ({kind:'tpl', id:t.id, name:t.name, info:'תבנית ארוחה', prep:0, cost:null, text:t.name + ' ' + (t.items || []).map(i => i.name).join(' ')}))
    .concat(S.db.recipes.filter(r => !r.archived && r.id !== m.recipeId && (r.mealType === m.mealType || m.mealType !== 'breakfast' && r.mealType !== 'breakfast')).map(r => ({kind:'rec', id:r.id, name:r.name, prep:r.prepMinutes || 0, cost:r.cost,
      info:`מתכון · ${r.tags.join(', ')} · ${r.prepMinutes == null ? 'זמן הכנה לא ידוע' : r.prepMinutes + ' דק׳ הכנה'}${r.cost != null ? ' · כ־' + U.r1(r.cost / r.servings) + ' ₪ למנה' : ''}`, text:r.name + ' ' + r.ingredients.map(i => i.name).join(' ') + ' ' + r.tags.join(' ')})));
  alts = alts.filter(a => !bad(a.text) && (!kos || a.kind === 'tpl' || a.text.includes(kos)));
  if (busy) alts = alts.filter(a => a.prep <= 15);
  alts.sort((a, b) => a.prep - b.prep);
  UI.modal({title:'ארוחה חלופית ל' + L.meal[m.mealType], body:`<p class="sub">החלופות מסוננות לפי סוג הארוחה, המאכלים שביקשת להימנע מהם${busy ? ' וזמן הכנה קצר (יום עמוס)' : ''}, וממוינות לפי זמן הכנה.</p>
    ${alts.map(a => `<div class="item"><div class="row between"><div class="grow"><div class="t">${U.esc(a.name)}</div><div class="m">${U.esc(a.info)}</div></div><button type="button" class="sm pri" data-act="mealSwapDo" data-id="${m.id}" data-kind="${a.kind}" data-src="${a.id}">בחירה</button></div></div>`).join('') || '<p>לא נמצאו חלופות מתאימות במאגר. אפשר להוסיף תבניות ומתכונים במסך „אוכל”.</p>'}`});
};
Act.mealSwapDo = d => {
  const m = S.get('meals', d.id), prev = U.clone(m);
  const n = d.kind === 'tpl' ? Food.fromTemplate(S.get('templates', d.src), m.date, m.status, m.mealType) : Food.fromRecipe(S.get('recipes', d.src), m.date, m.mealType, 1, S.get('recipes', d.src).servings, m.status);
  n.id = m.id; n.time = m.time; S.upsert('meals', n); UI.close(); App.render(); UI.toast('הארוחה הוחלפה ל„' + Food.title(n) + '”.', {undo(){ S.upsert('meals', prev); }});
};
Act.feelForm = d => {
  const date = d.date || U.today(), ex = S.db.feelings.find(f => f.date === date), fl = ex ? U.clone(ex) : {id:U.uid(), date, sleep:null, energy:null, hunger:null, note:''};
  const sc = (n, v) => `<select id="${n}" name="${n}"><option value="">לא צוין</option>${[1,2,3,4,5].map(i => `<option${v === i ? ' selected' : ''}>${i}</option>`).join('')}</select>`;
  UI.modal({title:'תחושה כללית — ' + U.fmtLong(date), body:`<label for="fd">תאריך</label><input id="fd" type="date" name="date" value="${date}">
    <label for="fsl">שעות שינה</label><input id="fsl" name="sleep" inputmode="decimal" value="${fl.sleep == null ? '' : fl.sleep}">
    <div class="grid g2"><div><label for="energy">אנרגיה (1 נמוכה – 5 גבוהה)</label>${sc('energy', fl.energy)}</div><div><label for="hunger">רעב (1 נמוך – 5 גבוה)</label>${sc('hunger', fl.hunger)}</div></div>
    <label for="fno">הערה אישית</label><input id="fno" name="note" value="${U.esc(fl.note || '')}">`,
    onSave(f){ const dt = UI.val(f, 'date') || date; const other = S.db.feelings.find(x => x.date === dt && x.id !== fl.id); if (other) fl.id = other.id;
      Object.assign(fl, {date:dt, sleep:U.num(UI.val(f, 'sleep')), energy:U.num(UI.val(f, 'energy')), hunger:U.num(UI.val(f, 'hunger')), note:UI.val(f, 'note')}); S.upsert('feelings', fl); UI.toast('התחושה נשמרה.'); }});
};

Views.today = () => {
  const t = U.today(), p = S.p(), mode = S.dayMode(t), now = U.nowTime(), mg = p.manage;
  const meals = S.db.meals.filter(m => m.date === t).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const works = S.db.workouts.filter(w => w.date === t).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const habits = S.db.habits.filter(h => !h.archived);
  // הדבר הקרוב
  const cand = [];
  if (mg.meals) { meals.filter(m => m.status === 'planned' && m.time).forEach(m => cand.push({time:m.time, text:L.meal[m.mealType] + ' — ' + Food.title(m)}));
    Object.keys(L.meal).forEach(k => { if (p.mealTimes[k] && !meals.some(m => m.mealType === k)) cand.push({time:p.mealTimes[k], text:L.meal[k]}); }); }
  if (mg.activity) works.filter(w => w.status === 'planned' && w.time).forEach(w => cand.push({time:w.time, text:'פעילות — ' + w.name}));
  cand.sort((a, b) => a.time.localeCompare(b.time));
  const next = cand.find(c => c.time >= now) || null;
  const order = (p.homeOrder || []).slice(); ['meals','activity','habits','tips','feeling'].forEach(k => { if (!order.includes(k)) order.push(k); });
  const cards = {
    meals(){ if (!mg.meals) return '';
      let rows = '';
      Object.keys(L.meal).forEach(k => { const ms = meals.filter(m => m.mealType === k);
        if (ms.length) rows += ms.map(Food.mealRow).join('');
        else if (p.mealTimes[k]) rows += `<div class="item"><div class="row between"><div class="grow"><div class="t">${L.meal[k]} · ${p.mealTimes[k]}</div><div class="m">טרם נרשמה</div></div><button class="sm" data-act="mealForm" data-type="${k}">רישום</button></div></div>`; });
      const rec = Food.recents(4), tp = S.db.templates.filter(x => !x.archived).slice(0, 3);
      return `<section class="card"><h2>🥗 הארוחות של היום</h2>${Food.daySummary(t, true)}${rows}
        ${rec.length || tp.length ? `<h3>רישום בלחיצה אחת</h3><div class="row">${tp.map(x => `<button class="sm" data-act="quickLog" data-tpl="${x.id}">📋 ${U.esc(x.name)}</button>`).join('')}${rec.map(m => `<button class="sm ghost" data-act="quickLog" data-id="${m.id}">↻ ${U.esc(Food.title(m).slice(0, 32))}</button>`).join('')}</div><p class="hint">נרשם מייד להיום, עם הכמויות מהפעם הקודמת. אחרי הרישום אפשר לתקן.</p>` : ''}</section>`; },
    activity(){ if (!mg.activity) return '';
      const trainDay = (p.trainDays || []).includes(U.dow(t));
      const sug = S.db.activities.filter(a => !a.archived && (a.minutes <= (p.freeMinutes || 20) || (mode === 'busy' && a.shortMinutes))).slice(0, 3);
      return `<section class="card"><h2>🚶 הפעילות של היום</h2>${works.map(Actv.row).join('') || `<p class="sub">${trainDay ? 'היום הוא אחד הימים שסימנת כנוחים לפעילות. ' : ''}לא נקבעה פעילות להיום.</p>
        ${sug.length ? `<div class="row">${sug.map(a => `<button class="sm" data-act="workoutForm" data-aid="${a.id}" data-status="planned">+ ${U.esc(a.name)} (${mode === 'busy' && a.shortMinutes ? a.shortMinutes : a.minutes} דק׳)</button>`).join('')}</div>` : ''}`}
        ${S.db.session ? '<p><a class="btn pri" href="#activity/run">⏱ חזרה לאימון הפעיל</a></p>' : ''}</section>`; },
    habits(){ if (!mg.habits) return '';
      return `<section class="card"><div class="row between"><h2>✅ ההרגלים שלי</h2><button class="sm ghost" data-act="habitForm">+ הרגל חדש</button></div>${habits.map(h => Habit.row(h, t)).join('') || '<p class="sub">עדיין לא הוגדרו הרגלים. אפשר להתחיל בהרגל קטן אחד.</p>'}</section>`; },
    tips(){
      const y = U.addDays(t, -1), retroDay = mode === 'shabbat' ? t : (S.dayMode(y) === 'shabbat' ? y : null);
      const txt = {regular:'יום רגיל: ההצעות לפי התכנון והשעות שהגדרת.',
        busy:'יום עמוס: מוצעות גרסאות קצרות של הפעילויות וחלופות עם זמן הכנה קצר. הרישומים שכבר בוצעו נשארים.',
        yeshiva:'יום בישיבה: רישום ארוחה ייפתח במצב „חדר אוכל” — אפשר לרשום מה הוגש ומה נאכל בפועל, גם בלי כמות מדויקת.',
        out:'מחוץ לבית: רישום מהיר בטקסט חופשי, ופעילויות שאינן דורשות ציוד.',
        shabbat:'שבת או חג: התזכורות מושתקות היום. אפשר לתכנן מראש ולתעד בדיעבד במוצאי שבת.'}[mode];
      let btn = '';
      if (mode === 'busy') { const ws = works.filter(w => w.status === 'planned' && !w.short && (S.get('activities', w.activityId) || {}).shortMinutes); btn = ws.map(w => `<button class="sm" data-act="workoutShort" data-id="${w.id}">מעבר לגרסה קצרה: ${U.esc(w.name)}</button>`).join(''); }
      if (mode === 'yeshiva') btn = `<button class="sm pri" data-act="mealForm" data-mode="hall">רישום ארוחה מחדר האוכל</button>`;
      if (mode === 'out') btn = `<button class="sm pri" data-act="mealForm" data-mode="quick">רישום מהיר בטקסט</button>`;
      if (retroDay) btn += `<button class="sm" data-act="mealForm" data-date="${retroDay}" data-retro="1">תיעוד ארוחה בדיעבד (${U.dayName(retroDay)})</button><button class="sm" data-act="workoutForm" data-date="${retroDay}">תיעוד פעילות בדיעבד</button>`;
      return `<section class="card"><h2>💡 הצעות להיום</h2><p>${txt}</p><div class="row">${btn}</div></section>`; },
    feeling(){ const f = S.db.feelings.find(x => x.date === t);
      return `<section class="card"><div class="row between"><h2>🌤 תחושה כללית</h2><button class="sm" data-act="feelForm">${f ? 'עדכון' : 'תיעוד'}</button></div>
        <p class="sub">${f ? `שינה: ${f.sleep == null ? 'לא צוין' : f.sleep + ' שעות'} · אנרגיה: ${f.energy || 'לא צוין'} · רעב: ${f.hunger || 'לא צוין'}${f.note ? ' · ' + U.esc(f.note) : ''}` : 'אפשר לתעד שינה, אנרגיה ורעב. לא חובה.'}</p></section>`; }
  };
  const big = Simple.on() ? '' : `<div class="grid g4">
      <button class="big pri" data-act="mealForm"><span class="ic" aria-hidden="true">🍽️</span>רישום ארוחה<small>טקסט חופשי, מהאחרונים או מפורט</small></button>
      <button class="big pri" data-act="logActivity"><span class="ic" aria-hidden="true">🚶</span>רישום פעילות<small>מתוכננת או ספונטנית</small></button>
      <button class="big pri" data-act="habitQuick"><span class="ic" aria-hidden="true">✅</span>עדכון הרגל<small>בוצע, דחייה או דילוג</small></button>
      <button class="big pri" data-act="changePlan"><span class="ic" aria-hidden="true">🔄</span>שינוי תוכנית להיום<small>חלופה, הזזה או גרסה קצרה</small></button></div>`;
  const simpleBlock = Simple.on() ? `<section class="card"><div class="row between"><h2>מצב דיווח פשוט עד ${U.fmt(p.simpleUntil)}</h2><button class="sm ghost" data-act="simpleOff">חזרה לתצוגה מלאה</button></div>
      <div class="grid g3"><button class="big pri" data-act="mealForm" data-mode="quick"><span class="ic" aria-hidden="true">✍️</span>דיווח</button><a class="btn big" href="#daysum"><span class="ic" aria-hidden="true">🌙</span>סקירה קצרה</a><button class="big" data-act="nowWhat" data-k="lesstime"><span class="ic" aria-hidden="true">➡️</span>פעולה להמשך</button></div></section>` : '';
  return `<section class="card head"><div class="row between"><div><h1>היום שלי${p.name ? ' — ' + U.esc(p.name) : ''}</h1><p class="sub">${U.fmtLong(t)} · ${U.heb(t)}</p></div>
    <div class="info" style="margin:0"><strong>הבא בתור:</strong> ${next ? U.esc(next.text) + ' בשעה <bdi>' + next.time + '</bdi>' : 'אין עוד פריטים מתוכננים להיום'}</div></div>
    ${Home.strip(t)}
    <fieldset><legend>איזה יום היום?</legend><div class="seg">${Object.keys(L.mode).map(m => `<button aria-pressed="${m === mode}" data-act="setMode" data-m="${m}">${L.mode[m]}</button>`).join('')}</div>${Places.button()}</fieldset></section>
    ${Home.top(t)}${simpleBlock}${big}${Home.timeCard(t)}${order.map(k => cards[k] ? cards[k]() : '').join('')}${Simple.on() ? '' : NowWhat.card()}${typeof Cloud !== 'undefined' && Cloud.on ? '<section class="card" id="install-card"></section>' : ''}${Home.bottom(t)}`;
};
