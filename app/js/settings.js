'use strict';
const Rem = {
  fired: {},
  supported(){ return 'Notification' in window; },
  quiet(r, now, date){
    const p = S.p(), inRange = (f, t) => f && t && (f <= t ? now >= f && now < t : now >= f || now < t);
    if (inRange(p.quietFrom, p.quietTo)) return true;
    if (p.shabbatQuiet) { const dw = U.dow(date), mode = S.dayMode(date);
      if (mode === 'shabbat') return true;
      if (dw === 5 && p.shabbatFrom && now >= p.shabbatFrom) return true;
      if (dw === 6 && p.shabbatTo && now < p.shabbatTo) return true; }
    return false;
  },
  check(){
    const t = U.today(), now = U.nowTime();
    S.db.reminders.forEach(r => {
      if (!r.on || !r.days.includes(U.dow(t)) || r.time !== now) return;
      const k = r.id + t + now; if (Rem.fired[k]) return; Rem.fired[k] = 1;
      if (Rem.quiet(r, now, t)) return;
      if (r.type === 'meal' && S.db.meals.some(m => m.date === t && m.mealType === r.meal && m.status !== 'planned')) return; // כבר נרשם
      const msg = r.text || ({meal:'תזכורת: ' + L.meal[r.meal || 'lunch'], activity:'תזכורת לפעילות', weigh:'תזכורת לשקילה', habit:'תזכורת להרגל', summary:'תזכורת לסיכום היום'})[r.type];
      UI.toast('🔔 ' + msg);
      if (Rem.supported() && Notification.permission === 'granted') { try { new Notification('בקצב שלי', {body: S.p().privateNotif ? 'יש תזכורת חדשה' : msg, lang:'he', dir:'rtl'}); } catch(e){} }
    });
  }
};
setInterval(() => { if (S.db && S.db.profile) Rem.check(); }, 20000);

const Backup = {
  pending: null,
  make(){ return JSON.stringify({app:'bekitzbi-sheli', version:1, exportedAt:new Date().toISOString(), data:S.db}, null, 1); },
  summary(d){ return [['ארוחות', d.meals.length], ['פעילויות', d.workouts.length], ['מאכלים במאגר', d.foods.length], ['מתכונים', d.recipes.length], ['תבניות ארוחה', d.templates.length], ['פעילויות בספרייה', d.activities.length], ['הרגלים', d.habits.length], ['מדידות', d.measurements.length]]; }
};
Act.backupExport = () => { const n = 'bekitzbi-backup-' + U.today() + '.json'; U.download(n, Backup.make(), 'application/json'); S.db.lastBackup = new Date().toISOString(); S.save(); UI.toast('קובץ הגיבוי נוצר: ' + n); App.render(); };
Act.backupPick = () => document.getElementById('restore-file').click();
Act.backupFile = (d, el) => {
  const file = el.files[0]; if (!file) return; el.value = '';
  const rd = new FileReader();
  rd.onerror = () => Backup.error('לא ניתן היה לקרוא את הקובץ.');
  rd.onload = () => { let o; try { o = JSON.parse(rd.result); } catch(e){ return Backup.error('הקובץ פגום או שאינו בפורמט JSON תקין.'); }
    const err = S.validate(o); if (err) return Backup.error(err);
    Backup.pending = o; Backup.pendingName = file.name;
    const d2 = o.data;
    UI.modal({title:'תצוגה מקדימה לפני שחזור', saveLabel:'שחזור והחלפת הנתונים',
      body:`<p>קובץ: <strong>${U.esc(file.name)}</strong></p><p>תאריך הגיבוי: <strong>${o.exportedAt ? U.esc(new Date(o.exportedAt).toLocaleString('he-IL')) : 'לא ידוע'}</strong>${d2.profile && d2.profile.name ? ' · פרופיל: ' + U.esc(d2.profile.name) : ''}</p>
        <div class="tw"><table><thead><tr><th>תוכן</th><th>בגיבוי</th><th>כעת במכשיר</th></tr></thead><tbody>${Backup.summary(d2).map((r, i) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${Backup.summary(S.db)[i][1]}</td></tr>`).join('')}</tbody></table></div>
        <p class="note">השחזור יחליף את כל הנתונים שבמכשיר בנתוני הגיבוי. לפני ההחלפה יישמר עותק של הנתונים הנוכחיים, ואפשר יהיה לבטל.</p>`,
      onSave(){ const before = JSON.stringify(S.db); try { localStorage.setItem(S.KEY + '_before_restore', before); } catch(e){}
        S.db = S.migrate(U.clone(Backup.pending.data)); S.db.session = null; S.save(); Backup.pending = null;
        UI.toast('הנתונים שוחזרו מהגיבוי.', {undo(){ S.db = JSON.parse(before); S.save(); }}); location.hash = '#today'; }});
  };
  rd.readAsText(file);
};
Backup.error = msg => { Backup.lastError = msg; UI.modal({title:'לא ניתן לשחזר מהקובץ', body:`<p class="note">${U.esc(msg)}</p><p>לא בוצע שום שינוי. הנתונים הקיימים נשארו זמינים כפי שהיו.</p>`}); };
Act.wipeAll = () => UI.confirm('<strong>מחיקת כל המידע</strong><br>פעולה זו תמחק מהמכשיר את כל היומן, התכנון, המדידות וההגדרות. אי אפשר לבטל אותה. מומלץ לייצא גיבוי קודם.', () => { try { Object.keys(localStorage).filter(k => k.startsWith(S.KEY) || k === Server.key()).forEach(k => localStorage.removeItem(k)); } catch(e){} S.db = S.blank(); S.db.wipedAt = Date.now(); S.save(); location.hash = '#wizard'; }, {type:'מחיקה', yes:'מחיקת כל המידע', danger:true});
Act.clearDemo = () => UI.confirm('להסיר את נתוני ההדגמה (רישומים שסומנו כהדגמה)? רישומים שיצרת בעצמך יישארו.', () => { ['meals','workouts','habitLog','measurements','feelings'].forEach(c => { S.db[c] = S.db[c].filter(x => !x.demo); }); S.save(); UI.toast('נתוני ההדגמה הוסרו.'); }, {yes:'הסרה'});
Act.notifyPerm = () => { if (!Rem.supported()) { UI.toast('הדפדפן אינו תומך בהתראות. התזכורות יוצגו בתוך התוכנה.'); return; } Notification.requestPermission().then(p => { UI.toast(p === 'granted' ? 'ההתראות הופעלו.' : 'ההתראות לא אושרו. התזכורות יוצגו בתוך התוכנה בלבד.'); App.render(); }); };
Act.remToggle = (d, el) => { const r = S.get('reminders', d.id); r.on = el.checked; S.save(); App.render(); };
Act.remDel = d => { const r = S.get('reminders', d.id); S.remove('reminders', d.id); App.render(); UI.toast('התזכורת נמחקה.', {undo(){ S.upsert('reminders', r); }}); };
Act.remForm = d => {
  const ex = d.id ? S.get('reminders', d.id) : null, r = ex ? U.clone(ex) : {id:U.uid(), type:'meal', meal:'lunch', time:'13:00', days:[0,1,2,3,4,5], text:'', on:true};
  const T = {meal:'ארוחה', activity:'פעילות', weigh:'שקילה', habit:'הרגל', summary:'סיכום היום'};
  UI.modal({title: ex ? 'עריכת תזכורת' : 'תזכורת חדשה', body:`<div class="grid g2"><div><label for="rt">סוג</label><select id="rt" name="type">${opt(Object.keys(T), r.type, T)}</select></div><div><label for="rmm">לאיזו ארוחה <span class="hint">(בתזכורת ארוחה)</span></label><select id="rmm" name="meal">${opt(Object.keys(L.meal), r.meal, L.meal)}</select></div>
    <div><label for="rti">שעה</label><input id="rti" type="time" name="time" value="${r.time}"></div><div><label for="rx">טקסט <span class="hint">(לא חובה)</span></label><input id="rx" name="text" value="${U.esc(r.text)}"></div></div>
    <fieldset><legend>ימים</legend><div class="row">${U.DAYS.map((n, i) => `<label class="chk"><input type="checkbox" name="day" value="${i}"${r.days.includes(i) ? ' checked' : ''}> ${n}</label>`).join('')}</div></fieldset>
    <p class="hint">תזכורת לארוחה לא תוצג אם הארוחה כבר נרשמה. בשעות השקטות ובשבת או חג התזכורות מושתקות.</p>`,
    onSave(f){ Object.assign(r, {type:UI.val(f, 'type'), meal:UI.val(f, 'meal'), time:UI.val(f, 'time'), text:UI.val(f, 'text'), days:UI.multi(f, 'day').map(Number)}); if (!r.time || !r.days.length) { UI.toast('יש לבחור שעה ויום אחד לפחות.'); return false; } S.upsert('reminders', r); UI.toast('התזכורת נשמרה.'); }});
};
Act.saveSettings = () => {
  const f = document.getElementById('setf'), p = S.db.profile, g = n => f.elements[n].value.trim(), c = n => f.elements[n].checked;
  Object.assign(p, {name:g('name'), env:g('env'), logMode:g('logMode'), showCalories:c('showCalories'), showWeight:c('showWeight'), kosher:g('kosher'), budget:U.num(g('budget')), liked:g('liked'), avoid:g('avoid'), equipment:g('equipment'),
    freeMinutes:U.num(g('freeMinutes')) || 20, goalWeight:U.num(g('goalWeight')), quietFrom:g('quietFrom'), quietTo:g('quietTo'), shabbatQuiet:c('shabbatQuiet'), shabbatFrom:g('shabbatFrom'), shabbatTo:g('shabbatTo'),
    trainDays:UI.multi(f, 'td').map(Number), manage:{meals:c('m_meals'), activity:c('m_activity'), weight:c('m_weight'), habits:c('m_habits')}});
  L.timed.forEach(k => { p.mealTimes[k] = g('mt_' + k); });
  S.save(); UI.toast('ההגדרות נשמרו.'); App.render();
};
Act.orderMove = d => { const o = S.db.profile.homeOrder, i = +d.i, j = i + +d.n; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; S.save(); App.render(); setTimeout(() => { const b = document.querySelector(`[data-act=orderMove][data-i="${j}"][data-n="${d.n}"]`); if (b) b.focus(); }, 0); };
Act.saveLook = () => { const f = document.getElementById('lookf'), p = S.db.profile, c = n => f.elements[n].checked;
  Object.assign(p, {theme:f.elements.theme.value, fontScale:+f.elements.fontScale.value, startView:f.elements.startView.value, feedback:f.elements.feedback.value, timerSound:f.elements.timerSound.value, weekGoal:f.elements.weekGoal.value.trim(),
    compact:c('compact'), animations:c('animations'), reduceMotion:c('reduceMotion'), quietMode:c('quietMode'), showHunger:c('showHunger'), autoPauseHidden:c('autoPauseHidden'), notifyComments:c('notifyComments'), privateNotif:c('privateNotif')});
  Object.keys(p.equipByPlace).forEach(k => p.equipByPlace[k] = f.elements['eq_' + k].value.trim()); S.save(); App.render(); UI.toast('ההגדרות נשמרו.'); };
Act.pinToggle = (d, el) => { const p = S.db.profile; p.pinned = p.pinned.filter(k => k !== d.k); if (el.checked) { if (p.pinned.length >= 3) { el.checked = false; UI.toast('אפשר להצמיד עד שלוש פעולות.'); return; } p.pinned.push(d.k); } S.save(); App.render(); };
Act.tagAdd = () => UI.modal({title:'תגית חדשה', body:'<label for="tg">שם התגית</label><input id="tg" name="t" placeholder="לדוגמה: מבחן">', onSave(f){ const v = UI.val(f, 't'); if (!v || S.db.tags.includes(v) || L.circ.includes(v)) { UI.toast('יש להזין שם חדש.'); return false; } S.db.tags.push(v); S.save(); }});
Act.tagRename = d => UI.modal({title:'שינוי שם או מיזוג', body:`<label for="tg2">שם חדש (שם של תגית קיימת = מיזוג)</label><input id="tg2" name="t" value="${U.esc(d.t)}">`, onSave(f){ const v = UI.val(f, 't'); if (!v) return false;
  S.db.meals.forEach(m => { if ((m.circ || []).includes(d.t)) m.circ = [...new Set(m.circ.map(c => c === d.t ? v : c))]; }); S.db.tags = [...new Set(S.db.tags.map(g => g === d.t ? v : g))].filter(g => !L.circ.includes(g)); S.save(); UI.toast('עודכן בכל הרשומות.'); }});
Act.tagDel = d => UI.confirm('למחוק את התגית „' + U.esc(d.t) + '”? הרשומות עצמן לא יימחקו.', () => { S.db.tags = S.db.tags.filter(g => g !== d.t); S.db.meals.forEach(m => { if (m.circ) m.circ = m.circ.filter(c => c !== d.t); }); S.save(); }, {yes:'מחיקה', danger:true});
Act.habitArch = d => Act.archive({coll:'habits', id:d.id});

Views.settings = sub => {
  sub = sub || 'personal'; const p = S.p();
  let h = `<h1>⚙️ הגדרות</h1>${UI.tabs('settings', sub, [['personal','הגדרות אישיות'],['home','מסך הבית והרגלים'],['reminders','תזכורות'],['data','נתונים וגיבוי'],['content','ניהול תוכן'],['roadmap','מפת דרכים']])}<p><a class="btn sm" href="#more">🧭 כל המסכים</a></p>`;
  if (sub === 'personal') {
    const ck = (n, v, l) => `<label class="chk"><input type="checkbox" name="${n}"${v ? ' checked' : ''}> ${l}</label>`;
    h += `<form id="setf" class="card" onsubmit="return false"><h2>פרטים והעדפות</h2>
      <div class="grid g2"><div><label for="s1">שם לתצוגה</label><input id="s1" name="name" value="${U.esc(p.name)}"></div><div><label for="s2">שפה</label><select id="s2" disabled><option>עברית</option></select><div class="hint">כרגע זמינה עברית בלבד.</div></div></div>
      <fieldset><legend>מה לנהל</legend><div class="row">${ck('m_meals', p.manage.meals, 'ארוחות')}${ck('m_activity', p.manage.activity, 'פעילות')}${ck('m_weight', p.manage.weight, 'שקילות')}${ck('m_habits', p.manage.habits, 'הרגלים')}</div></fieldset>
      <fieldset><legend>תצוגה</legend>${ck('showCalories', p.showCalories, 'הצגת קלוריות')}${ck('showWeight', p.showWeight, 'הצגת משקל')}<div class="hint">כיבוי התצוגה אינו מוחק את ההיסטוריה.</div>
        <label for="s3">אופן התיעוד</label><select id="s3" name="logMode">${opt(['simple','detailed'], p.logMode, {simple:'תיעוד פשוט — מה אכלתי', detailed:'תיעוד מפורט — כמויות וערכים כשידועים'})}</select></fieldset>
      <fieldset><legend>זמנים</legend><div class="grid g4">${L.timed.map(k => `<div><label for="mt_${k}">${L.meal[k]}</label><input id="mt_${k}" type="time" name="mt_${k}" value="${p.mealTimes[k] || ''}"></div>`).join('')}</div>
        <div class="hint" style="margin-top:6px">ימים נוחים לפעילות:</div><div class="row">${U.DAYS.map((n, i) => `<label class="chk"><input type="checkbox" name="td" value="${i}"${p.trainDays.includes(i) ? ' checked' : ''}> ${n}</label>`).join('')}</div>
        <label for="s4">זמן פנוי לפעילות (דקות)</label><input id="s4" name="freeMinutes" inputmode="numeric" value="${p.freeMinutes || ''}"></fieldset>
      <fieldset><legend>סביבה והעדפות</legend><label for="s5">איפה אני אוכל רוב השבוע</label><select id="s5" name="env">${opt(Object.keys(L.env), p.env, L.env)}</select>
        <div class="grid g2"><div><label for="s6">כשרות / הערות כשרות</label><input id="s6" name="kosher" value="${U.esc(p.kosher || '')}"></div><div><label for="s7">תקציב שבועי לקניות (ש״ח)</label><input id="s7" name="budget" inputmode="decimal" value="${p.budget == null ? '' : p.budget}"></div></div>
        <label for="s8">מאכלים אהובים</label><input id="s8" name="liked" value="${U.esc(p.liked || '')}"><label for="s9">מאכלים שאני מעדיף להימנע מהם <span class="hint">(מופרדים בפסיק — יסוננו מההצעות)</span></label><input id="s9" name="avoid" value="${U.esc(p.avoid || '')}">
        <label for="s10">ציוד זמין לאימונים</label><input id="s10" name="equipment" value="${U.esc(p.equipment || '')}"><label for="s11">יעד משקל <span class="hint">(לא חובה)</span></label><input id="s11" name="goalWeight" inputmode="decimal" value="${p.goalWeight == null ? '' : p.goalWeight}"></fieldset>
      <fieldset><legend>שעות שקטות</legend><div class="grid g2"><div><label for="q1">משעה</label><input id="q1" type="time" name="quietFrom" value="${p.quietFrom || ''}"></div><div><label for="q2">עד שעה</label><input id="q2" type="time" name="quietTo" value="${p.quietTo || ''}"></div></div>
        ${ck('shabbatQuiet', p.shabbatQuiet, 'השתקת תזכורות בשבת ובחג')}<div class="grid g2"><div><label for="q3">מיום שישי בשעה</label><input id="q3" type="time" name="shabbatFrom" value="${p.shabbatFrom || ''}"></div><div><label for="q4">עד מוצאי שבת בשעה</label><input id="q4" type="time" name="shabbatTo" value="${p.shabbatTo || ''}"></div></div>
        <div class="hint">ימי חג אפשר לסמן במסך הבית כ„שבת או חג”.</div></fieldset>
      <button type="button" class="pri" data-act="saveSettings">שמירת ההגדרות</button></form>`;
  } else if (sub === 'home') {
    const N = {meals:'הארוחות של היום', activity:'הפעילות של היום', habits:'ההרגלים שלי', tips:'הצעות להיום', feeling:'תחושה כללית'};
    const ck = (n, v, l) => `<label class="chk"><input type="checkbox" name="${n}"${v ? ' checked' : ''}> ${l}</label>`;
    h += `<form id="lookf" class="card" onsubmit="return false"><h2>תצוגה ונוחות</h2><div class="grid g2">
      <div><label for="lk1">ערכת צבעים</label><select id="lk1" name="theme">${opt(['auto','light','dark','contrast'], p.theme, {auto:'לפי המכשיר', light:'בהיר', dark:'כהה', contrast:'ניגודיות גבוהה'})}</select></div>
      <div><label for="lk2">גודל כתב</label><select id="lk2" name="fontScale">${opt(['90','100','115','130','150'], String(p.fontScale), {'90':'קטן','100':'רגיל','115':'גדול','130':'גדול מאוד','150':'ענק'})}</select></div>
      <div><label for="lk3">מסך פתיחה</label><select id="lk3" name="startView">${opt(['today','diary','week','weekly','quick'], p.startView, {today:'היום שלי', diary:'יומן אוכל', week:'לוח שבועי', weekly:'סיכום שבוע', quick:'יש לי חצי דקה'})}</select></div>
      <div><label for="lk4">משוב בסיכום</label><select id="lk4" name="feedback">${opt(['short','full'], p.feedback, {short:'משפט אחד', full:'סיכום מלא'})}</select></div>
      <div><label for="lk5">צליל בטיימר</label><select id="lk5" name="timerSound">${opt(['beep','vibrate','silent'], p.timerSound, {beep:'צליל', vibrate:'רטט (אם נתמך)', silent:'תצוגה שקטה'})}</select></div>
      <div><label for="lk6">יעד פעולה לשבוע</label><input id="lk6" name="weekGoal" value="${U.esc(p.weekGoal || '')}" placeholder="לדוגמה: לסכם פעמיים"></div></div>
      ${ck('compact', p.compact, 'תצוגה מרוכזת (רשימה צפופה)')}${ck('animations', p.animations, 'אנימציה קצרה אחרי סיכום')}${ck('reduceMotion', p.reduceMotion, 'הפחתת תנועה')}${ck('quietMode', p.quietMode, 'מצב שקט — להסתיר הישגים, אנימציות ויעדים')}
      ${ck('showHunger', p.showHunger, 'להציג שדה רעב ושובע בדיווח')}${ck('autoPauseHidden', p.autoPauseHidden, 'לעצור את טיימר האימון כשהחלון מוסתר (למשל בזמן שיחה)')}${ck('notifyComments', p.notifyComments, 'להודיע כשיש תגובה חדשה מאיש מקצוע')}${ck('privateNotif', p.privateNotif, 'התראות נקיות — בלי תוכן אישי')}
      <fieldset><legend>ציוד זמין לפי מקום</legend><div class="grid g3">${Object.keys(p.equipByPlace).map(k => `<div><label for="eq_${k}">${k}</label><input id="eq_${k}" name="eq_${k}" value="${U.esc(p.equipByPlace[k])}"></div>`).join('')}</div></fieldset>
      <button class="pri" data-act="saveLook">שמירה</button></form>
      <div class="card"><h2>הפעולות שלי — עד שלוש בראש המסך</h2><div class="row">${Object.keys(Home.PIN).map(k => `<label class="chk"><input type="checkbox" data-chg="pinToggle" data-k="${k}"${p.pinned.includes(k) ? ' checked' : ''}> ${Home.PIN[k][0]} ${Home.PIN[k][1]}</label>`).join('')}</div></div>
      <div class="card"><div class="row between"><h2>תכנון מותנה מראש</h2><button class="sm" data-act="ruleAdd">+ כלל</button></div>${Rules.list().map(r => `<div class="item row between"><span>${Rules.KINDS[r.when]} ← ${Rules.ACTIONS[r.then]}</span><span class="row"><label class="chk"><input type="checkbox" data-chg="ruleToggle" data-id="${r.id}"${r.on ? ' checked' : ''}> פעיל</label><button class="sm ghost" data-act="ruleDel" data-id="${r.id}">מחיקה</button></span></div>`).join('')}</div>
      <div class="card"><h2>תקופה עמוסה</h2>${Simple.on() ? `<p>מצב „דיווח פשוט” פעיל עד ${U.fmt(p.simpleUntil)}.</p><button data-act="simpleOff">כיבוי</button>` : '<p>מסתיר שדות מתקדמים לתקופה שנבחרה.</p><button data-act="simpleOn">הפעלת מצב „דיווח פשוט”…</button>'}</div>
      <div class="card"><h2>סדר הכרטיסים במסך הבית</h2>${p.homeOrder.map((k, i) => `<div class="item row between"><span>${i + 1}. ${N[k]}</span><span class="row"><button class="sm ghost" data-act="orderMove" data-i="${i}" data-n="-1" aria-label="הזזת ${N[k]} למעלה"${i === 0 ? ' disabled' : ''}>▲ למעלה</button><button class="sm ghost" data-act="orderMove" data-i="${i}" data-n="1" aria-label="הזזת ${N[k]} למטה"${i === p.homeOrder.length - 1 ? ' disabled' : ''}>▼ למטה</button></span></div>`).join('')}</div>
      <div class="card"><div class="row between"><h2>הרגלים ויעדים</h2><button class="pri" data-act="habitForm">+ הרגל חדש</button></div>${S.db.habits.map(x => `<div class="item row between"><span><strong>${U.esc(x.name)}</strong> · יעד: ${x.weeklyTarget} בשבוע${x.archived ? ' <span class="tag">לא בשימוש</span>' : ''}</span><span class="row"><button class="sm ghost" data-act="habitForm" data-id="${x.id}">עריכה</button><button class="sm ghost" data-act="habitArch" data-id="${x.id}">${x.archived ? 'החזרה לשימוש' : 'הוצאה משימוש'}</button></span></div>`).join('') || '<p class="sub">אין הרגלים.</p>'}</div>`;
  } else if (sub === 'reminders') {
    const T = {meal:'ארוחה', activity:'פעילות', weigh:'שקילה', habit:'הרגל', summary:'סיכום היום'};
    const perm = Rem.supported() ? Notification.permission : 'unsupported';
    h += `<div class="card"><p class="note">התזכורות פועלות רק כשהתוכנה פתוחה (גם אם החלון ממוזער). כשהתוכנה סגורה לא יוצגו תזכורות.</p>
      <p>התראות מערכת: ${perm === 'granted' ? 'מופעלות' : perm === 'unsupported' ? 'לא נתמכות — התזכורות יוצגו בתוך התוכנה' : 'לא הופעלו — התזכורות יוצגו בתוך התוכנה'} ${perm !== 'granted' && perm !== 'unsupported' ? '<button class="sm" data-act="notifyPerm">הפעלת התראות מערכת</button>' : ''}</p>
      <div class="row between"><h2>התזכורות שלי</h2><button class="pri" data-act="remForm">+ תזכורת חדשה</button></div>
      ${S.db.reminders.map(r => `<div class="item row between"><span><strong>${T[r.type]}${r.type === 'meal' ? ' — ' + L.meal[r.meal] : ''}</strong> · ${r.time} · ימים: ${r.days.map(i => U.DAYS[i]).join(', ')}${r.text ? ' · ' + U.esc(r.text) : ''}</span>
        <span class="row"><label class="chk"><input type="checkbox" data-chg="remToggle" data-id="${r.id}"${r.on ? ' checked' : ''}> ${r.on ? 'פעילה' : 'כבויה'}</label><button class="sm ghost" data-act="remForm" data-id="${r.id}">עריכה</button><button class="sm ghost" data-act="remDel" data-id="${r.id}">מחיקה</button></span></div>`).join('') || '<p class="sub">אין תזכורות.</p>'}</div>`;
  } else if (sub === 'data') {
    if (typeof FB !== 'undefined' && FB.session) h += `<div class="card"><h2>החשבון שלי</h2><p>מחובר כ־<bdi>${U.esc(FB.session.email)}</bdi>. ${FB.session.local ? 'החשבון והיומן נשמרים במכשיר הזה בלבד. הסיסמה נועלת את הכניסה, אבל היומן עצמו אינו מוצפן — מי שיש לו גישה מלאה למחשב יכול להגיע לקבצים.' : 'היומן נשמר בחשבון ומסתנכרן בין המכשירים שנכנסים ממנו.'}</p><button data-act="authOut">יציאה מהחשבון</button></div>`;
    h += `<div class="card"><h2>גיבוי</h2><p>הנתונים נשמרים במכשיר זה בלבד ואינם נשלחים לשום מקום. ${S.db.lastBackup ? 'גיבוי אחרון: ' + new Date(S.db.lastBackup).toLocaleString('he-IL') + '.' : 'עדיין לא בוצע גיבוי.'}</p>
      <div class="row"><button class="pri" data-act="backupExport">⬇ יצוא גיבוי לקובץ</button><button data-act="backupPick">⬆ שחזור מקובץ גיבוי…</button><input type="file" id="restore-file" accept=".json,application/json" hidden data-chg="backupFile"></div>
      <p class="hint">לפני השחזור תוצג תצוגה מקדימה עם תאריך הגיבוי ותוכנו. אם הקובץ פגום, הנתונים הקיימים לא ישתנו.</p></div>
      <div class="card"><h2>ייבוא, יומן חיצוני והתראות</h2><div class="row"><button data-act="importPick">יבוא מדידות מקובץ CSV…</button><input type="file" id="imp-file" accept=".csv,text/csv,.txt" hidden data-chg="importFile"><button data-act="icsExport">יצוא פעילויות ליומן (‎.ics)</button><button data-act="notifyTest">בדיקת התראה</button></div></div>
      <div class="card"><h2>סל מחזור ותור בדיקה</h2><p>${S.db.trash.length} פריטים בסל המחזור.</p><a class="btn" href="#trash">פתיחה</a></div>
      <div class="card"><h2>סביבת התנסות</h2><p>שבוע לדוגמה שאפשר לעבור בו על כל המסלול — דיווח, סיכום, החלטה ושיתוף — בלי לערבב עם היומן האישי.</p>${Sandbox.on() ? '<button data-act="sandboxReset">איפוס הסביבה</button> <button class="pri" data-act="sandboxLeave">חזרה ליומן שלי</button>' : '<button class="pri" data-act="sandboxEnter">מעבר לסביבת התנסות</button>'}</div>
      <div class="card"><h2>יצוא מידע</h2><p>אפשר לייצא דוח קריא לפי טווח תאריכים מ<a href="#progress/export">מסך ההתקדמות</a>, או את כל המידע כקובץ גיבוי.</p></div>
      <div class="card"><h2>נתוני הדגמה</h2><p>בפתיחה הראשונה נוספו רישומים לדוגמה מהשבוע האחרון.</p><button data-act="clearDemo">הסרת נתוני ההדגמה</button></div>
      <div class="card"><h2>מחיקת כל המידע</h2><p>מחיקה מלאה של כל המידע מהמכשיר. נדרש אישור מפורש.</p><button class="danger" data-act="wipeAll">מחיקת כל המידע…</button></div>`;
  } else if (sub === 'content') {
    h += `<div class="card"><h2>ניהול תוכן</h2><p>יצירה, עריכה, שכפול והוצאה משימוש של פריטים. פריט שהוצא משימוש לא יופיע בהצעות, ורישומי העבר שלו נשמרים כפי שהיו.</p>
      <div class="grid g4"><a class="btn big" href="#food/lib"><span class="ic" aria-hidden="true">🥕</span>מאכלים<small>${S.db.foods.length} פריטים</small></a><a class="btn big" href="#food/recipes"><span class="ic" aria-hidden="true">🍲</span>מתכונים<small>${S.db.recipes.length} פריטים</small></a>
      <a class="btn big" href="#activity/lib"><span class="ic" aria-hidden="true">🏋️</span>תרגילים ופעילויות<small>${S.db.activities.length} פריטים</small></a><a class="btn big" href="#food/templates"><span class="ic" aria-hidden="true">📋</span>תבניות ארוחה<small>${S.db.templates.length} פריטים</small></a></div>
      <p style="margin-top:12px"><a class="btn" href="#food/week">לוח שבועי ותבניות שבוע (${S.db.weekTemplates.length})</a></p></div>
      <div class="card"><div class="row between"><h2>תגיות נסיבות אישיות</h2><button class="sm" data-act="tagAdd">+ תגית</button></div><p class="hint">מופיעות בדיווח ארוחה לצד התגיות הקבועות (${L.circ.join(', ')}).</p>
      ${S.db.tags.map(g => `<div class="item row between"><span>${U.esc(g)} · ${S.db.meals.filter(m => (m.circ || []).includes(g)).length} רשומות</span><span class="row"><button class="sm ghost" data-act="tagRename" data-t="${U.esc(g)}">שינוי שם / מיזוג</button><button class="sm ghost" data-act="tagDel" data-t="${U.esc(g)}">מחיקה</button></span></div>`).join('') || '<p class="hint">אין תגיות אישיות.</p>'}</div>`;
  } else if (sub === 'roadmap') {
    h += `<div class="card"><h2>מה כבר זמין ומה מתוכנן</h2><p class="sub">תכונות שעדיין אינן זמינות אינן מופיעות כפתורים בתוכנה.</p><div class="tw"><table><thead><tr><th>תכונה</th><th>מצב</th></tr></thead><tbody>
      ${[['מה יש לי במקרר?','זמין (אוכל ← מה יש לי במקרר?)'],['החלפת ארוחה בלחיצה','זמין (שינוי תוכנית להיום)'],['תיעוד מהיר מהבית','זמין (רישום בלחיצה אחת במסך הבית)'],['תקציב קניות','זמין חלקית (עלות משוערת ברשימת הקניות)'],['שבוע עמוס','זמין (תבניות שבוע והחלה על ימים נבחרים)'],
        ['חיפוש חופשי ביומן','זמין (התקדמות ← חיפוש ביומן)'],['מצב מאמן או דיאטן','זמין בגרסת הדגמה (שרת הדגמה מקומי)'],['יבוא מדידות מקובץ','זמין (הגדרות ← נתונים)'],
        ['יומן מזון מצילום תווית','מתוכנן'],['סריקת ברקוד','מתוכנן — דורש חיבור לאינטרנט'],['חיבור למשקל או לשעון','מתוכנן — דורש מכשיר'],['ניהול כמה משתמשים וצוות','מתוכנן — דורש שרת'],['ממשק משפחתי','מתוכנן — דורש שרת'],['סנכרון בין מכשירים','מתוכנן — דורש שרת']].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</tbody></table></div></div>`;
  }
  return h;
};
