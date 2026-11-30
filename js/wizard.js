'use strict';
const Wiz = {
  step: 0, p: null, habits: [], demo: true,
  steps: ['מה לנהל','זמנים','סביבה והעדפות','משקל ויעדים','תיעוד ותצוגה'],
  read(){
    const f = document.getElementById('wizf'); if (!f) return; const p = Wiz.p, g = n => f.elements[n] ? f.elements[n].value.trim() : null, c = n => f.elements[n] && f.elements[n].checked;
    if (Wiz.step === 0) { p.name = g('name'); p.manage = {meals:c('m_meals'), activity:c('m_activity'), weight:c('m_weight'), habits:c('m_habits')}; }
    if (Wiz.step === 1) { L.timed.forEach(k => p.mealTimes[k] = g('mt_' + k)); p.trainDays = UI.multi(f, 'td').map(Number); p.freeMinutes = U.num(g('free')) || 20; }
    if (Wiz.step === 2) { p.env = g('env'); p.kosher = g('kosher'); p.budget = U.num(g('budget')); p.liked = g('liked'); p.avoid = g('avoid'); p.equipment = g('equip'); }
    if (Wiz.step === 3) { p.weight = U.num(g('weight')); p.goalWeight = U.num(g('goal')); Wiz.habits = UI.multi(f, 'hb'); const o = g('hbOther'); if (o) Wiz.habits.push(o + '|3'); }
    if (Wiz.step === 4) { p.logMode = g('logMode'); p.showCalories = c('showCalories'); p.showWeight = c('showWeight'); Wiz.demo = c('demo'); }
  },
  finish(){
    Wiz.read(); const p = Wiz.p;
    S.db.profile = p; S.db.habits = Wiz.habits.map(x => { const a = x.split('|'); return {id:U.uid(), name:a[0], weeklyTarget:+a[1] || 3, time:'', archived:false}; });
    if (p.weight != null) S.db.measurements.push({id:U.uid(), date:U.today(), weight:p.weight, waist:null, hips:null, chest:null, note:'נרשם באשף ההתחלה'});
    S.db.reminders = [{id:U.uid(), type:'meal', meal:'lunch', time:p.mealTimes.lunch || '13:00', days:[0,1,2,3,4,5], text:'', on:false}, {id:U.uid(), type:'summary', time:'21:30', days:[0,1,2,3,4], text:'רגע לעדכן את היומן', on:false}];
    if (Wiz.demo) Seed.demo(S.db);
    S.save(); location.hash = '#today'; App.render();
    UI.toast(Wiz.demo ? 'הפרופיל נוצר. נוספו נתוני הדגמה מהשבוע האחרון — אפשר להסיר אותם בהגדרות.' : 'הפרופיל נוצר.');
  }
};
Act.wizNext = () => { Wiz.read(); if (Wiz.step === 0 && !Object.values(Wiz.p.manage).some(Boolean)) { UI.toast('יש לבחור תחום אחד לפחות.'); return; } Wiz.step++; App.render(); };
Act.wizBack = () => { Wiz.read(); Wiz.step--; App.render(); };
Act.wizSkip = () => { Wiz.step++; App.render(); };
Act.wizFinish = () => Wiz.finish();
Views.wizard = () => {
  if (!Wiz.p) Wiz.p = S.defaultProfile();
  const p = Wiz.p, s = Wiz.step, ck = (n, v, l) => `<label class="chk"><input type="checkbox" name="${n}"${v ? ' checked' : ''}> ${l}</label>`;
  let b = '';
  if (s === 0) b = `<h2>ברוכים הבאים ל„בקצב שלי”</h2><p>כמה שאלות קצרות, ואפשר להתחיל. כל דבר אפשר לשנות אחר כך בהגדרות.</p>
    <label for="wn">איך לקרוא לך? <span class="hint">(לא חובה)</span></label><input id="wn" name="name" value="${U.esc(p.name)}">
    <fieldset><legend>מה תרצה לנהל?</legend>${ck('m_meals', p.manage.meals, '🥗 ארוחות')}${ck('m_activity', p.manage.activity, '🚶 פעילות')}${ck('m_weight', p.manage.weight, '⚖️ שקילות')}${ck('m_habits', p.manage.habits, '✅ הרגלים')}</fieldset>`;
  if (s === 1) b = `<h2>זמנים</h2><p class="sub">באילו שעות אתה אוכל בדרך כלל? שדה ריק = ארוחה שלא מתוכננת קבוע.</p>
    <div class="grid g2">${L.timed.map(k => `<div><label for="w_${k}">${L.meal[k]}</label><input id="w_${k}" type="time" name="mt_${k}" value="${p.mealTimes[k] || ''}"></div>`).join('')}</div>
    <fieldset><legend>באילו ימים נוח להתאמן?</legend><div class="row">${U.DAYS.map((n, i) => `<label class="chk"><input type="checkbox" name="td" value="${i}"${p.trainDays.includes(i) ? ' checked' : ''}> ${n}</label>`).join('')}</div></fieldset>
    <label for="wf">כמה זמן פנוי יש לפעילות? (דקות)</label><select id="wf" name="free">${opt(['5','10','15','20','30','45','60'], String(p.freeMinutes))}</select>`;
  if (s === 2) b = `<h2>סביבה והעדפות</h2><label for="we">איפה אתה אוכל רוב השבוע?</label><select id="we" name="env">${opt(Object.keys(L.env), p.env, L.env)}</select>
    <p class="hint">בבחירת „בישיבה או בחדר אוכל” רישום ארוחה ייפתח ישירות במצב חדר אוכל.</p>
    <div class="grid g2"><div><label for="wk">כשרות / הערות כשרות</label><input id="wk" name="kosher" value="${U.esc(p.kosher || '')}" placeholder="לדוגמה: מהדרין"></div><div><label for="wb">תקציב שבועי לקניות (ש״ח)</label><input id="wb" name="budget" inputmode="decimal" value="${p.budget == null ? '' : p.budget}"></div></div>
    <label for="wl">מאכלים אהובים</label><input id="wl" name="liked" value="${U.esc(p.liked || '')}"><label for="wa">מאכלים שאני מעדיף להימנע מהם</label><input id="wa" name="avoid" value="${U.esc(p.avoid || '')}">
    <label for="wq">ציוד זמין לאימונים</label><input id="wq" name="equip" value="${U.esc(p.equipment || '')}" placeholder="לדוגמה: כיסא, גומיית התנגדות">`;
  if (s === 3) { const H = [['לתכנן שלוש ארוחות השבוע','3'],['לתעד פעילות פעמיים השבוע','2'],['לשתות כוס מים בבוקר','7'],['ללכת ברגל לפחות פעם ביום','5']];
    b = `<h2>משקל ויעדים</h2><p class="sub">כל השדות לבחירה.</p><div class="grid g2"><div><label for="ww">משקל נוכחי (ק״ג)</label><input id="ww" name="weight" inputmode="decimal" value="${p.weight == null ? '' : p.weight}"></div><div><label for="wg">יעד משקל (ק״ג)</label><input id="wg" name="goal" inputmode="decimal" value="${p.goalWeight == null ? '' : p.goalWeight}"></div></div>
    <fieldset><legend>יעדי הרגלים לשבוע</legend>${H.map(x => `<label class="chk"><input type="checkbox" name="hb" value="${x[0]}|${x[1]}"${Wiz.habits.includes(x[0] + '|' + x[1]) || (!Wiz.habits.length && x[1] !== '7' && x[1] !== '5') ? ' checked' : ''}> ${x[0]}</label>`).join('')}
    <label for="wo">הרגל אחר משלי</label><input id="wo" name="hbOther" placeholder="לדוגמה: לאכול ארוחת בוקר לפני הסדר"></fieldset>`; }
  if (s === 4) b = `<h2>תיעוד ותצוגה</h2><fieldset><legend>אופן התיעוד</legend>
    <label class="chk"><input type="radio" name="logMode" value="simple"${p.logMode === 'simple' ? ' checked' : ''}> תיעוד פשוט — רושמים מה אכלתי</label>
    <label class="chk"><input type="radio" name="logMode" value="detailed"${p.logMode === 'detailed' ? ' checked' : ''}> תיעוד מפורט — כמויות וערכים תזונתיים כשהם ידועים</label></fieldset>
    <fieldset><legend>תצוגה</legend>${ck('showCalories', p.showCalories, 'להציג קלוריות')}${ck('showWeight', p.showWeight, 'להציג משקל')}<div class="hint">אפשר לכבות בכל שלב, בלי למחוק את ההיסטוריה.</div></fieldset>
    <fieldset><legend>נתוני הדגמה</legend>${ck('demo', Wiz.demo, 'להוסיף רישומים לדוגמה מהשבוע האחרון, כדי לנסות את כל המסכים מייד')}</fieldset>`;
  const req = s === 0;
  return `<div class="wiz card"><p class="steps">שלב ${s + 1} מתוך ${Wiz.steps.length} · ${Wiz.steps[s]}</p><form id="wizf" onsubmit="return false">${b}</form>
    <div class="row" style="margin-top:14px">${s < Wiz.steps.length - 1 ? '<button class="pri" data-act="wizNext">המשך</button>' : '<button class="pri" data-act="wizFinish">סיום ופתיחת „היום שלי”</button>'}
    ${s > 0 ? '<button class="ghost" data-act="wizBack">חזרה</button>' : ''}${!req && s < Wiz.steps.length - 1 ? '<button class="ghost" data-act="wizSkip">אפשר להגדיר אחר כך</button>' : ''}</div></div>`;
};
