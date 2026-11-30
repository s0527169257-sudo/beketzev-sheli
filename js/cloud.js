'use strict';
/* =====================================================================
   גרסת הרשת (Artifact ב־claude.ai): שמירה פרטית בחשבון.
   היומן נשמר תחת data/users/<id>/ — פרטי למשתמש בלבד — ומחולק לחלקים
   (מגבלת מסמך 256KB). עותק מקומי בדפדפן משמש כמטמון מהיר בלבד.
   באפליקציית Windows ובקובץ מקומי אין window.claude, והקובץ הזה לא עושה דבר.
   ===================================================================== */
const Cloud = {
  on: !!(window.claude && window.claude.use), ready:false, dirty:false, busy:false, db:null, uid:null, dl:null, desktop:null, state:'local', last:{}, CH:180000,
  label(){ if (Cloud.fb && Cloud.state === 'error') return '⚠ אין חיבור — נשמר במכשיר ויסתנכרן כשיחזור'; return {local:'', loading:'☁ טוען מהחשבון…', saving:'☁ שומר…', saved:'☁ נשמר בחשבון', error:'⚠ לא נשמר בחשבון — נשמר בדפדפן', offline:'☁ שמירה בחשבון לא זמינה — נשמר בדפדפן'}[Cloud.state]; },
  col(){ return Cloud.db.collection((Cloud.fb ? 'users/' : 'data/users/') + Cloud.uid + '/' + (Sandbox.on() ? 'sandbox' : 'journal')); },
  payload(){ let srv = null; try { srv = localStorage.getItem(Server.key()); } catch(e){} const d = Object.assign({}, S.db); delete d.voiceNotes; return JSON.stringify({db:d, server:srv}); },
  dev: Math.random().toString(36).slice(2, 10), base: 0, rev: null,
  foreign(m){ return m.dev !== Cloud.dev && m.rev !== Cloud.rev; },
  // מיזוג שני עותקים של היומן: איחוד רשומות לפי מזהה, הרשומה החדשה יותר גוברת, ומה שנמחק (סל מחזור) לא חוזר
  merge(local, remote){
    const w = Math.max(local.wipedAt || 0, remote.wipedAt || 0); // „מחיקת כל המידע” במכשיר אחד גוברת על עותקים ישנים יותר
    if (w && (local.savedAt || 0) < w) return JSON.parse(JSON.stringify(remote)); if (w && (remote.savedAt || 0) < w) return JSON.parse(JSON.stringify(local));
    const newer = (remote.savedAt || 0) >= (local.savedAt || 0) ? remote : local, older = newer === remote ? local : remote, out = Object.assign({}, older, newer);
    const stamp = x => x.updatedAt || x.editedAt || x.savedAt || x.at || x.createdAt || 0;
    Object.keys(out).forEach(k => {
      const A = local[k], B = remote[k];
      if (Array.isArray(A) && Array.isArray(B) && A.concat(B).every(x => x && typeof x === 'object' && x.id)) {
        const m = new Map(); older[k].forEach(x => m.set(x.id, x));
        newer[k].forEach(x => { const o = m.get(x.id); if (!o || stamp(x) >= stamp(o)) m.set(x.id, x); });
        out[k] = Array.from(m.values());
      } else if (A && B && typeof A === 'object' && typeof B === 'object' && !Array.isArray(A) && !Array.isArray(B) && k !== 'profile' && k !== 'session') out[k] = Object.assign({}, older[k], newer[k]);
    });
    const dead = {}; (out.trash || []).forEach(t => { (dead[t.coll] = dead[t.coll] || {})[t.item.id] = 1; });
    Object.keys(dead).forEach(c => { if (Array.isArray(out[c])) out[c] = out[c].filter(x => !dead[c][x.id]); });
    out.savedAt = Math.max(local.savedAt || 0, remote.savedAt || 0);
    return out;
  },
  async readRemote(meta){ const m = meta.data(), parts = await Promise.all(Array.from({length:m.n}, (_, i) => Cloud.col().doc('c' + i).get()));
    parts.forEach((p, i) => { if (p.exists) Cloud.last['c' + i] = p.data().t; });
    const o = JSON.parse(parts.map(p => p.exists ? p.data().t : '').join('')); return o && o.db && o.db.app === 'bekitzbi-sheli' ? o : null; },
  apply(o, mergeLocal){
    const had = JSON.stringify(S.db);
    S.db = S.migrate(mergeLocal && S.db.profile ? Cloud.merge(S.db, o.db) : o.db);
    try { localStorage.setItem(S.KEY, JSON.stringify(S.db)); if (o.server) localStorage.setItem(Server.key(), o.server); } catch(e){}
    return JSON.stringify(S.db) !== had;
  },
  async pull(meta){ // עדכון שהגיע ממכשיר אחר
    if (Cloud.pulling) return; Cloud.pulling = true;
    try { const o = await Cloud.readRemote(meta); if (o) { Cloud.base = meta.data().savedAt || 0; Cloud.rev = meta.data().rev; const changed = Cloud.apply(o, true);
        // אם אחרי המיזוג יש אצלנו משהו שאין בחשבון (למשל שמירה שלנו שנדרסה) — מעלים את הגרסה הממוזגת
        const a = JSON.parse(Cloud.payload()).db, r = o.db; delete a.savedAt; delete r.savedAt;
        if (JSON.stringify(a) !== JSON.stringify(S.migrate(JSON.parse(JSON.stringify(r))))) Cloud.queue(); else { Cloud.dirty = false; Cloud.state = 'saved'; }
        if (changed && !UI.cur && !document.getElementById('cfm').open) { App.render(); UI.toast('☁ היומן עודכן ממכשיר אחר.'); } else if (changed) Cloud.pendingRender = true; } }
    catch(e){ console.error(e); Cloud.queue(); }
    Cloud.pulling = false; if (Cloud.dirty) Cloud.queue();
  },
  async init(){
    if (!Cloud.on) return;
    Cloud.state = 'loading'; App.renderTools && App.renderTools();
    if (window.claude && window.claude.use) { try { Cloud.dl = await window.claude.use('downloads'); } catch(e){}
      try { Cloud.desktop = await window.claude.use('desktop'); } catch(e){} }
    if (typeof FB !== 'undefined' && FB.enabled && FB.session) { Cloud.fb = true; Cloud.db = FB.dbApi(); Cloud.uid = FB.session.uid; }
    else { let db = null, user = null;
      try { [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); } catch(e){}
      if (!db || !user) { Cloud.state = 'offline'; Cloud.ready = true; App.render(); return; }
      Cloud.uid = await user.id(); if (!Cloud.uid) { Cloud.state = 'offline'; Cloud.ready = true; App.render(); return; }
      Cloud.db = db; }
    const timer = setTimeout(() => { if (!Cloud.ready) { Cloud.state = 'error'; Cloud.ready = true; App.render(); } }, 10000);
    try {
      const meta = await Cloud.col().doc('meta').get();
      if (meta.exists) {
        const o = await Cloud.readRemote(meta); Cloud.base = meta.data().savedAt || 0; Cloud.rev = meta.data().rev;
        // מכשיר חדש (אין יומן מקומי) מקבל את היומן מהחשבון; מכשיר עם שינויים מקומיים שלא נשמרו — ממוזג
        if (o) { const localNewer = S.db.profile && (S.db.savedAt || 0) > Cloud.base; Cloud.apply(o, localNewer); if (localNewer) Cloud.dirty = true; }
        Cloud.state = 'saved';
      } else if (S.db.profile) { Cloud.dirty = true; } else Cloud.state = 'saved';
    } catch(e){ console.error(e); Cloud.state = 'error'; }
    clearTimeout(timer); Cloud.ready = true;
    if (!location.hash || location.hash === '#wizard' || location.hash === '#') location.hash = S.db.profile ? '#today' : '#wizard';
    App.render(); if (Cloud.dirty) Cloud.flush();
    // האזנה חיה: שינוי ממכשיר אחר מגיע בלי לרענן
    try { Cloud.col().doc('meta').onSnapshot(snap => { if (!snap.exists) return; if (Cloud.foreign(snap.data())) Cloud.pull(snap); }, e => console.error(e)); } catch(e){ console.error(e); }
    document.addEventListener('visibilitychange', async () => { if (document.hidden || !Cloud.db) return; try { const meta = await Cloud.col().doc('meta').get(); if (meta.exists && Cloud.foreign(meta.data())) Cloud.pull(meta); } catch(e){} });
  },
  queue(){ if (!Cloud.on) return; Cloud.dirty = true; if (!Cloud.ready || !Cloud.db) return; clearTimeout(Cloud._t); Cloud._t = setTimeout(Cloud.flush, 1200); },
  async flush(){
    if (!Cloud.db || Cloud.busy || Cloud.pulling) { if (Cloud.busy || Cloud.pulling) Cloud.queue(); return; }
    Cloud.busy = true; Cloud.dirty = false; Cloud.state = 'saving'; App.renderTools();
    try {
      // לפני כתיבה: אם מכשיר אחר שמר בינתיים — ממזגים קודם, כדי לא לדרוס אותו
      const cur = await Cloud.col().doc('meta').get();
      if (cur.exists && Cloud.foreign(cur.data())) { let o = null; try { o = await Cloud.readRemote(cur); } catch(e){} if (o) { Cloud.apply(o, true); Cloud.pendingRender = true; } }
      S.db.savedAt = Date.now(); try { localStorage.setItem(S.KEY, JSON.stringify(S.db)); } catch(e){}
      const txt = Cloud.payload(), n = Math.ceil(txt.length / Cloud.CH) || 1;
      for (let i = 0; i < n; i++) { const t = txt.slice(i * Cloud.CH, (i + 1) * Cloud.CH); if (Cloud.last['c' + i] !== t) { await Cloud.col().doc('c' + i).set({t}); Cloud.last['c' + i] = t; } }
      const rev = Cloud.dev + '-' + Date.now().toString(36); Cloud.rev = rev; await Cloud.col().doc('meta').set({n, savedAt:S.db.savedAt, dev:Cloud.dev, rev, v:2}); Cloud.base = S.db.savedAt;
      Cloud.state = 'saved';
    } catch(e){ console.error(e); Cloud.state = 'error'; Cloud.dirty = true; clearTimeout(Cloud._r); Cloud._r = setTimeout(Cloud.flush, 15000); }
    Cloud.busy = false;
    if (Cloud.pendingRender && !UI.cur) { Cloud.pendingRender = false; App.render(); } else App.renderTools();
    if (Cloud.dirty && Cloud.state !== 'error') Cloud.queue();
  }
};
// כל שמירה מקומית מתוזמנת גם לשמירה בחשבון
(() => { const save0 = S.save; S.save = function(){ if (S.db) S.db.savedAt = Date.now(); const r = save0.apply(S, arguments); Cloud.queue(); return r; }; })();
if (Cloud.on) {
  // הורדת קבצים (גיבוי, CSV, יומן) דרך יכולת ההורדה של הדף
  U.download = (name, text, type) => { if (!Cloud.dl) { UI.toast('הורדת קבצים אינה זמינה כאן. אפשר לייצא מהאפליקציה המותקנת.'); return; }
    Cloud.dl.save({filename:name, data:new Blob([text], {type:type || 'text/plain'})}).then(() => {}, e => { if (e && e.code !== 'declined' && e.code !== 'dismissed') UI.toast('ההורדה לא הושלמה.'); }); };
  window.print = () => UI.toast('הדפסה אינה זמינה בגרסת הרשת. אפשר להדפיס מהאפליקציה המותקנת במחשב.');
}
Act.desktopInstall = () => { if (Cloud.desktop) Cloud.desktop.install.request().then(r => UI.toast(r === 'installed' ? 'ההתקנה התחילה — האפליקציה תופיע עם סמל משלה.' : 'ההתקנה לא הושלמה.'), () => UI.toast('ההתקנה אינה זמינה כאן. היא אפשרית מאפליקציית Claude למחשב.')); };
Cloud.installCard = async () => {
  const box = document.getElementById('install-card'); if (!box) return; if (Cloud.fb) { box.hidden = true; return; }
  let st = 'unavailable'; try { st = Cloud.desktop ? await Cloud.desktop.install.state() : 'unavailable'; } catch(e){}
  box.innerHTML = `<h2>📲 להוסיף למסך הבית</h2>
    ${st === 'available' ? '<p>במחשב: התקנה כאפליקציה עם חלון וסמל משלה.</p><button class="pri" data-act="desktopInstall">התקנה במחשב</button>' : st === 'installed' ? '<p>✔ האפליקציה כבר מותקנת במחשב הזה.</p>' : ''}
    <p><strong>בטלפון (Android, Chrome):</strong> פותחים את הקישור בדפדפן ← תפריט ⋮ ← „הוספה למסך הבית”.</p>
    <p><strong>באייפון (Safari):</strong> פותחים את הקישור ← כפתור השיתוף ← „הוסף למסך הבית”.</p>
    <p class="hint">היומן נשמר באופן פרטי בחשבון Claude שלך, ולכן אותו יומן מופיע בכל מכשיר שבו נכנסים לחשבון.</p>`;
};
