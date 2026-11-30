'use strict';
/* =====================================================================
   גרסת הרשת (Artifact ב־claude.ai): שמירה פרטית בחשבון.
   היומן נשמר תחת data/users/<id>/ — פרטי למשתמש בלבד — ומחולק לחלקים
   (מגבלת מסמך 256KB). עותק מקומי בדפדפן משמש כמטמון מהיר בלבד.
   באפליקציית Windows ובקובץ מקומי אין window.claude, והקובץ הזה לא עושה דבר.
   ===================================================================== */
const Cloud = {
  on: !!(window.claude && window.claude.use), ready:false, dirty:false, busy:false, db:null, uid:null, dl:null, desktop:null, state:'local', last:{}, CH:180000,
  label(){ return {local:'', loading:'☁ טוען מהחשבון…', saving:'☁ שומר…', saved:'☁ נשמר בחשבון', error:'⚠ לא נשמר בחשבון — נשמר בדפדפן', offline:'☁ שמירה בחשבון לא זמינה — נשמר בדפדפן'}[Cloud.state]; },
  col(){ return Cloud.db.collection('data/users/' + Cloud.uid + '/' + (Sandbox.on() ? 'sandbox' : 'journal')); },
  payload(){ let srv = null; try { srv = localStorage.getItem(Server.key()); } catch(e){} const d = Object.assign({}, S.db); delete d.voiceNotes; return JSON.stringify({db:d, server:srv}); },
  async init(){
    if (!Cloud.on) return;
    Cloud.state = 'loading'; App.renderTools && App.renderTools();
    try { Cloud.dl = await window.claude.use('downloads'); } catch(e){}
    try { Cloud.desktop = await window.claude.use('desktop'); } catch(e){}
    let db = null, user = null;
    try { [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); } catch(e){}
    if (!db || !user) { Cloud.state = 'offline'; Cloud.ready = true; App.render(); return; }
    Cloud.uid = await user.id(); if (!Cloud.uid) { Cloud.state = 'offline'; Cloud.ready = true; App.render(); return; }
    Cloud.db = db;
    const timer = setTimeout(() => { if (!Cloud.ready) { Cloud.state = 'error'; Cloud.ready = true; App.render(); } }, 10000);
    try {
      const meta = await Cloud.col().doc('meta').get();
      if (meta.exists && (meta.data().savedAt || 0) > (S.db.savedAt || 0)) {
        const m = meta.data(), parts = await Promise.all(Array.from({length:m.n}, (_, i) => Cloud.col().doc('c' + i).get()));
        const txt = parts.map(p => p.exists ? p.data().t : '').join(''), o = JSON.parse(txt);
        if (o.db && o.db.app === 'bekitzbi-sheli') { S.db = S.migrate(o.db); try { localStorage.setItem(S.KEY, JSON.stringify(S.db)); if (o.server) localStorage.setItem(Server.key(), o.server); } catch(e){} }
        parts.forEach((p, i) => { if (p.exists) Cloud.last['c' + i] = p.data().t; });
        Cloud.state = 'saved';
      } else if (S.db.profile) { Cloud.dirty = true; } else Cloud.state = 'saved';
    } catch(e){ console.error(e); Cloud.state = 'error'; }
    clearTimeout(timer); Cloud.ready = true;
    if (!location.hash || location.hash === '#wizard' || location.hash === '#') location.hash = S.db.profile ? '#today' : '#wizard';
    App.render(); if (Cloud.dirty) Cloud.flush();
  },
  queue(){ if (!Cloud.on) return; Cloud.dirty = true; if (!Cloud.ready || !Cloud.db) return; clearTimeout(Cloud._t); Cloud._t = setTimeout(Cloud.flush, 1200); },
  async flush(){
    if (!Cloud.db || Cloud.busy) { if (Cloud.busy) Cloud.queue(); return; }
    Cloud.busy = true; Cloud.dirty = false; Cloud.state = 'saving'; App.renderTools();
    try {
      const txt = Cloud.payload(), n = Math.ceil(txt.length / Cloud.CH) || 1;
      for (let i = 0; i < n; i++) { const t = txt.slice(i * Cloud.CH, (i + 1) * Cloud.CH); if (Cloud.last['c' + i] !== t) { await Cloud.col().doc('c' + i).set({t}); Cloud.last['c' + i] = t; } }
      await Cloud.col().doc('meta').set({n, savedAt:S.db.savedAt || Date.now(), v:2});
      Cloud.state = 'saved';
    } catch(e){ console.error(e); Cloud.state = 'error'; }
    Cloud.busy = false; App.renderTools(); if (Cloud.dirty) Cloud.queue();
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
  const box = document.getElementById('install-card'); if (!box) return;
  let st = 'unavailable'; try { st = Cloud.desktop ? await Cloud.desktop.install.state() : 'unavailable'; } catch(e){}
  box.innerHTML = `<h2>📲 להוסיף למסך הבית</h2>
    ${st === 'available' ? '<p>במחשב: התקנה כאפליקציה עם חלון וסמל משלה.</p><button class="pri" data-act="desktopInstall">התקנה במחשב</button>' : st === 'installed' ? '<p>✔ האפליקציה כבר מותקנת במחשב הזה.</p>' : ''}
    <p><strong>בטלפון (Android, Chrome):</strong> פותחים את הקישור בדפדפן ← תפריט ⋮ ← „הוספה למסך הבית”.</p>
    <p><strong>באייפון (Safari):</strong> פותחים את הקישור ← כפתור השיתוף ← „הוסף למסך הבית”.</p>
    <p class="hint">היומן נשמר באופן פרטי בחשבון Claude שלך, ולכן אותו יומן מופיע בכל מכשיר שבו נכנסים לחשבון.</p>`;
};
