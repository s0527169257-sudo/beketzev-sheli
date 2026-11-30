'use strict';
/* =====================================================================
   שיתוף עם איש מקצוע.
   בגרסה האישית אין שרת בענן, ולכן „שרת ההדגמה” רץ מקומית באותו מחשב
   (אחסון נפרד). השרת בודק הרשאות בכל בקשה — גם בקישור ישיר — והלקוח
   שולח פעולות דרך תור יוצא עם מזהה פעולה ייחודי (שליחה חוזרת אינה יוצרת כפילות).
   ===================================================================== */
const Net = {
  online(){ return navigator.onLine && !S.db.simOffline; },
  label(){ return Net.online() ? 'מחובר' : 'לא מחובר'; }
};
const Server = {
  key(){ return 'bekitzbi_demo_server' + (Sandbox.on() ? '_sandbox' : ''); },
  load(){ try { return JSON.parse(localStorage.getItem(Server.key())) || null; } catch(e){ return null; } },
  db(){ let d = Server.load(); if (!d) { d = {grants:{}, records:{}, messages:[], processed:{}, log:[], pros:{pro_demo:{id:'pro_demo', name:'המאמן (חשבון הדגמה)', role:'coach'}}}; Server.save(d); } return d; },
  save(d){ localStorage.setItem(Server.key(), JSON.stringify(d)); },
  TYPE_SCOPE: {workout:'activity', meal:'food', measurement:'measures', summary:'summaries', habit:'habits'},
  grantOk(g, now){ if (!g) return 'השיתוף לא קיים.'; if (g.status === 'revoked') return 'השיתוף בוטל.'; if (g.status === 'paused' && (!g.pausedUntil || g.pausedUntil >= (now || U.today()))) return 'השיתוף מושהה.'; if (g.expires && g.expires < (now || U.today())) return 'תוקף השיתוף פג.'; return null; },
  // ---- פעולות שהמשתמש שולח (נקראות מהתור היוצא) ----
  handle(op){
    if (!Net.online()) return {ok:false, retry:true, error:'אין חיבור'};
    const d = Server.db();
    if (d.processed[op.opId]) return Object.assign({dup:true}, d.processed[op.opId]); // שליחה חוזרת — אותה תשובה, בלי כפילות
    let res;
    const g = op.grantId && d.grants[op.grantId];
    if (op.kind === 'grant') { d.grants[op.payload.grantId] = Object.assign({}, op.payload, {status:'active', created:Date.now()}); d.records[op.payload.grantId] = {}; res = {ok:true}; d.log.push({at:Date.now(), text:'נפתח שיתוף', grantId:op.payload.grantId}); }
    else if (op.kind === 'update-grant') { if (!g) res = {ok:false, error:'השיתוף לא קיים.'}; else { Object.assign(g, op.payload); if (g.status === 'revoked') d.records[op.grantId] = {}; res = {ok:true}; d.log.push({at:Date.now(), text:'השיתוף עודכן: ' + g.status, grantId:op.grantId}); } }
    else {
      const bad = Server.grantOk(g);
      if (bad) res = {ok:false, forbidden:true, error:bad};
      else if (op.kind === 'snapshot') {
        const recs = {}; let rejected = 0;
        op.payload.records.forEach(r => { if (g.scopes[Server.TYPE_SCOPE[r.type]] && (!g.from || !r.date || r.date >= g.from)) recs[r.id] = r; else rejected++; }); // בדיקת הרשאה גם בצד השרת
        d.records[op.grantId] = recs; res = {ok:true, rejected};
      } else if (op.kind === 'message') {
        const m = op.payload, rec = m.itemId ? (d.records[op.grantId] || {})[m.itemId] : null;
        if (m.itemId && !rec) res = {ok:false, forbidden:true, error:'הרשומה אינה כלולה בשיתוף.'};
        else { d.messages.push(Object.assign({}, m, {grantId:op.grantId, author:'user', at:Date.now(), serverAt:Date.now()})); res = {ok:true}; d.log.push({at:Date.now(), text:'הודעה מהמשתמש', grantId:op.grantId}); }
      } else if (op.kind === 'decision') {
        const pm = d.messages.find(x => x.id === op.payload.proposalId);
        if (!pm) res = {ok:false, error:'ההצעה לא נמצאה.'}; else { pm.status = op.payload.status; pm.userReply = op.payload.reply || ''; pm.decidedAt = Date.now(); res = {ok:true}; d.log.push({at:Date.now(), text:'החלטה על הצעה: ' + op.payload.status, grantId:op.grantId}); }
      } else res = {ok:false, error:'פעולה לא מוכרת'};
    }
    if (!res.retry) d.processed[op.opId] = res;
    Server.save(d); return res;
  },
  pull(grantIds){ if (!Net.online()) return null; const d = Server.db(); return {messages:d.messages.filter(m => grantIds.includes(m.grantId)), grants:grantIds.map(id => d.grants[id]).filter(Boolean)}; },
  // ---- צד איש המקצוע: כל קריאה עוברת בדיקת הרשאה ----
  proGrants(proId){ const d = Server.db(); return Object.values(d.grants).filter(g => g.proId === proId && !Server.grantOk(g)); },
  proRecord(proId, grantId, itemId){
    const d = Server.db(), g = d.grants[grantId];
    if (!g || g.proId !== proId) return {error:'אין לך הרשאה לפתוח רשומה זו.'};
    const bad = Server.grantOk(g); if (bad) return {error:'הגישה נחסמה: ' + bad};
    const r = (d.records[grantId] || {})[itemId]; if (!r) return {error:'הרשומה אינה כלולה בשיתוף.'};
    if (!g.scopes[Server.TYPE_SCOPE[r.type]]) return {error:'הרשומה אינה בתחום השיתוף.'};
    return {grant:g, record:r, messages:d.messages.filter(m => m.grantId === grantId && m.itemId === itemId)};
  },
  proRecords(proId, grantId){ const d = Server.db(), g = d.grants[grantId]; if (!g || g.proId !== proId) return {error:'אין הרשאה.'}; const bad = Server.grantOk(g); if (bad) return {error:'הגישה נחסמה: ' + bad};
    return {grant:g, records:Object.values(d.records[grantId] || {}).filter(r => g.scopes[Server.TYPE_SCOPE[r.type]]), messages:d.messages.filter(m => m.grantId === grantId)}; },
  proSend(proId, grantId, msg){
    if (!Net.online()) return {error:'אין חיבור. נסו שוב כשיש רשת.'};
    const d = Server.db(), g = d.grants[grantId];
    if (!g || g.proId !== proId) return {error:'אין הרשאה.'}; const bad = Server.grantOk(g); if (bad) return {error:bad};
    if (msg.itemId && !(d.records[grantId] || {})[msg.itemId]) return {error:'הרשומה אינה כלולה בשיתוף.'};
    if (d.messages.some(m => m.id === msg.id)) return {ok:true, dup:true};
    d.messages.push(Object.assign({}, msg, {grantId, author:'pro', authorName:d.pros[proId].name, at:Date.now(), status: msg.kind === 'proposal' ? 'open' : undefined}));
    d.log.push({at:Date.now(), text: msg.kind === 'proposal' ? 'הוצעה תוכנית' : 'תגובה מאיש המקצוע', grantId}); Server.save(d); return {ok:true};
  }
};
const Sync = {
  status: '', last: null,
  queue(kind, grantId, payload){ const op = {opId:'op_' + U.uid(), kind, grantId, payload, status:'pending', at:Date.now(), tries:0}; S.db.outbox.push(op); S.save(); Sync.run(); return op; },
  run(){
    if (!S.db || !S.db.profile) return;
    let changed = false;
    S.db.outbox.filter(o => o.status === 'pending').forEach(o => {
      o.tries++; const r = Server.handle(o);
      if (r.retry) return;
      changed = true; o.status = r.ok ? 'sent' : 'failed'; o.error = r.error || ''; o.doneAt = Date.now();
      if (o.kind === 'message') { const c = S.db.comments.find(x => x.opId === o.opId); if (c) { c.status = r.ok ? 'sent' : 'failed'; c.error = r.error || ''; } }
    });
    const gids = S.db.contacts.filter(c => c.grantId).map(c => c.grantId), p = Server.pull(gids);
    if (p) { Sync.last = Date.now();
      p.messages.filter(m => m.author === 'pro').forEach(m => { if (!S.db.comments.some(c => c.id === m.id)) { const c = S.db.contacts.find(x => x.grantId === m.grantId); S.db.comments.push(Object.assign({}, m, {status:'received', contactId:c && c.id, read:false})); changed = true;
          if (S.p().notifyComments) UI.toast('💬 הגיעה תגובה מ' + (c ? c.name : 'איש המקצוע'));
          S.log((m.kind === 'proposal' ? 'הצעת שינוי חדשה' : 'תגובה חדשה') + ' מ' + (c ? c.name : 'איש המקצוע'), {coll:'comments', id:m.id}); } });
      p.grants.forEach(g => { const c = S.db.contacts.find(x => x.grantId === g.grantId); if (c && c.serverStatus !== g.status) { c.serverStatus = g.status; changed = true; } });
    }
    if (changed) { S.save(); if (!UI.cur) App.render(); }
  },
  pending(){ return S.db.outbox.filter(o => o.status === 'pending'); },
  stLabel(st){ return {pending:'⏳ ממתין לשליחה', sent:'✔ נשלח', failed:'⚠ השיתוף לא הושלם', received:'📥 התקבל'}[st] || st; }
};
setInterval(() => { try { Sync.run(); } catch(e){ console.error(e); } }, 8000);
window.addEventListener('online', () => Sync.run());

const Share = {
  SCOPES: {activity:'פעילות והערות עליה', food:'יומן אוכל', measures:'מדידות', summaries:'סיכומים שבועיים', habits:'הרגלים'},
  ROLES: {coach:'מאמן', dietitian:'דיאטן', partner:'שותף אחריות', family:'בן משפחה'},
  activeContacts(){ return S.db.contacts.filter(c => c.status !== 'revoked'); },
  from(c){ return c.periodDays ? U.addDays(U.today(), -c.periodDays + 1) : ''; },
  // בניית הנתונים לשיתוף — רק התחומים והתקופה שנבחרו
  snapshot(c){
    const from = Share.from(c), inP = d => !from || d >= from, recs = [];
    if (c.scopes.activity) S.db.workouts.filter(w => w.date && inP(w.date)).forEach(w => recs.push({id:w.id, type:'workout', date:w.date, title:w.name, data:{time:w.time, status:w.status, plannedMinutes:w.plannedMinutes, doneMinutes:w.doneMinutes, effort:w.effort, note:w.note || '', skipReason:w.skipReason || '', activityId:w.activityId}}));
    if (c.scopes.food) S.db.meals.filter(m => inP(m.date)).forEach(m => recs.push({id:m.id, type:'meal', date:m.date, title:L.meal[m.mealType] + ': ' + Food.title(m), data:{status:m.status, items:(m.items || []).map(i => ({name:i.name, qty:i.qty, unit:i.unit}))}}));
    if (c.scopes.measures) S.db.measurements.filter(m => inP(m.date)).forEach(m => recs.push({id:m.id, type:'measurement', date:m.date, title:'מדידה', data:{weight:m.weight, waist:m.waist}}));
    if (c.scopes.habits) S.db.habitLog.filter(l => inP(l.date)).forEach(l => { const h = S.get('habits', l.habitId); if (h) recs.push({id:l.id, type:'habit', date:l.date, title:h.name, data:{status:l.status}}); });
    if (c.scopes.summaries) Object.keys(S.db.weekReviews).filter(inP).forEach(ws => { const r = Weekly.data(ws, U.addDays(ws, 6)), rv = S.db.weekReviews[ws]; recs.push({id:'sum_' + ws, type:'summary', date:ws, title:'סיכום שבוע ' + U.fmt(ws), data:{planned:r.wPlan.length, done:r.wDone.length, partial:r.wPart.length, skipped:r.wSkip.length, noReport:r.wNoRep.length, worked:rv.worked, hard:rv.hard, change:rv.change}}); });
    return recs;
  },
  push(c){ if (c.status === 'revoked' || !c.grantId) return; Sync.queue('snapshot', c.grantId, {records:Share.snapshot(c)}); },
  itemType(coll){ return {workouts:'activity', meals:'food', measurements:'measures'}[coll]; },
  threadBtn(coll, x){ const n = S.db.comments.filter(c => c.itemId === x.id).length; if (!n && !Share.activeContacts().length) return '';
    const open = S.db.comments.some(c => c.itemId === x.id && c.author === 'pro' && !c.read);
    return `<button class="sm ghost thread" data-act="thread" data-coll="${coll}" data-id="${x.id}">💬 ${n ? n + ' הערות' : 'הערה'}${open ? ' • חדש' : ''}</button>`; },
  waitingForMe(){ const out = [];
    S.db.comments.filter(c => c.author === 'pro' && (c.kind === 'proposal' ? c.status === 'open' || !c.userStatus : !c.read)).forEach(c => { if (c.kind === 'proposal' && c.userStatus) return;
      out.push({who:(S.db.contacts.find(x => x.id === c.contactId) || {}).name || 'איש מקצוע', text:(c.kind === 'proposal' ? 'הצעת שינוי: ' : '') + c.text, link: c.kind === 'proposal' ? {act:'proposalOpen', id:c.id} : (c.itemId ? {act:'thread', coll:c.itemType === 'meal' ? 'meals' : 'workouts', id:c.itemId} : null)}); });
    return out; },
  askCoach(){
    const cs = Share.activeContacts().filter(c => c.scopes.activity);
    if (!cs.length) return UI.modal({title:'שאלה למאמן', body:'<p>עדיין לא שיתפת פעילות עם איש מקצוע. אפשר לפתוח שיתוף ולבחור מה כלול בו.</p>', footer:'<a class="btn pri" href="#work/share">פתיחת שיתוף</a>'});
    const ws = S.db.workouts.filter(w => w.date && w.date >= U.addDays(U.today(), -14)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
    UI.modal({title:'שאלה למאמן', saveLabel:'המשך לתצוגה של מה יישלח', body:`<label for="ac">למי</label><select id="ac" name="c">${cs.map(c => `<option value="${c.id}">${U.esc(c.name)}</option>`).join('')}</select>
      <label for="aw">על איזו פעילות?</label><select id="aw" name="w">${ws.map(w => `<option value="${w.id}">${U.fmtShort(w.date)} · ${U.esc(w.name)} · ${L.status[w.status]}</option>`).join('')}</select><label for="aq">השאלה</label><textarea id="aq" name="q" rows="3"></textarea>`,
      onSave(f){ const q = UI.val(f, 'q'); if (!q) { UI.toast('יש לכתוב שאלה.'); return false; } const c = S.get('contacts', UI.val(f, 'c')), w = S.get('workouts', UI.val(f, 'w')); setTimeout(() => Share.previewSend(c, 'workouts', w, q, 'question'), 0); }});
  },
  previewSend(c, coll, item, text, kind){
    const rec = item ? Share.snapshot(Object.assign({}, c, {periodDays:0})).find(r => r.id === item.id) : null;
    UI.modal({title:'תצוגה מקדימה — מה יישלח ל' + c.name, saveLabel:'שליחה',
      body:`<p><strong>ההודעה:</strong> ${U.esc(text)}</p>${item ? (rec ? `<p><strong>הרשומה שתצורף:</strong></p><pre class="pre">${U.esc(Share.recText(rec))}</pre>` : `<p class="note">רשומה זו אינה בתחום השיתוף עם ${U.esc(c.name)}. אפשר להוסיף את התחום ב„מה אני משתף” או לשלוח בלי הרשומה.</p>`) : ''}
        <p class="hint">${Net.online() ? 'ההודעה תישלח עכשיו.' : 'אין חיבור — ההודעה תסומן „ממתין לשליחה” ותישלח כשהחיבור יחזור.'}</p>`,
      onSave(){ if (item && !rec) return false; Share.send(c, coll, item, text, kind); }});
  },
  send(c, coll, item, text, kind){
    if (item) Share.push(c);
    const id = 'msg_' + U.uid(), op = {opId:'op_' + U.uid(), kind:'message', grantId:c.grantId, payload:{id, itemId:item ? item.id : null, itemType:item ? (coll === 'meals' ? 'meal' : 'workout') : null, text, kind:kind || 'comment'}, status:'pending', at:Date.now(), tries:0};
    S.db.comments.push({id, opId:op.opId, grantId:c.grantId, contactId:c.id, itemId:item ? item.id : null, itemType:op.payload.itemType, author:'me', text, kind:kind || 'comment', at:Date.now(), status:'pending', to:c.id});
    S.db.outbox.push(op); S.save(); Sync.run();
    const st = S.db.comments.find(x => x.id === id).status;
    UI.toast(st === 'sent' ? 'נשלח ל' + c.name + '.' : st === 'failed' ? 'השיתוף לא הושלם: ' + (S.db.comments.find(x => x.id === id).error || '') : 'ממתין לשליחה — יישלח כשיהיה חיבור.');
  },
  recText(r){ const d = r.data; if (r.type === 'workout') return `${U.fmtLong(r.date)} ${d.time || ''} · ${r.title}\nמצב: ${L.status[d.status] || d.status} · ${d.doneMinutes || 0} מתוך ${d.plannedMinutes || '?'} דק׳${d.effort ? ' · מאמץ ' + d.effort + '/10' : ''}${d.skipReason ? '\nסיבה: ' + d.skipReason : ''}${d.note ? '\nהערה: ' + d.note : ''}`;
    if (r.type === 'meal') return `${U.fmtLong(r.date)} · ${r.title}\n${(d.items || []).map(i => i.name + ' ' + (i.qty == null ? '(כמות לא ידועה)' : i.qty + ' ' + i.unit)).join(', ')}`;
    if (r.type === 'summary') return `${r.title}\nתוכנן ${d.planned} · בוצע ${d.done} · חלקית ${d.partial} · דולג ${d.skipped} · אין דיווח ${d.noReport}${d.change ? '\nמה לשנות: ' + d.change : ''}`;
    return r.title + ' ' + JSON.stringify(d); }
};
Act.thread = d => {
  const x = S.get(d.coll, d.id); if (!x) return;
  const msgs = S.db.comments.filter(c => c.itemId === d.id).sort((a, b) => a.at - b.at); msgs.forEach(c => { if (c.author === 'pro') c.read = true; }); S.save();
  const scope = Share.itemType(d.coll), cs = Share.activeContacts();
  UI.modal({title:'💬 הערות — ' + (x.mealType ? L.meal[x.mealType] : x.name) + (x.date ? ' · ' + U.fmtShort(x.date) : ''), saveLabel:'הוספה',
    body:`${msgs.map(c => `<div class="msg ${c.author === 'me' ? 'me' : ''}"><div class="m">${c.author === 'me' ? 'אני' + (c.to ? ' ← ' + U.esc((S.get('contacts', c.to) || {}).name || '') : ' (פרטי)') : U.esc(c.authorName || 'איש מקצוע')} · ${new Date(c.at).toLocaleString('he-IL')}${c.kind === 'question' ? ' · שאלה' : ''}${c.author === 'me' && c.to ? ' · ' + Sync.stLabel(c.status) : ''}</div>${U.esc(c.text)}${c.kind === 'proposal' ? ` <button type="button" class="sm" data-act="proposalOpen" data-id="${c.id}">לפרטי ההצעה</button>` : ''}</div>`).join('') || '<p class="hint">אין עדיין הערות על פריט זה.</p>'}
      <label for="tt">הערה חדשה</label><textarea id="tt" name="t" rows="2"></textarea>
      <div class="grid g2"><div><label for="to">מי יראה את ההערה?</label><select id="to" name="to"><option value="">רק אני (פרטי — ברירת מחדל)</option>${cs.map(c => `<option value="${c.id}"${c.scopes[scope] ? '' : ' disabled'}>${U.esc(c.name)}${c.scopes[scope] ? '' : ' — תחום זה אינו משותף'}</option>`).join('')}</select></div>
      <div><label for="tk">סוג</label><select id="tk" name="k"><option value="comment">הערה</option><option value="question">שאלה שמחכה לתשובה</option></select></div></div>`,
    onSave(f){ const t = UI.val(f, 't'); if (!t) { UI.toast('יש לכתוב הערה.'); return false; } const to = UI.val(f, 'to');
      if (!to) { S.db.comments.push({id:'msg_' + U.uid(), itemId:x.id, itemType:d.coll === 'meals' ? 'meal' : 'workout', author:'me', text:t, kind:UI.val(f, 'k'), at:Date.now(), status:'local'}); S.save(); UI.toast('ההערה נשמרה אצלך בלבד.'); return; }
      const c = S.get('contacts', to); setTimeout(() => Share.previewSend(c, d.coll, x, t, UI.val(f, 'k')), 0); }});
};
/* ---------- הצעת שינוי ---------- */
Share.propTargets = c => { const pr = c.proposal; const t = U.today();
  return S.db.workouts.filter(w => w.status === 'planned' && w.date && w.date >= pr.effective && (pr.activityId ? w.activityId === pr.activityId : U.norm(w.name) === U.norm(pr.activityName))); };
Act.proposalOpen = d => {
  const c = S.db.comments.find(x => x.id === d.id); if (!c) return; c.read = true; S.save(); const pr = c.proposal, targets = Share.propTargets(c), done = !!c.userStatus;
  const rows = targets.length ? targets.map(w => `<tr><td>${U.esc(w.name)}</td><td>${U.fmtLong(w.date)} <bdi>${w.time || '—'}</bdi></td><td>${pr.day != null && pr.day !== '' ? U.dayName(U.addDays(U.weekStart(w.date), +pr.day)) + ' ' + U.fmtShort(U.addDays(U.weekStart(w.date), +pr.day)) : U.fmtLong(w.date)} <bdi>${pr.time || w.time}</bdi>${pr.minutes ? ' · ' + pr.minutes + ' דק׳' : ''}</td></tr>`).join('')
    : `<tr><td>${U.esc(pr.activityName)}</td><td>אין פריט מתוכנן</td><td>יתווסף: ${pr.day !== '' && pr.day != null ? 'יום ' + U.DAYS[+pr.day] : ''} <bdi>${pr.time || ''}</bdi> בשבוע של ${U.fmt(U.weekStart(pr.effective))}</td></tr>`;
  UI.modal({title:'הצעת שינוי מ' + (c.authorName || 'איש מקצוע'), saveLabel: done ? '' : 'אישור — להכניס ללוח',
    body:`<p>${U.esc(c.text)}</p><p class="info">השינוי יחול החל מ־<strong>${U.fmtLong(pr.effective)}</strong>. ההצעה הוזנה בידי איש המקצוע; ההחלטה אם לאשר היא שלך.</p>
      <div class="tw"><table><thead><tr><th>פעילות</th><th>התכנון הנוכחי</th><th>השינוי המוצע</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${done ? `<p><strong>ההחלטה שלך:</strong> ${{approved:'אושר ונכנס ללוח', revise:'ביקשת שינוי', rejected:'נדחה'}[c.userStatus]} · ${Sync.stLabel((S.db.outbox.find(o => o.opId === c.decisionOp) || {}).status || 'sent')}${c.applied && c.applied.before.length ? '<br><span class="hint">הגרסה הקודמת נשמרה: ' + c.applied.before.map(b => U.esc(b.name) + ' ' + U.fmtShort(b.date) + ' ' + (b.time || '')).join(', ') + '</span>' : ''}</p>${c.applied ? `<p><label class="chk">איך היה בפועל? <select data-chg="propFit" data-id="${c.id}" style="width:auto"><option value="">לבחירה</option>${opt(['היה נוח','היה קשה ליישום','עוד לא ניסיתי'], c.fit)}</select></label></p>` : ''}` :
      `<label for="pr">תגובה (לא חובה; חובה בבקשת שינוי)</label><input id="pr" name="reply">`}`,
    footer: done ? '' : `<button type="button" data-act="proposalDecide" data-id="${c.id}" data-st="revise">בקשת שינוי</button><button type="button" class="danger" data-act="proposalDecide" data-id="${c.id}" data-st="rejected">דחייה</button>`,
    onSave: done ? null : () => { Act.proposalDecide({id:c.id, st:'approved'}); return false; }});
};
Act.propFit = (d, el) => { const c = S.db.comments.find(x => x.id === d.id); c.fit = el.value; S.save(); UI.toast('נשמר. אפשר לשתף את זה בהערה.'); };
Act.proposalDecide = d => {
  const c = S.db.comments.find(x => x.id === d.id); if (c.userStatus) { UI.toast('כבר התקבלה החלטה על הצעה זו.'); return; }
  const reply = UI.cur && UI.cur.form.elements.reply ? UI.cur.form.elements.reply.value.trim() : '';
  if (d.st === 'revise' && !reply) { UI.toast('כתבו מה לשנות בהצעה.'); UI.cur.form.elements.reply.focus(); return; }
  const contact = S.db.contacts.find(x => x.grantId === c.grantId);
  if (d.st === 'approved') {
    const pr = c.proposal, targets = Share.propTargets(c), before = targets.map(w => U.clone(w)), created = [];
    if (targets.length) targets.forEach(w => { if (pr.day !== '' && pr.day != null) w.date = U.addDays(U.weekStart(w.date), +pr.day); if (pr.time) w.time = pr.time; if (pr.minutes) w.plannedMinutes = pr.minutes; w.fromProposal = c.id; w.source = 'pro'; });
    else { const ws0 = U.weekStart(pr.effective), date = U.addDays(ws0, pr.day !== '' && pr.day != null ? +pr.day : U.dow(pr.effective)), a = S.db.activities.find(x => x.id === pr.activityId);
      const w = {id:U.uid(), date: date < pr.effective ? U.addDays(date, 7) : date, time:pr.time || '', activityId:a ? a.id : '', name:pr.activityName, type:a ? a.type : 'other', status:'planned', plannedMinutes:pr.minutes || (a && a.minutes) || null, doneMinutes:0, fromProposal:c.id, source:'pro'}; S.db.workouts.push(w); created.push(w.id); }
    c.applied = {before, created, at:Date.now()};
    S.log('הצעת שינוי אושרה ונכנסה ללוח: ' + pr.activityName, {coll:'comments', id:c.id});
  }
  c.userStatus = d.st; c.userReply = reply; c.status = d.st;
  const op = Sync.queue('decision', c.grantId, {proposalId:c.id, status:d.st, reply}); c.decisionOp = op.opId; S.save();
  UI.close(); App.render();
  UI.toast({approved:'ההצעה אושרה ונכנסה ללוח.', revise:'בקשת השינוי נשלחה.', rejected:'ההצעה נדחתה.'}[d.st] + (op.status === 'pending' ? ' (ממתין לשליחה)' : op.status === 'failed' ? ' — השיתוף לא הושלם: ' + op.error : ''));
};
/* ---------- ניהול שיתופים ---------- */
Act.contactForm = d => {
  const ex = d.id ? S.get('contacts', d.id) : null, c = ex ? U.clone(ex) : {id:U.uid(), name:'המאמן (חשבון הדגמה)', role:'coach', proId:'pro_demo', scopes:{activity:true}, periodDays:7, expires:U.addDays(U.today(), 30), status:'active', created:Date.now()};
  UI.modal({title: ex ? 'עריכת שיתוף' : 'שיתוף חדש', saveLabel: ex ? 'שמירה' : 'המשך לתצוגה מקדימה',
    body:`<label for="cn">שם</label><input id="cn" name="name" value="${U.esc(c.name)}"><label for="cr">תפקיד</label><select id="cr" name="role">${opt(Object.keys(Share.ROLES), c.role, Share.ROLES)}</select>
      <p class="hint">בגרסה הנוכחית השיתוף מתבצע מול „שרת הדגמה” מקומי, ואיש המקצוע הוא חשבון הדגמה שנפתח מאותו מחשב (תפריט „עבודה משותפת” ← „כניסה כאיש המקצוע”).</p>
      <fieldset><legend>מה לשתף? (כל תחום בנפרד)</legend>${Object.keys(Share.SCOPES).map(k => `<label class="chk"><input type="checkbox" name="sc" value="${k}"${c.scopes[k] ? ' checked' : ''}> ${Share.SCOPES[k]}</label>`).join('')}</fieldset>
      <div class="grid g2"><div><label for="cp">תקופת הנתונים</label><select id="cp" name="period">${opt(['7','30','90','0'], String(c.periodDays), {'7':'השבוע האחרון','30':'החודש האחרון','90':'שלושה חודשים','0':'הכול'})}</select></div><div><label for="ce">הגישה בתוקף עד</label><input id="ce" type="date" name="expires" value="${c.expires || ''}"></div></div>`,
    onSave(f){ c.name = UI.val(f, 'name') || 'איש מקצוע'; c.role = UI.val(f, 'role'); c.scopes = {}; UI.multi(f, 'sc').forEach(k => c.scopes[k] = true); c.periodDays = +UI.val(f, 'period'); c.expires = UI.val(f, 'expires');
      if (!Object.keys(c.scopes).length) { UI.toast('יש לבחור תחום אחד לפחות.'); return false; }
      if (ex) { Object.assign(ex, c); S.save(); Sync.queue('update-grant', ex.grantId, {scopes:c.scopes, expires:c.expires, from:Share.from(c)}); Share.push(ex); UI.toast('השיתוף עודכן.'); return; }
      setTimeout(() => Share.preview(c, true), 0); }});
};
Share.preview = (c, isNew) => {
  const recs = Share.snapshot(c), by = {}; recs.forEach(r => (by[r.type] = by[r.type] || []).push(r));
  const T = {workout:'פעילויות', meal:'ארוחות', measurement:'מדידות', habit:'הרגלים', summary:'סיכומים'};
  UI.modal({title:'תצוגה מקדימה — מה ' + c.name + ' יראה', saveLabel: isNew ? 'אישור ופתיחת השיתוף' : '',
    body:`<p>תחומים: <strong>${Object.keys(c.scopes).map(k => Share.SCOPES[k]).join(', ')}</strong> · תקופה: ${c.periodDays ? c.periodDays + ' ימים אחרונים' : 'הכול'} · בתוקף עד ${c.expires ? U.fmt(c.expires) : 'ללא הגבלה'}</p>
      ${Object.keys(T).map(k => `<p>${T[k]}: <strong>${(by[k] || []).length}</strong>${(by[k] || []).length ? '' : ' (לא נכלל)'}</p>`).join('')}
      ${recs.slice(0, 8).map(r => `<pre class="pre">${U.esc(Share.recText(r))}</pre>`).join('')}${recs.length > 8 ? `<p class="hint">ועוד ${recs.length - 8} רשומות…</p>` : ''}
      <p class="hint">מה שלא נבחר — למשל ${c.scopes.food ? 'מדידות' : 'יומן האוכל'} — נשאר פרטי ואינו נשלח.</p>`,
    onSave: isNew ? () => { c.grantId = 'g_' + U.uid(); S.db.contacts.push(c); S.save(); Sync.queue('grant', c.grantId, {grantId:c.grantId, proId:c.proId || 'pro_demo', ownerName:S.p().name || 'משתמש', scopes:c.scopes, expires:c.expires, from:Share.from(c)}); Share.push(c);
      S.db.shareLog.push({at:Date.now(), text:'נפתח שיתוף עם ' + c.name}); S.save(); UI.toast(Net.online() ? 'השיתוף נפתח ונשלח.' : 'השיתוף נשמר — ממתין לשליחה עד שיהיה חיבור.'); } : null});
};
Act.contactPreview = d => Share.preview(S.get('contacts', d.id), false);
Act.contactRevoke = d => { const c = S.get('contacts', d.id); UI.confirm('לבטל את הגישה של ' + U.esc(c.name) + '? הנתונים שלך נשארים אצלך.', () => { c.status = 'revoked'; S.save(); Sync.queue('update-grant', c.grantId, {status:'revoked'}); S.db.shareLog.push({at:Date.now(), text:'בוטל שיתוף עם ' + c.name}); S.save(); UI.toast('הגישה בוטלה' + (Net.online() ? '.' : ' — ממתין לשליחה.')); }, {yes:'ביטול הגישה', danger:true}); };
Act.contactPause = d => { const c = S.get('contacts', d.id); UI.modal({title:'השהיית השיתוף עם ' + c.name, saveLabel:'השהיה', body:`<label for="pu">עד תאריך</label><input id="pu" type="date" name="u" value="${U.addDays(U.today(), 14)}"><p class="hint">עד אז ${U.esc(c.name)} לא יוכל לראות דבר. לאחר החידוש הוא יראה: ${Object.keys(c.scopes).map(k => Share.SCOPES[k]).join(', ')}.</p>`,
  onSave(f){ c.status = 'paused'; c.pausedUntil = UI.val(f, 'u'); S.save(); Sync.queue('update-grant', c.grantId, {status:'paused', pausedUntil:c.pausedUntil}); UI.toast('השיתוף הושהה עד ' + U.fmt(c.pausedUntil) + '.'); }}); };
Act.contactResume = d => { const c = S.get('contacts', d.id); c.status = 'active'; c.pausedUntil = ''; S.save(); Sync.queue('update-grant', c.grantId, {status:'active', pausedUntil:''}); Share.push(c); App.render(); };
Act.syncNow = () => { Sync.run(); App.render(); UI.toast(Net.online() ? 'הסנכרון הושלם.' : 'אין חיבור. הפעולות ממתינות לשליחה.'); };
Act.retryOp = d => { const o = S.db.outbox.find(x => x.opId === d.op); o.status = 'pending'; o.error = ''; const c = S.db.comments.find(x => x.opId === o.opId); if (c) c.status = 'pending'; S.save(); Sync.run(); App.render(); };
Act.simOffline = (d, el) => { S.db.simOffline = el.checked; S.save(); if (!el.checked) Sync.run(); App.render(); UI.toast(el.checked ? 'מצב לא מקוון לבדיקה: פעולות שיתוף ימתינו לשליחה.' : 'החיבור חזר — הפעולות הממתינות נשלחו.'); };
Act.shareSummary = () => { const cs = Share.activeContacts(); if (!cs.length) { location.hash = '#work/share'; return; }
  const [a, b] = Weekly.range(), r = Weekly.data(a, b), rv = S.db.weekReviews[a] || {};
  UI.modal({title:'סיכום מקוצר לאיש מקצוע', saveLabel:'המשך לתצוגה מקדימה', body:`<label for="sc0">למי</label><select id="sc0" name="c">${cs.map(c => `<option value="${c.id}">${U.esc(c.name)}</option>`).join('')}</select>
    <fieldset><legend>מה לכלול</legend><label class="chk"><input type="checkbox" name="i" value="act" checked> פעילות: תוכנן ${r.wPlan.length}, בוצע ${r.wDone.length}, חלקית ${r.wPart.length}, דולג ${r.wSkip.length}, אין דיווח ${r.wNoRep.length}</label>
    <label class="chk"><input type="checkbox" name="i" value="meals"> ארוחות שתועדו: ${r.mLogged.length}</label><label class="chk"><input type="checkbox" name="i" value="ans" checked> התשובות שלי לשלוש השאלות</label><label class="chk"><input type="checkbox" name="i" value="dec" checked> מה בחרתי לנסות</label></fieldset>`,
    onSave(f){ const inc = UI.multi(f, 'i'), c = S.get('contacts', UI.val(f, 'c')), lines = [`סיכום ${U.fmt(a)}–${U.fmt(b)}`];
      if (inc.includes('act')) lines.push(`פעילות: תוכנן ${r.wPlan.length}, בוצע ${r.wDone.length}, חלקית ${r.wPart.length}, דולג ${r.wSkip.length}, אין דיווח ${r.wNoRep.length}`);
      if (inc.includes('meals')) { if (!c.scopes.food) { UI.toast('יומן האוכל אינו משותף עם ' + c.name + '. הסירו את הסימון או עדכנו את השיתוף.'); return false; } lines.push('ארוחות שתועדו: ' + r.mLogged.length); }
      if (inc.includes('ans')) lines.push(`מה עבד: ${rv.worked || '—'} · מה היה קשה: ${rv.hard || '—'} · מה לשנות: ${rv.change || '—'}`);
      if (inc.includes('dec')) lines.push('בניסיון: ' + (Decisions.all().filter(x => x.status === 'trial' || x.status === 'planned').map(x => x.current).join('; ') || '—'));
      setTimeout(() => Share.previewSend(c, null, null, lines.join('\n'), 'summary'), 0); }});
};
/* ---------- הכנה לפגישה ---------- */
Act.meetingPrep = () => {
  const q = S.db.comments.filter(c => c.kind === 'question' && c.author === 'me' && !S.db.comments.some(r => r.author === 'pro' && r.itemId && r.itemId === c.itemId && r.at > c.at)).map(c => '• ' + c.text);
  const tried = Decisions.all().filter(x => ['trial','summarized','stopped'].includes(x.status) && Date.now() - x.createdAt < 30 * 864e5).map(x => `• ניסיתי: ${x.current} (${Decisions.ST[x.status]})${x.outcome ? ' — ' + x.outcome : ''}`);
  const flagged = S.db.meals.concat(S.db.workouts, S.db.measurements).filter(x => x.flag).map(x => `• לבדיקה: ${x.mealType ? L.meal[x.mealType] + ' ' + Food.title(x) : x.name || 'מדידה'} (${U.fmt(x.date)})`);
  const txt = ['שאלות פתוחות:'].concat(q.length ? q : ['• אין'], ['', 'שינויים שניסיתי:'], tried.length ? tried : ['• אין'], ['', 'רשומות שסימנתי:'], flagged.length ? flagged : ['• אין']).join('\n');
  const cs = Share.activeContacts();
  UI.modal({title:'הכנה לפגישה', saveLabel:'שמירת סדר היום', body:`<p class="sub">ריכזתי שאלות פתוחות, שינויים שניסית ורשומות שסימנת. אפשר לערוך לפני שמירה או שיתוף.</p><label for="mp">סדר היום</label><textarea id="mp" name="t" rows="12">${U.esc(txt)}</textarea><label for="md0">תאריך הפגישה</label><input id="md0" type="date" name="d" value="${U.addDays(U.today(), 3)}">`,
    footer: cs.length ? `<button type="button" data-act="meetingShare">שיתוף סדר היום…</button>` : '',
    onSave(f){ S.db.meetings.push({id:U.uid(), date:UI.val(f, 'd'), agenda:UI.val(f, 't'), decisions:[], at:Date.now()}); S.save(); UI.toast('סדר היום נשמר.'); location.hash = '#work/meetings'; }});
};
Act.meetingShare = () => { const t = UI.cur.form.elements.t.value, c = Share.activeContacts()[0]; UI.close(); Share.previewSend(c, null, null, t, 'agenda'); };
Act.meetingDecision = d => { const m = S.db.meetings.find(x => x.id === d.id); UI.modal({title:'החלטה מהפגישה', body:`<label for="mdt">ההחלטה</label><input id="mdt" name="t"><div class="grid g2"><div><label for="mdo">אחראי</label><input id="mdo" name="o" value="אני"></div><div><label for="mdd">עד תאריך</label><input id="mdd" type="date" name="d" value="${U.addDays(U.today(), 7)}"></div></div><label class="chk"><input type="checkbox" name="tr" checked> להוסיף גם ל„מה ניסיתי”</label>`,
  onSave(f){ const t = UI.val(f, 't'); if (!t) return false; m.decisions.push({id:U.uid(), text:t, owner:UI.val(f, 'o'), due:UI.val(f, 'd'), status:'פתוח'}); if (UI.checked(f, 'tr')) Decisions.add(t, U.weekStart(U.addDays(U.today(), 1)) <= U.today() ? U.addDays(U.weekStart(U.today()), 7) : U.weekStart(U.today()), 'meeting'); S.save(); UI.toast('ההחלטה נשמרה.'); }}); };
Act.meetingDecStatus = (d, el) => { const m = S.db.meetings.find(x => x.id === d.m), x = m.decisions.find(y => y.id === d.id); x.status = el.value; S.save(); };

Views.work = sub => {
  sub = sub || 'board'; const pend = Sync.pending().length, fail = S.db.outbox.filter(o => o.status === 'failed' && Date.now() - o.at < 14 * 864e5);
  let h = `<h1>🤝 העבודה שלי עם איש המקצוע</h1>
    <div class="syncbar ${Net.online() ? 'on' : 'off'}" role="status"><span>${Net.online() ? '🟢 מחובר' : '🔴 לא מחובר'} · ${pend ? pend + ' פעולות ממתינות לשליחה' : 'אין פעולות ממתינות'}${Sync.last ? ' · סנכרון אחרון ' + new Date(Sync.last).toLocaleTimeString('he-IL') : ''}</span>
      <span class="row"><label class="chk"><input type="checkbox" data-chg="simOffline"${S.db.simOffline ? ' checked' : ''}> מצב לא מקוון לבדיקה</label><button class="sm" data-act="syncNow">סנכרון עכשיו</button></span></div>
    ${UI.tabs('work', sub, [['board','לפי מי צריך לפעול'],['share','מה אני משתף'],['meetings','פגישות'],['log','יומן שיתוף'],['pro','כניסה כאיש המקצוע (הדגמה)']])}`;
  if (sub === 'board') {
    const mine = Share.waitingForMe(), mineIds = S.db.comments.filter(c => c.author === 'pro' && ((c.kind === 'proposal' && !c.userStatus) || (c.kind !== 'proposal' && !c.read)));
    const theirs = S.db.comments.filter(c => c.author === 'me' && c.to && (c.kind === 'question' || c.kind === 'summary' || c.kind === 'agenda') && !S.db.comments.some(r => r.author === 'pro' && r.at > c.at && (r.itemId === c.itemId || r.replyTo === c.id)));
    const approved = S.db.comments.filter(c => c.kind === 'proposal' && c.userStatus === 'approved'), other = S.db.comments.filter(c => c.kind === 'proposal' && (c.userStatus === 'revise' || c.userStatus === 'rejected'));
    const row = c => `<div class="item"><div class="row between"><div class="grow"><div class="t">${c.kind === 'proposal' ? '📝 הצעת שינוי' : c.kind === 'question' ? '❓ שאלה' : '💬 הודעה'}: ${U.esc(c.text.slice(0, 140))}</div><div class="m">${c.author === 'me' ? 'אני → ' + U.esc((S.get('contacts', c.to) || {}).name || '') : U.esc(c.authorName || '')} · ${new Date(c.at).toLocaleString('he-IL')}${c.author === 'me' ? ' · ' + Sync.stLabel(c.status) : ''}${c.error ? ' · ' + U.esc(c.error) : ''}</div></div>
      <span class="row">${c.kind === 'proposal' ? `<button class="sm pri" data-act="proposalOpen" data-id="${c.id}">${c.userStatus ? 'פרטים' : 'בדיקה והחלטה'}</button>` : c.itemId ? `<button class="sm" data-act="thread" data-coll="${c.itemType === 'meal' ? 'meals' : 'workouts'}" data-id="${c.itemId}">לפריט</button>` : ''}${c.author === 'pro' && !c.read && c.kind !== 'proposal' ? `<button class="sm ghost" data-act="markRead" data-id="${c.id}">סימון כנקרא</button>` : ''}</span></div></div>`;
    h += `${fail.length ? `<section class="card errorbox"><h2>⚠ שיתוף שלא הושלם (${fail.length})</h2><p class="sub">התוכן נשמר אצלך. ייתכן שההרשאה בוטלה או פגה לפני השליחה.</p>${fail.map(o => `<div class="item row between"><span>${{message:'הודעה', snapshot:'עדכון נתונים משותפים', decision:'החלטה על הצעה', grant:'פתיחת שיתוף', 'update-grant':'עדכון הרשאה'}[o.kind]} · ${U.esc(o.error)}</span><button class="sm" data-act="retryOp" data-op="${o.opId}">ניסיון חוזר</button></div>`).join('')}</section>` : ''}
      <div class="grid g3 board"><section class="card"><h2>מחכה לתגובה שלי (${mineIds.length})</h2>${mineIds.map(row).join('') || '<p class="hint">אין.</p>'}</section>
      <section class="card"><h2>מחכה לתגובה ממנו (${theirs.length})</h2>${theirs.map(row).join('') || '<p class="hint">אין.</p>'}</section>
      <section class="card"><h2>אושר ונכנס לתוכנית (${approved.length})</h2>${approved.map(row).join('') || '<p class="hint">אין.</p>'}${other.length ? '<h3>בקשות שינוי ודחיות</h3>' + other.map(row).join('') : ''}</section></div>
      <div class="row"><button class="pri" data-act="nowWhat" data-k="ask">שאלה חדשה על פעילות</button><button data-act="meetingPrep">הכנה לפגישה בלחיצה</button><button data-act="shareSummary">שליחת סיכום מקוצר</button></div>`;
  } else if (sub === 'share') {
    h += `<section class="card"><div class="row between"><h2>מה אני משתף</h2><button class="pri" data-act="contactForm">+ שיתוף חדש</button></div><p class="hint">כל קשר מקבל גישה רק לתחומים ולתקופה שבחרת. ברירת המחדל לכל הערה היא „פרטי”.</p>
      ${S.db.contacts.map(c => `<div class="item"><div class="row between"><div class="grow"><div class="t">${U.esc(c.name)} · ${Share.ROLES[c.role]}</div><div class="m">${Object.keys(c.scopes).map(k => `<span class="tag">${Share.SCOPES[k]}</span>`).join('')} תקופה: ${c.periodDays ? c.periodDays + ' ימים אחרונים' : 'הכול'} · בתוקף עד ${c.expires ? U.fmt(c.expires) : '—'}</div>
        <div class="m">מצב: <strong>${{active:'פעיל', paused:'מושהה עד ' + (c.pausedUntil ? U.fmt(c.pausedUntil) : ''), revoked:'בוטל'}[c.status]}</strong>${S.db.outbox.some(o => o.grantId === c.grantId && o.status === 'pending') ? ' · ⏳ ממתין לשליחה' : ''}</div></div>
        <span class="row">${c.status !== 'revoked' ? `<button class="sm" data-act="contactPreview" data-id="${c.id}">מה הוא רואה</button><button class="sm" data-act="contactForm" data-id="${c.id}">עריכת הרשאות</button>${c.status === 'paused' ? `<button class="sm" data-act="contactResume" data-id="${c.id}">חידוש</button>` : `<button class="sm" data-act="contactPause" data-id="${c.id}">השהיה</button>`}<button class="sm danger" data-act="contactRevoke" data-id="${c.id}">ביטול גישה</button>` : ''}</span></div></div>`).join('') || '<div class="empty"><p>עדיין לא שיתפת דבר. כל המידע נשאר במכשיר שלך.</p></div>'}</section>
      <section class="card"><h2>שיתוף חד־פעמי</h2><p>אפשר לייצא סיכום נקודתי בלי לפתוח גישה שוטפת: <a href="#progress/export">יצוא והדפסה</a>.</p></section>`;
  } else if (sub === 'meetings') {
    h += `<section class="card"><div class="row between"><h2>פגישות</h2><button class="pri" data-act="meetingPrep">הכנה לפגישה בלחיצה</button></div>${S.db.meetings.slice().reverse().map(m => `<div class="item"><div class="t">פגישה ${U.fmtLong(m.date)}</div><pre class="pre">${U.esc(m.agenda)}</pre>
      <h3>החלטות</h3>${m.decisions.map(x => `<div class="row"><span class="grow">${U.esc(x.text)} · אחראי: ${U.esc(x.owner)} · עד ${x.due ? U.fmt(x.due) : '—'}</span><select data-chg="meetingDecStatus" data-m="${m.id}" data-id="${x.id}" aria-label="סטטוס" style="width:auto">${opt(['פתוח','בביצוע','הושלם','בוטל'], x.status)}</select></div>`).join('') || '<p class="hint">אין עדיין החלטות.</p>'}<button class="sm" data-act="meetingDecision" data-id="${m.id}">+ החלטה</button></div>`).join('') || '<div class="empty"><p>אין פגישות.</p></div>'}</section>`;
  } else if (sub === 'log') {
    h += `<section class="card"><h2>יומן שיתוף</h2><div class="tw"><table><thead><tr><th>מתי</th><th>פעולה</th><th>מצב</th></tr></thead><tbody>${S.db.outbox.slice().reverse().slice(0, 80).map(o => `<tr><td>${new Date(o.at).toLocaleString('he-IL')}</td><td>${{message:'הודעה', snapshot:'עדכון נתונים משותפים', decision:'החלטה על הצעה', grant:'פתיחת שיתוף', 'update-grant':'עדכון הרשאה'}[o.kind]}${o.payload && o.payload.status ? ': ' + o.payload.status : ''}</td><td>${Sync.stLabel(o.status)}${o.error ? ' — ' + U.esc(o.error) : ''}</td></tr>`).join('') || '<tr><td colspan="3">אין פעולות.</td></tr>'}</tbody></table></div></section>`;
  } else if (sub === 'pro') h += Pro.view();
  return h;
};
Act.markRead = d => { const c = S.db.comments.find(x => x.id === d.id); c.read = true; S.save(); App.render(); };

/* ---------- חשבון איש המקצוע (הדגמה) — קורא רק דרך Server ---------- */
const Pro = {
  id: 'pro_demo', grant: null, drafts: {},
  view(){
    const gs = Server.proGrants(Pro.id);
    let h = `<section class="card proview"><p class="note">אתה צופה כעת כ<strong>איש המקצוע (חשבון הדגמה)</strong>. כל מה שמוצג כאן נקרא מהשרת לפי ההרשאות שהמשתמש נתן — לא מהיומן המקומי.</p>`;
    if (!gs.length) return h + '<p>אין משתמשים ששיתפו איתך כרגע (או שהשיתוף בוטל או הושהה).</p>' + Pro.directLink() + '</section>';
    if (!Pro.grant || !gs.some(g => g.grantId === Pro.grant)) Pro.grant = gs[0].grantId;
    const r = Server.proRecords(Pro.id, Pro.grant);
    h += `<div class="row"><label for="pg">משתמש</label><select id="pg" data-chg="proGrant" style="width:auto">${gs.map(g => { const open = Server.db().messages.filter(m => m.grantId === g.grantId && m.author === 'user' && m.kind === 'question').length; return `<option value="${g.grantId}"${g.grantId === Pro.grant ? ' selected' : ''}>${U.esc(g.ownerName)}${open ? ' · ' + open + ' שאלות' : ''}</option>`; }).join('')}</select></div>`;
    if (r.error) return h + `<p class="errorbox">${U.esc(r.error)}</p></section>`;
    h += `<p class="hint">תחומים ששותפו איתך: ${Object.keys(r.grant.scopes).map(k => Share.SCOPES[k]).join(', ')}</p>`;
    const msgsNoItem = r.messages.filter(m => !m.itemId);
    if (msgsNoItem.length) h += `<h3>הודעות כלליות</h3>${msgsNoItem.map(m => `<div class="msg ${m.author === 'pro' ? 'me' : ''}"><div class="m">${m.author === 'pro' ? 'אני (איש המקצוע)' : 'המשתמש'} · ${new Date(m.at).toLocaleString('he-IL')}</div><pre class="pre">${U.esc(m.text)}</pre></div>`).join('')}`;
    h += `<h3>רשומות משותפות (${r.records.length})</h3>${r.records.sort((a, b) => b.date.localeCompare(a.date)).map(rec => { const ms = r.messages.filter(m => m.itemId === rec.id);
      return `<div class="item"><pre class="pre">${U.esc(Share.recText(rec))}</pre>${ms.map(m => `<div class="msg ${m.author === 'pro' ? 'me' : ''}"><div class="m">${m.author === 'pro' ? 'אני' : 'המשתמש'} · ${m.kind === 'proposal' ? 'הצעת שינוי · ' + ({open:'ממתין להחלטה', approved:'אושר', revise:'התבקש שינוי', rejected:'נדחה'}[m.status] || '') : m.kind === 'question' ? 'שאלה' : 'הערה'}</div>${U.esc(m.text)}${m.userReply ? '<div class="hint">תגובת המשתמש: ' + U.esc(m.userReply) + '</div>' : ''}</div>`).join('')}
        <div class="row"><button class="sm" data-act="proComment" data-id="${rec.id}">תגובה</button>${rec.type === 'workout' ? `<button class="sm pri" data-act="proPropose" data-id="${rec.id}">הצעת שינוי בתוכנית</button>` : ''}<a class="btn sm ghost" href="#pro-r/${Pro.grant}/${rec.id}">קישור ישיר</a></div></div>`; }).join('')}`;
    return h + Pro.directLink() + '</section>';
  },
  directLink(){ return `<details><summary>בדיקת קישור ישיר לרשומה</summary><form class="row" onsubmit="return false" id="dlf"><input name="u" class="grow" aria-label="קישור" placeholder="#pro-r/מזהה-שיתוף/מזהה-רשומה"><button class="sm" data-act="proDirect">פתיחה</button></form></details>`; }
};
Act.proGrant = (d, el) => { Pro.grant = el.value; App.render(); };
Act.proDirect = () => { const v = document.getElementById('dlf').elements.u.value.trim(); location.hash = v.startsWith('#') ? v : '#' + v; };
Act.proComment = d => UI.modal({title:'תגובה של איש המקצוע', saveLabel:'פרסום התגובה', body:`<label for="pc0">תגובה</label><textarea id="pc0" name="t" rows="3"></textarea><label class="chk"><input type="checkbox" name="dr"> לשמור כטיוטה פרטית (לא תפורסם)</label>`,
  onSave(f){ const t = UI.val(f, 't'); if (!t) return false; if (UI.checked(f, 'dr')) { Pro.drafts[d.id] = t; UI.toast('הטיוטה נשמרה אצלך בלבד.'); return; }
    const r = Server.proSend(Pro.id, Pro.grant, {id:'pm_' + U.uid(), itemId:d.id, kind:'comment', text:t}); if (r.error) { UI.toast(r.error); return false; } UI.toast('התגובה פורסמה.'); }});
Act.proPropose = d => {
  const rr = Server.proRecord(Pro.id, Pro.grant, d.id); if (rr.error) { UI.toast(rr.error); return; } const rec = rr.record;
  UI.modal({title:'הצעת שינוי — ' + rec.title, saveLabel:'שליחת ההצעה', body:`<p class="hint">ההצעה תוצג למשתמש עם טבלת השוואה, והוא יחליט אם לאשר.</p><label for="pp1">הסבר</label><textarea id="pp1" name="t" rows="2">מציע להעביר את ${U.esc(rec.title)} לבוקר.</textarea>
    <div class="grid g3"><div><label for="pp2">יום בשבוע</label><select id="pp2" name="day"><option value="">אותו יום</option>${U.DAYS.map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select></div><div><label for="pp3">שעה חדשה</label><input id="pp3" type="time" name="time" value="07:30"></div><div><label for="pp4">משך (דק׳)</label><input id="pp4" name="min" inputmode="numeric" placeholder="ללא שינוי"></div></div>
    <label for="pp5">השינוי יחול החל מ־</label><input id="pp5" type="date" name="eff" value="${U.addDays(U.weekStart(U.today()), 7)}">`,
    onSave(f){ const pr = {activityId:rec.data.activityId, activityName:rec.title, day:UI.val(f, 'day'), time:UI.val(f, 'time'), minutes:U.num(UI.val(f, 'min')), effective:UI.val(f, 'eff')};
      const r = Server.proSend(Pro.id, Pro.grant, {id:'pm_' + U.uid(), itemId:d.id, kind:'proposal', text:UI.val(f, 't'), proposal:pr}); if (r.error) { UI.toast(r.error); return false; } UI.toast('ההצעה נשלחה למשתמש.'); }});
};
Views['pro-r'] = sub => { const parts = location.hash.split('/'), r = Server.proRecord(Pro.id, parts[1], parts[2]);
  return `<h1>קישור ישיר לרשומה — חשבון איש המקצוע</h1><section class="card">${r.error ? `<p class="errorbox">⛔ ${U.esc(r.error)}</p>` : `<pre class="pre">${U.esc(Share.recText(r.record))}</pre>${r.messages.map(m => `<div class="msg"><div class="m">${m.author === 'pro' ? 'איש המקצוע' : 'המשתמש'}</div>${U.esc(m.text)}</div>`).join('')}`}<p><a class="btn" href="#work/pro">חזרה</a></p></section>`; };
