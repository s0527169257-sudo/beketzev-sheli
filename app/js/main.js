'use strict';
const App = {
  NAV: [['today','היום שלי','🏠'],['food','אוכל','🥗'],['activity','פעילות','🚶'],['progress','התקדמות','📈'],['settings','הגדרות','⚙️']],
  PARENT: {more:'today', quick:'today', daysum:'today', complete:'today', work:'today', 'pro-r':'today', weekly:'progress', decisions:'progress', ideas:'progress', search:'progress', assistant:'progress', trash:'settings'},
  priv: false, startedAt: Date.now(),
  ctxDate(){ const r = App.route(); if (r.view === 'food' && (r.sub === 'diary' || !r.sub) && Food.ui.date) return Food.ui.date; if (r.view === 'daysum') return DaySum.date(); return U.today(); },
  renderTools(){ const el = document.getElementById('tools'); if (!el) return; const c = typeof Cloud !== 'undefined' && Cloud.on ? Cloud.label() : '';
    el.innerHTML = (c ? `<span class="cloud" role="status">${c}</span>` : '') + (typeof FB !== 'undefined' && FB.session ? `<button class="sm ghost" data-act="authOut" title="${U.esc(FB.session.email)}">יציאה</button>` : '') + (S.db && S.db.profile ? `<button class="sm ghost" data-act="privToggle" aria-pressed="${App.priv}" title="הסתרת מספרים והערות אישיות">${App.priv ? '🙈 מצב פרטי' : '👁 מצב פרטי'}</button>` : ''); },
  route(){ const h = (location.hash || '#today').slice(1).split('/'); return {view:h[0] || 'today', sub:h[1] || ''}; },
  applyLook(){ const p = S.p(), b = document.body; b.dataset.theme = p.theme || 'auto'; document.documentElement.style.fontSize = (17 * (p.fontScale || 100) / 100) + 'px';
    b.classList.toggle('compact', !!p.compact); b.classList.toggle('nomotion', !!p.reduceMotion || !p.animations); b.classList.toggle('priv', App.priv); },
  render(){
    if (typeof FB !== 'undefined' && FB.required && !FB.session) { if (!document.getElementById('authf')) FB.screen(); return; } // בלי כניסה אין גישה לשום מסך
    const r = App.route(), main = document.getElementById('main'), nav = document.getElementById('nav');
    if (typeof Cloud !== 'undefined' && Cloud.on && !Cloud.ready) { document.getElementById('main').innerHTML = '<div class="card empty"><p>☁ טוען את היומן שלך…</p></div>'; App.renderTools(); return; }
    if (!S.db.profile && r.view !== 'wizard') { location.hash = '#wizard'; return; }
    App.applyLook();
    const cur = App.PARENT[r.view] || r.view;
    nav.innerHTML = S.db.profile ? App.NAV.map(n => `<a href="#${n[0]}"${n[0] === cur ? ' aria-current="page"' : ''}><span aria-hidden="true">${n[2]}</span> ${n[1]}</a>`).join('') : '';
    App.renderTools();
    const v = Views[r.view] || Views.today;
    const y = window.scrollY, same = App.last === location.hash;
    try { main.innerHTML = v(r.sub); } catch(e){ console.error(e); main.innerHTML = `<div class="card errorbox"><h2>אירעה שגיאה בהצגת המסך</h2><p>${U.esc(e.message)}</p><p>הנתונים שמורים. אפשר לחזור ל<a href="#today">היום שלי</a>.</p></div>`; }
    if (same) window.scrollTo(0, y); else { window.scrollTo(0, 0); App.last = location.hash; }
    const bn = [];
    if (Sandbox.on()) bn.push('<div class="bn sandbox"><span>🧪 סביבת התנסות — הנתונים כאן נפרדים מהיומן האישי.</span><span class="row"><button class="sm" data-act="sandboxReset">איפוס</button><button class="sm" data-act="sandboxLeave">חזרה ליומן שלי</button></span></div>');
    if (S.db.session && r.view !== 'activity' && S.get('workouts', S.db.session.workoutId)) bn.push('<div class="bn"><span>⏱ יש אימון פעיל שלא הסתיים.</span><a class="btn sm" href="#activity/run">חזרה לאימון</a></div>');
    const pend = S.db.outbox ? S.db.outbox.filter(o => o.status === 'pending').length : 0;
    if (pend) bn.push(`<div class="bn"><span>⏳ ${pend} פעולות שיתוף ממתינות לשליחה${Net.online() ? '' : ' — אין חיבור'}.</span><a class="btn sm" href="#work">פרטים</a></div>`);
    document.getElementById('banner').innerHTML = bn.join('');
    document.getElementById('fab').hidden = !S.db.profile || r.view === 'wizard' || (r.view === 'activity' && r.sub === 'run');
    const fd = App.ctxDate(); document.getElementById('fab').innerHTML = `<span aria-hidden="true">＋</span> דיווח${fd !== U.today() ? ' ל' + U.dayName(fd) + ' ' + U.fmtShort(fd) : ''}`;
    Actv.tick(); if (typeof Cloud !== 'undefined' && Cloud.on) Cloud.installCard();
  },
  boot(){
    S.load(); App.applyLook();
    if (S.db.profile) {
      Decisions.refresh(); purgeTrash();
      const ws = U.weekStart(U.today()); if (!S.db.planSnapshots[ws]) { S.db.planSnapshots[ws] = {at:Date.now(), items:Assist.planItems(ws), auto:true}; S.save(); }
      if (!location.hash || location.hash === '#') { const sv = S.p().startView; location.hash = '#' + ({today:'today', diary:'food/diary', week:'food/week', weekly:'weekly', quick:'quick'}[sv] || 'today'); }
      try { Sync.run(); } catch(e){}
    }
    App.render();
  }
};
window.addEventListener('hashchange', () => { if (UI.cur) UI.close(); App.render(); });
window.addEventListener('storage', e => { if (e.key === S.KEY) { S.load(); App.render(); } });
document.addEventListener('keydown', e => {
  if (e.altKey && (e.key === 'n' || e.key === 'מ')) { e.preventDefault(); Act.fabReport(); return; }
  if (App.route().view !== 'activity' || App.route().sub !== 'run' || UI.cur || document.getElementById('cfm').open) return;
  if (e.target.matches('input,textarea,select')) return;
  if (e.code === 'Space') { e.preventDefault(); Act.runToggle(); } else if (e.key === 'ArrowLeft' || e.key === 'n' || e.key === 'מ') { Act.runNext(); } else if (e.key === 's' || e.key === 'S' || e.key === 'ד') { Act.runSkip(); } else if (e.key === 'f' || e.key === 'F' || e.key === 'כ') { Act.runFinish(); }
});
if (typeof FB !== 'undefined' && FB.required) FB.start(); else { App.boot(); if (typeof Cloud !== 'undefined') Cloud.init(); }
