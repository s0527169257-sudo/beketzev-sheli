'use strict';
const Home = {
  PIN: {quick:['⏱','יש לי חצי דקה','#quick'], summary:['🌙','סיכום היום','#daysum'], complete:['✎','השלמות','#complete'], search:['🔎','חיפוש ביומן','#search'], week:['🗓','לוח שבועי','#food/week'], weekly:['📊','סיכום שבוע','#weekly'], work:['🤝','העבודה עם איש המקצוע','#work'], assistant:['🧠','עוזר מקומי','#assistant'], ideas:['💡','תיבת רעיונות','#ideas'], decisions:['🧪','מה ניסיתי','#decisions'], shop:['🛒','רשימת קניות','#food/shop'], basket:['🛒','סל לסופר','#food/basket']},
  strip(t){
    const ws = U.weekStart(t);
    return `<nav class="strip" aria-label="מבט לשבוע">${U.range(ws, U.addDays(ws, 6)).map(d => { const n = S.db.meals.filter(m => m.date === d && isLogged(m)).length + S.db.workouts.filter(w => w.date === d && isLogged(w)).length, pl = S.db.meals.filter(m => m.date === d && m.status === 'planned').length + S.db.workouts.filter(w => w.date === d && w.status === 'planned').length;
      return `<button class="sd${d === t ? ' on' : ''}" data-act="gotoDay" data-date="${d}" aria-label="${U.fmtLong(d)}: ${n} דיווחים, ${pl} מתוכננים"><span>${U.DAYS[U.dow(d)].slice(0, 3)}</span><b>${+d.slice(8)}</b><small>${n ? n + '✔' : ''}${pl ? ' ' + pl + '🗓' : ''}</small></button>`; }).join('')}</nav>`;
  },
  top(t){
    const p = S.p(), out = [];
    const pins = (p.pinned || []).filter(k => Home.PIN[k]).slice(0, 3);
    if (pins.length) out.push(`<nav class="pins" aria-label="הפעולות שלי">${pins.map(k => `<a class="btn" href="${Home.PIN[k][2]}"><span aria-hidden="true">${Home.PIN[k][0]}</span> ${Home.PIN[k][1]}${k === 'complete' && Complete.count() ? ` <span class="cnt">${Complete.count()}</span>` : ''}</a>`).join('')}<a class="btn ghost sm" href="#settings/home" aria-label="עריכת הפעולות המוצמדות">✎</a></nav>`);
    if (S.db.resume) { const r = S.db.resume.draft; out.push(`<section class="card resume"><div class="row between"><div><h2>↩ המשך מהמקום שעצרתי</h2><p class="sub">דיווח ${L.meal[r.mealType] || 'ארוחה'} ל${U.fmtLong(r.date)} שלא נשמר: ${U.esc((r.text || r.eaten || r.served || r.rows.map(x => x.name).filter(Boolean).join(', ') || '').slice(0, 60))}</p></div>
      <div class="row"><button class="pri" data-act="mealForm" data-resume="1">המשך</button><button class="ghost sm" data-act="dismissResume">ביטול הטיוטה</button></div></div></section>`); }
    const y = S.db.daySummaries[U.addDays(t, -1)];
    if (y && y.tomorrow) out.push(`<div class="memo" role="note">📌 <strong>ביקשת לזכור להיום:</strong> ${U.esc(y.tomorrow)}</div>`);
    const dec = Decisions.active(); if (dec.length && !Fun.quiet()) out.push(`<div class="memo trial">🧪 <strong>בניסיון השבוע:</strong> ${dec.map(x => U.esc(x.current)).join(' · ')} <a href="#decisions">לפרטים</a></div>`);
    const qs = Share.waitingForMe(); if (qs.length) out.push(`<section class="card ask"><h2>💬 מחכה לתגובה שלך (${qs.length})</h2>${qs.slice(0, 3).map(x => `<div class="item"><div class="t">${U.esc(x.who)}: ${U.esc(x.text.slice(0, 120))}</div><div class="row">${x.link ? `<button class="sm" data-act="${x.link.act}" data-coll="${x.link.coll || ''}" data-id="${x.link.id}">לפריט</button>` : ''}<a class="btn sm" href="#work">לכל הפריטים</a></div></div>`).join('')}</section>`);
    const ch = S.db.changes.filter(c => c.at > (p.lastSeenChanges || 0) && c.at < (App.startedAt || Date.now()));
    if (ch.length) out.push(`<section class="card"><div class="row between"><h2>🔔 מה השתנה מאז הפעם הקודמת</h2><button class="sm ghost" data-act="dismissChanges">הבנתי</button></div><ul class="plain">${ch.slice(-6).reverse().map(c => `<li>${new Date(c.at).toLocaleDateString('he-IL')} · ${U.esc(c.text)}</li>`).join('')}</ul></section>`);
    const lb = S.db.lastBackup ? Date.parse(S.db.lastBackup) : 0, logged = S.db.meals.filter(m => !m.demo).length + S.db.workouts.filter(w => !w.demo).length;
    if (!(typeof Cloud !== 'undefined' && Cloud.on) && logged >= 10 && Date.now() - lb > 14 * 864e5) out.push(`<div class="memo">💾 ${lb ? 'הגיבוי האחרון נעשה לפני יותר משבועיים.' : 'עדיין לא נעשה גיבוי ליומן.'} <button class="sm" data-act="backupExport">יצוא גיבוי עכשיו</button></div>`);
    const nc = Complete.count(); if (nc && !pins.includes('complete')) out.push(`<div class="memo">✎ יש ${nc} פריטים שמחכים להשלמה. <a href="#complete">למסך ההשלמות</a></div>`);
    if (p.weekGoal && !Fun.quiet()) out.push(`<div class="memo">🎯 <strong>היעד שלי לשבוע:</strong> ${U.esc(p.weekGoal)}</div>`);
    return out.join('');
  },
  timeCard(t){
    const h = new Date().getHours(), s = S.db.daySummaries[t];
    if (h < 11) { const ms = S.db.meals.filter(m => m.date === t && m.status === 'planned'), ws = S.db.workouts.filter(w => w.date === t && w.status === 'planned');
      return `<section class="card timecard"><h2>☀️ התכנון להיום</h2>${ms.length || ws.length ? `<ul class="plain">${ms.map(m => `<li><bdi>${m.time || ''}</bdi> ${L.meal[m.mealType]}: ${U.esc(Food.title(m))}</li>`).join('')}${ws.map(w => `<li><bdi>${w.time || ''}</bdi> ${U.esc(w.name)}</li>`).join('')}</ul>` : '<p class="sub">אין תכנון להיום.</p>'}<div class="row"><button class="sm" data-act="assistDraftTomorrow" data-date="${t}">הכנת טיוטה להיום מהתבניות</button></div></section>`; }
    if (h >= 19 || h < 4) return `<section class="card timecard"><h2>🌙 ערב — זמן לסגור את היום</h2><p>${s && s.saved ? 'סיכמת את היום. אפשר לעדכן.' : s ? 'יש טיוטה של סיכום היום.' : 'שלוש לחיצות: מה בוצע, מה היה קשה ומה יעזור מחר.'}</p><a class="btn pri" href="#daysum">${s && !s.saved ? 'המשך סיכום' : 'סיכום היום'}</a></section>`;
    return '';
  },
  bottom(t){ return (typeof Invite !== 'undefined' ? Invite.html() : '') + '<p class="center"><a class="btn" href="#more">🧭 כל המסכים</a></p>' + Home.bottom0(t); },
  bottom0(t){ return typeof Cloud !== 'undefined' && Cloud.on ? `<p class="hint center">היומן נשמר באופן פרטי בחשבון שלך. <a href="#settings/data">גיבוי</a></p>` : `<p class="hint center">הנתונים נשמרים במכשיר זה ועובדים גם בלי אינטרנט. <a href="#settings/data">גיבוי</a></p>`; }
};
const Places = {
  LABEL: {home:'🏠 בית', yeshiva:'📚 ישיבה', travel:'🚌 נסיעה'},
  button(){ return `<div class="row" style="margin-top:8px"><span class="hint">תוכנית לפי מקום:</span>${Object.keys(Places.LABEL).map(k => `<button class="sm ghost" data-act="placeOpen" data-k="${k}">${Places.LABEL[k]}</button>`).join('')}</div>`; },
  get(k){ const P = S.db.placePlans || (S.db.placePlans = {}); return P[k] || (P[k] = {templates:[], activities:[], mode: k === 'yeshiva' ? 'yeshiva' : k === 'travel' ? 'out' : 'regular'}); }
};
Act.placeOpen = d => {
  const pl = Places.get(d.k), t = U.today(), tp = S.db.templates.filter(x => !x.archived), ac = S.db.activities.filter(x => !x.archived && x.type !== 'rest');
  UI.modal({title:'התוכנית שלי ל' + Places.LABEL[d.k].slice(2), placeKey:d.k, saveLabel:'החלה על היום',
    body:`<p class="sub">מה שתסמנו יישמר לפעם הבאה. „החלה על היום” מעבירה את היום למצב ${L.mode[pl.mode]} ומוסיפה את הפריטים המסומנים לתכנון של היום (עם תצוגה של מה נוסף).</p>
      <fieldset><legend>ארוחות שמתאימות למקום</legend>${tp.map(x => `<label class="chk"><input type="checkbox" name="tp" value="${x.id}"${pl.templates.includes(x.id) ? ' checked' : ''}> ${U.esc(x.name)} (${L.meal[x.mealType]})</label>`).join('') || '<p class="hint">אין עדיין תבניות ארוחה.</p>'}</fieldset>
      <fieldset><legend>פעילויות שמתאימות למקום</legend>${ac.map(x => `<label class="chk"><input type="checkbox" name="ac" value="${x.id}"${pl.activities.includes(x.id) ? ' checked' : ''}> ${U.esc(x.name)} · ${x.minutes} דק׳ · ${U.esc(x.place)}</label>`).join('')}</fieldset>`,
    footer:'<button type="button" data-act="placeSaveOnly">שמירה בלי להחיל</button>',
    onSave(f){ pl.templates = UI.multi(f, 'tp'); pl.activities = UI.multi(f, 'ac'); S.db.dayModes[t] = pl.mode;
      const added = [];
      pl.templates.forEach(id => { const tt = S.get('templates', id); if (!S.db.meals.some(m => m.date === t && m.templateId === id)) { const m = Food.fromTemplate(tt, t, 'planned'); S.db.meals.push(m); added.push(['meals', m.id]); } });
      pl.activities.forEach(id => { const a = S.get('activities', id); if (!S.db.workouts.some(w => w.date === t && w.activityId === id)) { const w = {id:U.uid(), date:t, time:S.p().mealTimes.dinner ? '18:00' : '', activityId:a.id, name:a.name, type:a.type, status:'planned', plannedMinutes:a.minutes, doneMinutes:0, short:false}; S.db.workouts.push(w); added.push(['workouts', w.id]); } });
      S.save(); UI.toast(`היום עבר למצב ${L.mode[pl.mode]}. נוספו ${added.length} פריטים לתכנון.`, {undo(){ added.forEach(x => S.remove(x[0], x[1])); }}); }});
};
Act.placeSaveOnly = () => { const f = UI.cur.form, k = UI.cur.placeKey, pl = Places.get(k); pl.templates = UI.multi(f, 'tp'); pl.activities = UI.multi(f, 'ac'); S.save(); UI.close(); UI.toast('התוכנית למקום נשמרה.'); };

/* ---------- מפת המסכים ---------- */
Views.more = () => {
  const G = [['מדווחים', [['#today','🏠','היום שלי','התכנון, הדיווחים וההרגלים של היום'],['#quick','⏱','יש לי חצי דקה','ארוחה, פעילות ותחושה בשמירה אחת'],['#complete','✎','השלמות','דיווחים חלקיים ופריטים בלי דיווח'],['#food/diary','🥗','יומן אוכל','כל יום, עם מעבר בין תאריכים'],['#activity/log','🚶','יומן פעילות','פעילויות, טיימר ואימון פעיל']]],
    ['מתכננים', [['#food/week','🗓','לוח שבועי','ארוחות ופעילויות, תבניות, גרירה'],['#food/templates','📋','תבניות ארוחה',''],['#food/recipes','🍲','מתכונים',''],['#food/basket','🛒','סל לסופר','רשימה מאוזנת עם הערכת עלות'],['#food/shop','🧾','רשימת קניות מהתכנון','לפי מחלקות'],['#food/fridge','🧊','מה יש לי במקרר?',''],['#activity/lib','🏋️','ספריית פעילויות','']]],
    ['מסכמים ומחליטים', [['#daysum','🌙','סיכום היום','שלוש לחיצות'],['#weekly','📊','סיכום שבוע','מה תוכנן, מה תועד, מה לנסות'],['#decisions','🧪','מה ניסיתי','החלטות ומעקב'],['#ideas','💡','תיבת רעיונות',''],['#progress','📈','התקדמות','פעילות, הרגלים, משקל ותחושה'],['#progress/export','🖨','יצוא והדפסה','']]],
    ['עזרים', [['#search','🔎','חיפוש ביומן',''],['#assistant','🧠','עוזר מקומי','סיכומים וטיוטות לפי כללים'],['#work','🤝','עבודה עם איש מקצוע','שיתוף, הערות והצעות'],['#trash','🗑','סל מחזור ותור בדיקה',''],['#settings','⚙️','הגדרות',''],['#settings/data','💾','נתונים וגיבוי','']]]];
  return `<h1>🧭 כל המסכים</h1>${Invite.html()}${G.map(g => `<section class="card"><h2>${g[0]}</h2><div class="grid g3">${g[1].map(x => `<a class="btn choice" href="${x[0]}"><span aria-hidden="true">${x[1]}</span><span><strong>${x[2]}</strong>${x[3] ? `<br><small class="hint">${x[3]}</small>` : ''}</span></a>`).join('')}</div></section>`).join('')}`;
};

/* ---------- שליחה לחבר ---------- */
const Invite = {
  URL: 'https://s0527169257-sudo.github.io/beketzev-sheli/',
  TEXT: 'בקצב שלי — יומן אוכל, פעילות והרגלים בעברית. נרשמים עם מייל וסיסמה, וזה עובד גם בטלפון וגם במחשב:',
  on(){ return !(window.claude && window.claude.use); },
  html(){ if (!Invite.on()) return ''; const msg = encodeURIComponent(Invite.TEXT + '\n' + Invite.URL);
    return `<div class="invite"><strong>📨 לשלוח לחבר</strong><div class="row"><a class="btn wa" href="https://wa.me/?text=${msg}" target="_blank" rel="noopener">שליחה בוואטסאפ</a><button type="button" data-act="inviteCopy">העתקת הקישור</button></div><div class="hint" id="invite-msg" role="status"></div></div>`; }
};
Act.inviteCopy = () => { const done = ok => { const el = document.getElementById('invite-msg'); if (el) el.textContent = ok ? '✔ הקישור הועתק. אפשר להדביק אותו בכל הודעה.' : 'הקישור: ' + Invite.URL; if (ok && window.UI && S.db && S.db.profile) UI.toast('הקישור הועתק.'); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(Invite.URL).then(() => done(true), () => done(false));
  else { try { const t = document.createElement('textarea'); t.value = Invite.URL; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); done(ok); } catch(e){ done(false); } } };
