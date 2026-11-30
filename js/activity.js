'use strict';
const Actv = {
  ui: {type:'', place:'', equip:'', max:''},
  minutes(a, short){ return short && a.shortMinutes ? a.shortMinutes : a.minutes; },
  // בניית רצף השלבים לאימון פעיל
  sequence(w){
    const a = S.get('activities', w.activityId), seq = [];
    if (!a || a.kind !== 'steps' || !a.steps.length) { seq.push({name: w.name, seconds: (w.plannedMinutes || 0) * 60 || null, reps:null, kind:'work'}); return seq; }
    const steps = a.steps.filter(s => !w.short || s.inShort);
    (steps.length ? steps : a.steps).forEach((s, i, arr) => { seq.push({name:s.name, seconds:s.seconds, reps:s.reps, kind:'work'}); if (s.rest && i < arr.length - 1) seq.push({name:'מנוחה', seconds:s.rest, reps:null, kind:'rest'}); });
    return seq;
  },
  stepText(s){ return U.esc(s.name) + (s.reps ? ' · ' + s.reps + ' חזרות' : '') + (s.seconds ? ' · ' + (s.seconds >= 60 ? U.r1(s.seconds / 60) + ' דק׳' : s.seconds + ' שנ׳') : ''); },
  elapsed(ss){ return ss.accum + (ss.runningSince ? Date.now() - ss.runningSince : 0); },
  row(w){
    const a = S.get('activities', w.activityId);
    const mins = w.status === 'planned' ? `מתוכנן: ${w.plannedMinutes || '?'} דק׳` : `בוצע: ${w.doneMinutes != null ? w.doneMinutes : 0} דק׳${w.plannedMinutes ? ' מתוך ' + w.plannedMinutes : ''}`;
    const st = w.status === 'planned' ? `<button class="sm pri" data-act="runStart" data-id="${w.id}">▶ התחלת אימון</button><button class="sm" data-act="workoutDone" data-id="${w.id}">✔ בוצע</button><button class="sm" data-act="workoutSkip" data-id="${w.id}">⤼ דילוג</button>${a && a.shortMinutes && !w.short ? `<button class="sm" data-act="workoutShort" data-id="${w.id}">גרסה קצרה</button>` : ''}` : '';
    return `<div class="item"><div class="row between"><div class="grow"><div class="t">${w.time ? w.time + ' — ' : ''}${U.esc(w.name)}${w.short ? ' <span class="tag">גרסה קצרה</span>' : ''}</div>
      <div class="m">${mins}${w.effort ? ' · מאמץ: ' + w.effort + '/10' : ''}${w.note ? ' · ' + U.esc(w.note) : ''}${w.stepsDone && w.stepsDone.length ? ' · שלבים שבוצעו: ' + U.esc(w.stepsDone.join(', ')) : ''}</div></div>${badge(w.status)}</div>
      ${w.skipReason ? `<div class="m">סיבה: ${U.esc(w.skipReason)}</div>` : ''}<div class="row" style="margin-top:6px">${st}<button class="sm ghost" data-act="workoutForm" data-id="${w.id}">עריכה</button>${isLogged(w) && w.stepsDone && w.stepsDone.length ? `<button class="sm ghost" data-act="workoutToTpl" data-id="${w.id}">שמירה כתבנית</button>` : ''}<button class="sm ghost" data-act="flagItem" data-coll="workouts" data-id="${w.id}">${w.flag ? '🚩' : 'סימון לבדיקה'}</button><button class="sm ghost" data-act="workoutDel" data-id="${w.id}">מחיקה</button>${Share.threadBtn('workouts', w)}</div></div>`;
  },
  openWorkout(o){
    const ex = o.id ? S.get('workouts', o.id) : null, prev = ex ? U.clone(ex) : null;
    const w = ex ? U.clone(ex) : {id:U.uid(), date:o.date || U.today(), time:o.status === 'planned' ? '18:00' : U.nowTime(), activityId:o.activityId || '', name:'', status:o.status || 'done', plannedMinutes:null, doneMinutes:null, short:false, effort:null, note:''};
    const acts = S.db.activities.filter(a => !a.archived || a.id === w.activityId);
    UI.modal({title: ex ? 'עריכת פעילות' : (w.status === 'planned' ? 'קביעת פעילות' : 'רישום פעילות'),
      body:`<div class="grid g2"><div><label for="wd">תאריך</label><input id="wd" type="date" name="date" value="${w.date}"></div><div><label for="wt">שעה</label><input id="wt" type="time" name="time" value="${w.time || ''}"></div></div>
        <label for="wa">פעילות מהספרייה</label><select id="wa" name="activityId" data-chg="workoutPick"><option value="">— פעילות אחרת (שם חופשי) —</option>${acts.map(a => `<option value="${a.id}"${a.id === w.activityId ? ' selected' : ''}>${U.esc(a.name)} (${a.minutes} דק׳)</option>`).join('')}</select>
        <label for="wn">שם הפעילות <span class="hint">(לפעילות ספונטנית שאינה בספרייה)</span></label><input id="wn" name="name" value="${U.esc(w.activityId ? '' : w.name)}" placeholder="לדוגמה: הליכה לבית הכנסת">
        <div class="grid g2"><div><label for="ws">מצב</label><select id="ws" name="status">${opt(['planned','done','partial','skipped'], w.status, L.status)}</select></div>
        <div><label for="wp">דקות מתוכננות</label><input id="wp" name="planned" inputmode="numeric" value="${w.plannedMinutes == null ? (o.activityId ? S.get('activities', o.activityId).minutes : '') : w.plannedMinutes}"></div>
        <div><label for="wdn">דקות שבוצעו בפועל</label><input id="wdn" name="done" inputmode="decimal" value="${w.doneMinutes == null ? '' : w.doneMinutes}"></div>
        <div><label for="we">דירוג מאמץ 1–10 <span class="hint">(לא חובה)</span></label><input id="we" name="effort" inputmode="numeric" value="${w.effort == null ? '' : w.effort}"></div></div>
        <label for="wr">אם דולג או בוצע חלקית — למה? <span class="hint">(לא חובה)</span></label><select id="wr" name="reason"><option value="">לא צוין</option>${opt(REASONS, w.skipReason || '')}</select>
        <label class="chk"><input type="checkbox" name="short"${w.short ? ' checked' : ''}> להשתמש בגרסה הקצרה (אם הוגדרה)</label>
        ${!ex ? `<details><summary>חזרה קבועה (לא חובה)</summary><div class="row">${U.DAYS.map((n, i) => `<label class="chk"><input type="checkbox" name="rep" value="${i}"> ${n}</label>`).join('')}</div><label for="wu">עד תאריך</label><input id="wu" type="date" name="until" value="${U.addDays(U.today(), 27)}"></details>` : ''}
        ${Actv.prevHtml(w.activityId, w.id)}
        <label for="wno">הערה אישית</label><input id="wno" name="note" value="${U.esc(w.note || '')}">`,
      onSave(f){
        const aid = UI.val(f, 'activityId'), a = aid ? S.get('activities', aid) : null, name = a ? a.name : UI.val(f, 'name');
        if (!name) { UI.toast('יש לבחור פעילות או לכתוב שם.'); return false; }
        const date = UI.val(f, 'date'); if (!date) { UI.toast('יש לבחור תאריך.'); return false; }
        let eff = U.num(UI.val(f, 'effort')); if (eff != null) eff = Math.min(10, Math.max(1, Math.round(eff)));
        Object.assign(w, {date, time:UI.val(f, 'time'), activityId:aid, name, type: a ? a.type : 'other', status:UI.val(f, 'status'), short:UI.checked(f, 'short'), effort:eff, note:UI.val(f, 'note'), skipReason:UI.val(f, 'reason')});
        if (w.flex && date) w.flex = false;
        w.plannedMinutes = U.num(UI.val(f, 'planned')); if (w.plannedMinutes == null && a) w.plannedMinutes = Actv.minutes(a, w.short);
        w.doneMinutes = U.num(UI.val(f, 'done')); if (w.doneMinutes == null) w.doneMinutes = w.status === 'done' ? (w.plannedMinutes || 0) : 0;
        if (date > U.today() && !ex && w.status === 'done') w.status = 'planned';
        S.upsert('workouts', w); const reps = [];
        if (!ex && f.querySelector('[name=rep]')) { const days = UI.multi(f, 'rep').map(Number), until = UI.val(f, 'until'); if (days.length && until) U.range(U.addDays(date, 1), until).forEach(dd => { if (days.includes(U.dow(dd))) { const c = U.clone(w); c.id = U.uid(); c.date = dd; c.status = 'planned'; c.doneMinutes = 0; c.series = w.id; S.db.workouts.push(c); reps.push(c.id); } }); if (reps.length) S.save(); }
        const cf = Week.conflict(w.date, w.time, w.plannedMinutes); if (cf) setTimeout(() => UI.toast('⚠ הפעילות חופפת ל„' + cf.title + '”. אפשר לשנות שעה.'), 2500);
        if (isLogged(w)) Fun.did('log');
        UI.toast((ex ? 'השינויים נשמרו' : 'הפעילות נשמרה ל' + U.dayName(w.date) + (w.time ? ' ' + w.time : '')) + (reps.length ? ' ונוספו ' + reps.length + ' חזרות.' : '.'), {undo(){ if (prev) S.upsert('workouts', prev); else S.remove('workouts', w.id); reps.forEach(id => S.remove('workouts', id)); }, edit(){ Actv.openWorkout({id:w.id}); }});
      }});
  },
  prevHtml(aid, exceptId){ if (!aid) return ''; const p = S.db.workouts.filter(x => x.activityId === aid && x.id !== exceptId && isLogged(x)).sort((a, b) => b.date.localeCompare(a.date))[0];
    return p ? `<p class="hint">בפעם הקודמת (${U.fmtLong(p.date)}): ${L.status[p.status]}, ${p.doneMinutes || 0} דק׳${p.effort ? ', מאמץ ' + p.effort + '/10' : ''}${p.note ? ' — ' + U.esc(p.note) : ''}</p>` : ''; },
  finishDialog(){
    const ss = S.db.session; if (!ss) return;
    if (ss.runningSince) { ss.accum = Actv.elapsed(ss); ss.runningSince = null; S.save(); }
    const w = S.get('workouts', ss.workoutId), seq = ss.seq, work = seq.map((s, i) => ({s, i})).filter(x => x.s.kind === 'work');
    const mins = Math.max(0, U.r1(ss.accum / 60000));
    const all = work.every(x => ss.done.includes(x.i));
    UI.modal({title:'סיום אימון — מה בוצע בפועל?', saveLabel:'שמירת האימון',
      body:`<p class="info">${all ? 'כל השלבים הושלמו.' : 'האימון הסתיים לפני סופו. אפשר לשמור את מה שבוצע.'}</p>
        <label for="fm">דקות שבוצעו בפועל</label><input id="fm" name="done" inputmode="decimal" value="${mins}">
        <fieldset><legend>שלבים שבוצעו</legend>${work.map(x => `<label class="chk"><input type="checkbox" name="st" value="${x.i}"${ss.done.includes(x.i) ? ' checked' : ''}> ${Actv.stepText(x.s)}</label>`).join('')}</fieldset>
        <label for="frs">אם לא הושלם — למה? <span class="hint">(לא חובה)</span></label><select id="frs" name="reason"><option value="">לא צוין</option>${opt(REASONS, '')}</select>
        <label for="fe">דירוג מאמץ 1–10 <span class="hint">(לא חובה)</span></label><input id="fe" name="effort" inputmode="numeric">
        <label for="fn2">הערה אישית <span class="hint">(לא חובה)</span></label><input id="fn2" name="note" value="${U.esc(w.note || '')}">`,
      onSave(f){
        const done = UI.multi(f, 'st').map(Number);
        let eff = U.num(UI.val(f, 'effort')); if (eff != null) eff = Math.min(10, Math.max(1, Math.round(eff)));
        w.doneMinutes = U.num(UI.val(f, 'done')) || 0; w.effort = eff; w.note = UI.val(f, 'note'); w.skipReason = UI.val(f, 'reason');
        w.stepsDone = work.length > 1 ? done.map(i => seq[i].name) : [];
        const complete = work.length === 1 ? (ss.done.includes(work[0].i) || (w.plannedMinutes && w.doneMinutes >= w.plannedMinutes)) : done.length === work.length;
        w.status = complete ? 'done' : (w.doneMinutes > 0 || done.length ? 'partial' : 'skipped');
        S.db.session = null; S.upsert('workouts', w); location.hash = '#activity/log';
        UI.toast('האימון נשמר: ' + L.status[w.status] + '.', {edit(){ Actv.openWorkout({id:w.id}); }});
      }});
  },
  advance(markDone){
    const ss = S.db.session; if (!ss) return;
    if (markDone && ss.seq[ss.idx].kind === 'work' && !ss.done.includes(ss.idx)) ss.done.push(ss.idx);
    if (!markDone && ss.seq[ss.idx].kind === 'work') ss.skipped.push(ss.idx);
    if (ss.idx >= ss.seq.length - 1) { S.save(); Actv.finishDialog(); App.render(); return; }
    ss.idx++; ss.stepStart = Actv.elapsed(ss); S.save(); App.render();
  },
  tick(){
    const ss = S.db && S.db.session, el = document.getElementById('tm-main'); if (!ss || !el) return;
    const e = Actv.elapsed(ss), step = ss.seq[ss.idx], se = e - ss.stepStart;
    document.getElementById('tm-total').textContent = U.mmss(e);
    if (step.seconds) {
      const left = step.seconds * 1000 - se; el.textContent = U.mmss(Math.max(0, left) + 999 * (left > 0));
      if (left <= 0 && ss.runningSince && !UI.cur) { Actv.beep(); Actv.advance(true); }
    } else el.textContent = U.mmss(se);
  },
  beep(){ const snd = S.p().timerSound; if (snd === 'silent') return; if (snd === 'vibrate') { try { navigator.vibrate && navigator.vibrate(300); } catch(e){} return; } try { const c = Actv._ac || (Actv._ac = new (window.AudioContext || window.webkitAudioContext)()); const o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = .15; o.start(); o.stop(c.currentTime + .25); } catch(e){} }
};
setInterval(() => Actv.tick(), 250);

Act.workoutForm = d => Actv.openWorkout({id:d.id, date:d.date, status:d.status, activityId:d.aid});
Act.workoutPick = (d, el) => { const a = S.get('activities', el.value), f = UI.cur.form; if (a) { f.elements.planned.value = Actv.minutes(a, f.elements.short.checked); f.elements.name.value = ''; } };
Act.workoutStatus = d => { const w = S.get('workouts', d.id), prev = U.clone(w); w.status = d.st; if (d.st === 'skipped') w.doneMinutes = 0; S.save(); App.render(); UI.toast('המצב עודכן: ' + L.status[d.st], {undo(){ S.upsert('workouts', prev); }}); };
Act.workoutDone = d => { const w = S.get('workouts', d.id), prev = U.clone(w); w.status = 'done'; w.doneMinutes = w.plannedMinutes || 0; S.save(); App.render(); UI.toast('הפעילות סומנה כבוצעה.', {undo(){ S.upsert('workouts', prev); }, edit(){ Actv.openWorkout({id:w.id}); }}); };
Act.workoutShort = d => { const w = S.get('workouts', d.id), a = S.get('activities', w.activityId), prev = U.clone(w); w.short = true; w.plannedMinutes = a.shortMinutes; S.save(); App.render(); UI.toast('עברת לגרסה הקצרה (' + a.shortMinutes + ' דק׳).', {undo(){ S.upsert('workouts', prev); }}); };
Act.workoutDel = d => { const w = S.get('workouts', d.id); UI.confirm('למחוק את הפעילות „' + U.esc(w.name) + '”?', () => { S.trash('workouts', d.id); UI.toast('הפעילות הועברה לסל המחזור.', {undo(){ S.upsert('workouts', w); }}); }, {yes:'מחיקה', danger:true}); };
Act.runStart = d => {
  const cur = S.db.session;
  if (cur && cur.workoutId !== d.id && S.get('workouts', cur.workoutId)) { UI.toast('יש אימון פעיל אחר. יש לסיים אותו קודם.'); location.hash = '#activity/run'; return; }
  if (!cur || cur.workoutId !== d.id) { const w = S.get('workouts', d.id); S.db.session = {workoutId:w.id, seq:Actv.sequence(w), idx:0, accum:0, runningSince:null, stepStart:0, done:[], skipped:[]}; S.save(); }
  location.hash = '#activity/run'; App.render();
};
Act.runNow = d => { const a = S.get('activities', d.aid); const w = {id:U.uid(), date:U.today(), time:U.nowTime(), activityId:a.id, name:a.name, type:a.type, status:'planned', plannedMinutes:a.minutes, doneMinutes:0, short:false}; S.upsert('workouts', w); Act.runStart({id:w.id}); };
Act.runToggle = () => { const ss = S.db.session; if (ss.runningSince) { ss.accum = Actv.elapsed(ss); ss.runningSince = null; } else ss.runningSince = Date.now(); S.save(); App.render(); };
Act.runNext = () => Actv.advance(true);
Act.runSkip = () => Actv.advance(false);
Act.runFinish = () => Actv.finishDialog();
Act.runCancel = () => UI.confirm('לבטל את האימון הפעיל בלי לשמור את מה שבוצע?', () => { S.db.session = null; S.save(); location.hash = '#activity/log'; }, {yes:'ביטול האימון', danger:true});
Act.actFilter = (d, el) => { Actv.ui[d.k] = el.value; App.render(); };
Act.actForm = d => {
  const ex = d.id ? S.get('activities', d.id) : null;
  const draft = ex ? U.clone(ex) : {id:U.uid(), name:'', desc:'', type:'walk', place:'כל מקום', equipment:'', kind:'time', minutes:20, shortMinutes:null, steps:[], altId:'', source:'manual', sourceNote:'', archived:false};
  if (d.copy) { draft.id = U.uid(); draft.name += ' (העתק)'; }
  const v = x => x == null ? '' : x;
  const M = UI.modal({title: ex && !d.copy ? 'עריכת פעילות' : 'פעילות חדשה בספרייה', draft,
    sync(){ const f = M.form; ['name','desc','type','place','equipment','altId','source','sourceNote'].forEach(k => draft[k] = UI.val(f, k)); draft.minutes = U.num(UI.val(f, 'minutes')); draft.shortMinutes = U.num(UI.val(f, 'shortMinutes'));
      draft.steps.forEach((s, i) => { s.name = UI.val(f, 's_name_' + i); s.reps = U.num(UI.val(f, 's_reps_' + i)); s.seconds = U.num(UI.val(f, 's_sec_' + i)); s.rest = U.num(UI.val(f, 's_rest_' + i)) || 0; s.inShort = UI.checked(f, 's_short_' + i); }); },
    body: () => `<label for="an">שם</label><input id="an" name="name" value="${U.esc(draft.name)}"><label for="ad">תיאור קצר</label><input id="ad" name="desc" value="${U.esc(draft.desc)}">
      <div class="grid g2"><div><label for="at">סוג</label><select id="at" name="type">${opt(Object.keys(L.atype), draft.type, L.atype)}</select></div><div><label for="ap">מקום</label><select id="ap" name="place">${opt(L.place, draft.place)}</select></div>
      <div><label for="ae">ציוד נדרש <span class="hint">(ריק = ללא ציוד)</span></label><input id="ae" name="equipment" value="${U.esc(draft.equipment)}"></div><div><label for="am">משך משוער (דקות)</label><input id="am" name="minutes" inputmode="numeric" value="${v(draft.minutes)}"></div>
      <div><label for="as">גרסה קצרה ליום עמוס (דקות)</label><input id="as" name="shortMinutes" inputmode="numeric" value="${v(draft.shortMinutes)}"></div>
      <div><label for="al">חלופה לבחירה</label><select id="al" name="altId"><option value="">ללא</option>${S.db.activities.filter(a => !a.archived && a.id !== draft.id).map(a => `<option value="${a.id}"${a.id === draft.altId ? ' selected' : ''}>${U.esc(a.name)}</option>`).join('')}</select></div></div>
      <fieldset><legend>שלבים / תרגילים <span class="hint">(לא חובה — לפעילות לפי זמן בלבד אפשר להשאיר ריק)</span></legend>
      ${draft.steps.map((s, i) => `<div class="srow"><input name="s_name_${i}" value="${U.esc(s.name)}" placeholder="שם התרגיל" aria-label="שם תרגיל ${i + 1}"><input name="s_reps_${i}" inputmode="numeric" value="${v(s.reps)}" placeholder="חזרות" aria-label="חזרות"><input name="s_sec_${i}" inputmode="numeric" value="${v(s.seconds)}" placeholder="שניות" aria-label="משך בשניות"><input name="s_rest_${i}" inputmode="numeric" value="${v(s.rest)}" placeholder="מנוחה (שנ׳)" aria-label="מנוחה בשניות">
        <label class="chk" style="margin:0"><input type="checkbox" name="s_short_${i}"${s.inShort ? ' checked' : ''}> בקצרה</label><button type="button" class="sm ghost" data-act="stepDel" data-i="${i}">הסר</button></div>`).join('')}
      <button type="button" class="sm" data-act="stepAdd">+ הוספת שלב</button></fieldset>
      <fieldset><legend>מקור התוכנית</legend><select name="source" aria-label="מקור התוכנית"><option value="manual"${draft.source === 'manual' ? ' selected' : ''}>הוגדרה ידנית על ידי</option><option value="pro"${draft.source === 'pro' ? ' selected' : ''}>הוזנה לפי תוכנית שקיבלתי מאיש מקצוע</option></select>
      <label for="asn">הערה על המקור <span class="hint">(לא חובה)</span></label><input id="asn" name="sourceNote" value="${U.esc(draft.sourceNote || '')}"></fieldset>`,
    onSave(){ M.sync(); if (!draft.name) { UI.toast('יש לתת שם לפעילות.'); return false; } draft.steps = draft.steps.filter(s => s.name); draft.kind = draft.steps.length ? 'steps' : 'time'; if (!draft.minutes) draft.minutes = 10; S.upsert('activities', draft); UI.toast('הפעילות נשמרה בספרייה.'); }});
};
Act.stepAdd = () => { const M = UI.cur; M.sync(); M.draft.steps.push({name:'', reps:null, seconds:null, rest:0, inShort:false}); M.refresh(); };
Act.stepDel = d => { const M = UI.cur; M.sync(); M.draft.steps.splice(+d.i, 1); M.refresh(); };

Views.activity = sub => {
  sub = sub || 'log'; const t = U.today();
  let h = `<h1>🚶 פעילות</h1>${UI.tabs('activity', sub, [['log','יומן פעילות'],['week','לוח שבועי'],['lib','ספריית פעילויות']].concat(S.db.session ? [['run','אימון פעיל ⏱']] : []))}`;
  if (sub === 'week') return h + Week.view();
  if (sub === 'run') {
    const ss = S.db.session; if (!ss || !S.get('workouts', ss.workoutId)) return h + '<div class="card"><p>אין אימון פעיל כרגע. אפשר להתחיל אימון מיומן הפעילות.</p></div>';
    const w = S.get('workouts', ss.workoutId), step = ss.seq[ss.idx], next = ss.seq[ss.idx + 1], run = !!ss.runningSince, started = ss.accum > 0 || run;
    return h + `<div class="card"><p class="sub" style="text-align:center">${U.esc(w.name)}${w.short ? ' · גרסה קצרה' : ''} · שלב ${ss.idx + 1} מתוך ${ss.seq.length}</p>
      <div class="now">עכשיו: ${Actv.stepText(step)}</div>
      <div class="timer" id="tm-main" aria-label="${step.seconds ? 'זמן שנותר לשלב' : 'זמן השלב'}">00:00</div>
      <p style="text-align:center" class="sub">${step.seconds ? 'זמן שנותר לשלב' : 'זמן שעבר בשלב'} · זמן כולל: <strong id="tm-total" dir="ltr">00:00</strong> · ${run ? 'הטיימר פועל' : (started ? 'הטיימר בהשהיה' : 'הטיימר טרם הופעל')}</p>
      ${Actv.prevHtml(w.activityId, w.id).replace('class="hint"', 'class="hint" style="text-align:center"')}
      <p style="text-align:center"><strong>השלב הבא:</strong> ${next ? Actv.stepText(next) : 'סיום האימון'}</p>
      <div class="grid g4"><button class="big pri" data-act="runToggle"><span class="ic" aria-hidden="true">${run ? '⏸' : '▶'}</span>${run ? 'עצירה' : (started ? 'המשך' : 'הפעלה')}</button>
      <button class="big" data-act="runNext"><span class="ic" aria-hidden="true">⏭</span>לשלב הבא<small>סימון השלב כבוצע</small></button>
      <button class="big" data-act="runSkip"><span class="ic" aria-hidden="true">⤼</span>דילוג<small>בלי לסמן כבוצע</small></button>
      <button class="big" data-act="runFinish"><span class="ic" aria-hidden="true">🏁</span>סיום<small>שמירת מה שבוצע</small></button></div>
      <p class="hint" style="text-align:center">מקלדת: רווח — הפעלה/עצירה · חץ שמאלה — שלב הבא · S — דילוג · F — סיום</p>
      <p style="margin-top:12px" class="row"><button class="sm" data-act="runFull">⛶ מסך מלא</button><button class="sm ghost" data-act="runCancel">ביטול האימון בלי שמירה</button></p></div>`;
  }
  if (sub === 'log') {
    const flexW = S.db.workouts.filter(w => w.flex && !w.date && w.status === 'planned');
    const todayW = S.db.workouts.filter(w => w.date === t).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    const up = S.db.workouts.filter(w => w.date > t && w.status === 'planned').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 8);
    const past = S.db.workouts.filter(w => w.date && w.date < t).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 15);
    h += `<div class="card"><div class="row between"><h2>היום</h2><div class="row"><button class="pri" data-act="workoutForm">+ רישום פעילות שבוצעה</button><button data-act="workoutForm" data-status="planned">+ קביעת פעילות</button></div></div>${todayW.map(Actv.row).join('') || '<p class="sub">לא נקבעה פעילות להיום.</p>'}</div>
      ${flexW.length ? `<div class="card"><h2>🔀 פריטים גמישים — בלי יום קבוע</h2>${flexW.map(w => `<div class="item row between"><span>${U.esc(w.name)} · שבוע ${U.fmt(w.flexWeek)}</span><span class="row"><button class="sm pri" data-act="flexPlace" data-id="${w.id}">קביעת יום</button><button class="sm ghost" data-act="workoutDel" data-id="${w.id}">מחיקה</button></span></div>`).join('')}</div>` : ''}
      <div class="card"><h2>פעילויות מתוכננות</h2>${up.map(w => `<div class="m" style="margin-top:8px">${U.fmtLong(w.date)}</div>` + Actv.row(w)).join('') || '<p class="sub">אין פעילויות מתוכננות.</p>'}</div>
      <div class="card"><h2>פעילויות קודמות</h2>${past.map(w => `<div class="m" style="margin-top:8px">${U.fmtLong(w.date)}</div>` + Actv.row(w)).join('') || '<p class="sub">אין עדיין רישומים.</p>'}</div>`;
  } else {
    const u = Actv.ui, list = S.db.activities.filter(a => (!u.type || a.type === u.type) && (!u.place || a.place === u.place || a.place === 'כל מקום') && (!u.max || a.minutes <= +u.max || (a.shortMinutes && a.shortMinutes <= +u.max)) && (u.equip !== 'none' || !a.equipment));
    h += `<div class="card"><div class="row between"><h2>ספריית פעילויות</h2><button class="pri" data-act="actForm">+ פעילות אישית</button></div>
      <div class="grid g4"><div><label for="l1">סוג</label><select id="l1" data-chg="actFilter" data-k="type"><option value="">הכול</option>${opt(Object.keys(L.atype), u.type, L.atype)}</select></div>
      <div><label for="l2">מקום</label><select id="l2" data-chg="actFilter" data-k="place"><option value="">הכול</option>${opt(L.place.slice(1), u.place)}</select></div>
      <div><label for="l3">זמן פנוי</label><select id="l3" data-chg="actFilter" data-k="max"><option value="">הכול</option>${opt(['5','10','15','20','30'], u.max, {'5':'עד 5 דק׳','10':'עד 10 דק׳','15':'עד 15 דק׳','20':'עד 20 דק׳','30':'עד 30 דק׳'})}</select></div>
      <div><label for="l4">ציוד</label><select id="l4" data-chg="actFilter" data-k="equip"><option value="">הכול</option><option value="none"${u.equip === 'none' ? ' selected' : ''}>ללא ציוד</option></select></div></div>
      <p class="info">הפעילויות בספרייה הן כלליות. התוכנה אינה בונה תוכנית אימון אישית: כל תוכנית כאן הוגדרה ידנית או הוזנה לפי הנחיית איש מקצוע.</p>
      ${list.map(a => { const alt = a.altId && S.get('activities', a.altId);
        return `<div class="item"><div class="row between"><div class="grow"><div class="t">${U.esc(a.name)}${a.archived ? ' <span class="tag">לא בשימוש</span>' : ''}</div>
        <div class="m"><span class="tag">${L.atype[a.type]}</span><span class="tag">${U.esc(a.place)}</span>${U.esc(a.desc)} · ${a.minutes} דק׳${a.shortMinutes ? ' · גרסה קצרה: ' + a.shortMinutes + ' דק׳' : ''} · ציוד: ${a.equipment ? U.esc(a.equipment) : 'ללא'}${alt ? ' · חלופה: ' + U.esc(alt.name) : ''}</div>
        ${a.steps.length ? `<div class="m">שלבים: ${a.steps.map(Actv.stepText).join(' · ')}</div>` : ''}
        <div class="m">${a.source === 'pro' ? 'הוזנה לפי תוכנית מאיש מקצוע' : 'הוגדרה ידנית'}${a.sourceNote ? ' — ' + U.esc(a.sourceNote) : ''}</div></div>
        <div class="row">${a.archived ? '' : `<button class="sm pri" data-act="runNow" data-aid="${a.id}">▶ התחלה עכשיו</button><button class="sm" data-act="workoutForm" data-aid="${a.id}" data-status="planned">קביעה ביומן</button>`}<button class="sm ghost" data-act="actForm" data-id="${a.id}">עריכה</button><button class="sm ghost" data-act="actForm" data-id="${a.id}" data-copy="1">שכפול</button><button class="sm ghost" data-act="archive" data-coll="activities" data-id="${a.id}">${a.archived ? 'החזרה לשימוש' : 'הוצאה משימוש'}</button></div></div></div>`; }).join('') || '<p class="sub">אין פעילויות שמתאימות לסינון.</p>'}</div>`;
  }
  return h;
};

Act.runFull = () => { const el = document.documentElement; if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(() => UI.toast('מסך מלא אינו זמין כאן. אפשר ללחוץ F11.')); };
Act.workoutToTpl = d => { const w = S.get('workouts', d.id), a = S.get('activities', w.activityId); const steps = a ? a.steps.filter(s => w.stepsDone.includes(s.name)).map(s => U.clone(s)) : [];
  const n = {id:U.uid(), name:w.name + ' — כפי שבוצע ' + U.fmtShort(w.date), desc:'נשמר מאימון שבוצע בפועל.', type:w.type, place:a ? a.place : 'כל מקום', equipment:a ? a.equipment : '', kind: steps.length ? 'steps' : 'time', minutes:Math.max(1, Math.round(w.doneMinutes || 1)), shortMinutes:null, steps, altId:'', source:'manual', sourceNote:'', archived:false, history:[{at:Date.now(), text:'נוצר מאימון ' + U.fmt(w.date)}]};
  S.upsert('activities', n); UI.toast('נשמר כפעילות חדשה בספרייה.'); };
document.addEventListener('visibilitychange', () => { const ss = S.db && S.db.session; if (document.hidden && ss && ss.runningSince && S.p().autoPauseHidden) { ss.accum = Actv.elapsed(ss); ss.runningSince = null; ss.autoPaused = true; S.save(); } });
