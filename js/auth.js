'use strict';
/* =====================================================================
   הרשמה וכניסה עם מייל וסיסמה (Google Firebase), ושמירת היומן בחשבון.
   פעיל רק כשמוגדר פרויקט ב־js/firebase-config.js, ולא בגרסת claude.ai.
   הסיסמה נשלחת ישירות לשירות האימות של גוגל בחיבור מאובטח ואינה נשמרת באפליקציה.
   היומן נשמר ב־Firestore תחת users/<מזהה המשתמש>/ — כללי האבטחה מתירים לכל משתמש רק את שלו.
   ===================================================================== */
const FB = {
  cfg: window.FIREBASE_CONFIG || {}, session: null, SKEY: 'bks_auth',
  get enabled(){ return !!(FB.cfg.apiKey && FB.cfg.projectId) && !(window.claude && window.claude.use) && !window.BKS_NOAUTH && !window.BKS_NO_FIREBASE; }, // שני הדגלים משמשים רק את הבדיקות האוטומטיות
  // חשבונות מקומיים: כשאין פרויקט Firebase, נרשמים ונכנסים במכשיר עצמו. לכל משתמש יומן נפרד במכשיר.
  get local(){ return !FB.enabled && !(window.claude && window.claude.use) && !window.BKS_NOAUTH; },
  get required(){ return FB.enabled || FB.local; },
  LKEY: 'bks_local_accounts', LSES: 'bks_local_session',
  accounts(){ try { return JSON.parse(localStorage.getItem(FB.LKEY)) || []; } catch(e){ return []; } },
  async hash(pw, salt){
    const enc = new TextEncoder();
    if (window.crypto && crypto.subtle) { const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
      const bits = await crypto.subtle.deriveBits({name:'PBKDF2', salt:enc.encode(salt), iterations:150000, hash:'SHA-256'}, key, 256); return Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join(''); }
    let h = 5381; const s = salt + '|' + pw; for (let r = 0; r < 2000; r++) for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i) + r) | 0; return 'w' + (h >>> 0).toString(16);
  },
  async localGo(mode, email, pw){
    const list = FB.accounts(), key = email.toLowerCase(), ex = list.find(a => a.email === key);
    if (mode === 'up') { if (ex) throw new Error('כבר קיים במכשיר הזה משתמש עם המייל הזה. אפשר להיכנס.');
      const salt = Math.random().toString(36).slice(2) + Date.now().toString(36), acc = {id:'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), email:key, salt, hash:await FB.hash(pw, salt), created:Date.now()};
      // המשתמש הראשון במכשיר מקבל את היומן שכבר היה בו (אם היה), כדי ששום דבר לא יאבד
      if (!list.length) { try { const old = localStorage.getItem('bekitzbi_sheli_v1'); if (old && !localStorage.getItem('bekitzbi_sheli_u_' + acc.id)) localStorage.setItem('bekitzbi_sheli_u_' + acc.id, old); } catch(e){} }
      list.push(acc); localStorage.setItem(FB.LKEY, JSON.stringify(list)); return acc; }
    if (!ex || (await FB.hash(pw, ex.salt)) !== ex.hash) throw new Error('המייל או הסיסמה שגויים.');
    return ex;
  },
  ERR: {EMAIL_EXISTS:'כבר קיים חשבון עם המייל הזה. אפשר להיכנס או לאפס סיסמה.', EMAIL_NOT_FOUND:'המייל או הסיסמה שגויים.', INVALID_PASSWORD:'המייל או הסיסמה שגויים.', INVALID_LOGIN_CREDENTIALS:'המייל או הסיסמה שגויים.',
    INVALID_EMAIL:'כתובת המייל אינה תקינה.', WEAK_PASSWORD:'הסיסמה חלשה מדי — לפחות 6 תווים.', MISSING_PASSWORD:'יש להזין סיסמה.', USER_DISABLED:'החשבון הושבת.', TOO_MANY_ATTEMPTS_TRY_LATER:'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.', OPERATION_NOT_ALLOWED:'הרשמה במייל וסיסמה אינה מופעלת בפרויקט.', CONFIGURATION_NOT_FOUND:'שירות ההרשמה עדיין לא הופעל בפרויקט.'},
  msg(code){ const k = String(code || '').split(/[ :]/)[0]; return FB.ERR[k] || 'הפעולה לא הצליחה (' + (k || 'שגיאה') + '). בדקו את החיבור לאינטרנט ונסו שוב.'; },
  async call(path, body){
    let r; try { r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:' + path + '?key=' + encodeURIComponent(FB.cfg.apiKey), {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)}); }
    catch(e){ throw new Error('אין חיבור לאינטרנט. הכניסה וההרשמה דורשות חיבור.'); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(FB.msg(j.error && j.error.message)); return j;
  },
  save(j){ FB.session = {uid:j.localId || j.user_id, email:j.email || (FB.session && FB.session.email) || '', idToken:j.idToken || j.id_token, refreshToken:j.refreshToken || j.refresh_token, exp:Date.now() + (+(j.expiresIn || j.expires_in || 3600) - 120) * 1000};
    try { localStorage.setItem(FB.SKEY, JSON.stringify(FB.session)); } catch(e){} },
  load(){ if (FB.local) { let id = null; try { id = localStorage.getItem(FB.LSES); } catch(e){} const a = FB.accounts().find(x => x.id === id); FB.session = a ? {uid:a.id, email:a.email, local:true} : null; return FB.session; }
    try { FB.session = JSON.parse(localStorage.getItem(FB.SKEY)) || null; } catch(e){ FB.session = null; } return FB.session; },
  async token(){
    const s = FB.session; if (!s) throw new Error('לא מחובר');
    if (Date.now() < s.exp) return s.idToken;
    const r = await fetch('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(FB.cfg.apiKey), {method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s.refreshToken)});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { if (/TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN/.test((j.error && j.error.message) || '')) { FB.signOut(true); } throw new Error('רענון הכניסה נכשל'); }
    FB.save(j); return FB.session.idToken;
  },
  signOut(expired){ try { localStorage.removeItem(FB.SKEY); localStorage.removeItem(FB.LSES); } catch(e){} FB.session = null; location.hash = ''; location.reload(); },
  // ---- Firestore דרך REST, בממשק זהה לזה של האחסון בגרסת claude.ai ----
  enc(o){ const f = {}; Object.keys(o).forEach(k => { const v = o[k]; f[k] = typeof v === 'number' ? (Number.isInteger(v) ? {integerValue:String(v)} : {doubleValue:v}) : typeof v === 'boolean' ? {booleanValue:v} : {stringValue:String(v)}; }); return {fields:f}; },
  dec(d){ const o = {}; Object.keys(d.fields || {}).forEach(k => { const v = d.fields[k]; o[k] = 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : v.stringValue; }); return o; },
  url(p){ return 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(FB.cfg.projectId) + '/databases/(default)/documents/' + p.split('/').map(encodeURIComponent).join('/'); },
  dbApi(){
    const doc = p => ({
      async get(){ const r = await fetch(FB.url(p), {headers:{Authorization:'Bearer ' + await FB.token()}}); if (r.status === 404) return {exists:false, data:() => undefined}; if (!r.ok) throw new Error('קריאה מהחשבון נכשלה (' + r.status + ')'); const d = FB.dec(await r.json()); return {exists:true, data:() => d}; },
      async set(data){ const r = await fetch(FB.url(p), {method:'PATCH', headers:{Authorization:'Bearer ' + await FB.token(), 'Content-Type':'application/json'}, body:JSON.stringify(FB.enc(data))}); if (!r.ok) throw new Error('שמירה בחשבון נכשלה (' + r.status + ')'); },
      onSnapshot(next, error){ let last = null, stop = false; const tick = async () => { if (stop || document.hidden) return; try { const s = await this.get(), k = JSON.stringify(s.exists ? s.data() : null); if (k !== last) { last = k; next(s); } } catch(e){ if (error) error(e); } };
        const t = setInterval(tick, FB.cfg.pollMs || 15000); tick(); return () => { stop = true; clearInterval(t); }; }
    });
    return {collection: c => ({doc: k => doc(c + '/' + k)}), doc};
  },
  // ---- מסך כניסה והרשמה ----
  mode: 'in',
  screen(err, info){
    document.getElementById('nav').innerHTML = ''; document.getElementById('tools').innerHTML = ''; document.getElementById('fab').hidden = true;
    const m = FB.mode, T = {in:'כניסה', up:'הרשמה', reset:'איפוס סיסמה'}[m];
    document.getElementById('main').innerHTML = `<div class="wiz card authbox"><div class="center"><img src="icon.svg" alt="" width="72" height="72"><h1>בקצב שלי</h1><p class="sub">יומן אוכל, פעילות והרגלים. ${FB.local ? 'לכל משתמש יומן משלו. החשבון והיומן נשמרים במכשיר הזה ועובדים גם בלי אינטרנט.' : 'היומן שלך נשמר בחשבון ומופיע בכל מכשיר שנכנסים ממנו.'}</p></div>
      <div class="seg center" role="tablist" style="justify-content:center"><button type="button" aria-pressed="${m === 'in'}" data-act="authMode" data-m="in">כניסה</button><button type="button" aria-pressed="${m === 'up'}" data-act="authMode" data-m="up">הרשמה</button></div>
      ${err ? `<p class="errorbox" role="alert">${U.esc(err)}</p>` : ''}${info ? `<p class="info" role="status">${U.esc(info)}</p>` : ''}
      <form id="authf" onsubmit="return false"><label for="au-e">מייל</label><input id="au-e" name="email" type="email" autocomplete="email" inputmode="email" dir="ltr" required value="${U.esc(FB.lastEmail || '')}">
        ${m !== 'reset' ? `<label for="au-p">סיסמה${m === 'up' ? ' <span class="hint">(לפחות 6 תווים)</span>' : ''}</label><input id="au-p" name="password" type="password" autocomplete="${m === 'up' ? 'new-password' : 'current-password'}" dir="ltr" required minlength="6">` : ''}
        ${m === 'up' ? `<label for="au-p2">אימות סיסמה</label><input id="au-p2" name="password2" type="password" autocomplete="new-password" dir="ltr" required minlength="6">
          <label class="chk"><input type="checkbox" name="agree" required> ${FB.local ? 'אני מבין שהחשבון נשמר במכשיר הזה בלבד, ושאם אשכח את הסיסמה לא יהיה אפשר לשחזר אותה.' : 'אני מבין שהיומן שלי נשמר בחשבון מאובטח בשירות הענן של גוגל, ושרק אני יכול לגשת אליו.'}</label>` : ''}
        <p style="margin-top:14px"><button class="pri" id="au-go" data-act="authGo" style="width:100%;justify-content:center">${T}</button></p></form>
      <p class="center">${FB.local ? (m === 'in' ? '<span class="hint">הסיסמה נשמרת במכשיר בלבד ואי אפשר לשחזר אותה. מומלץ לייצא גיבוי מדי פעם.</span>' : '') : m === 'in' ? '<button class="link" data-act="authMode" data-m="reset">שכחתי סיסמה</button>' : m === 'reset' ? '<button class="link" data-act="authMode" data-m="in">חזרה לכניסה</button>' : ''}</p>${typeof Invite !== 'undefined' ? Invite.html() : ''}</div>`;
    const f = document.getElementById('au-e'); if (f && !f.value) f.focus();
  },
  start(){
    FB.load();
    if (!FB.session) { S.db = S.blank(); document.body.dataset.theme = 'auto'; FB.screen(); return; }
    S.HOME = 'bekitzbi_sheli_u_' + FB.session.uid; S.KEY = Sandbox.on() ? S.HOME + '_sandbox' : S.HOME;
    // כניסה ראשונה לחשבון במכשיר שכבר היה בו יומן (חשבון מקומי עם אותו מייל, או יומן בלי חשבון): היומן עובר לחשבון
    if (!FB.session.local) { try { if (!localStorage.getItem(S.HOME)) { const la = FB.accounts(), mine = la.find(a => a.email === String(FB.session.email || '').toLowerCase());
      const src = mine ? localStorage.getItem('bekitzbi_sheli_u_' + mine.id) : (!la.length ? localStorage.getItem('bekitzbi_sheli_v1') : null); if (src) localStorage.setItem(S.HOME, src); } } catch(e){} }
    if (FB.session.local) { App.boot(); return; }
    Cloud.on = true; App.boot(); Cloud.init();
  }
};
Act.authMode = d => { const e = document.getElementById('au-e'); FB.lastEmail = e ? e.value.trim() : ''; FB.mode = d.m; FB.screen(); };
Act.authGo = async () => {
  const f = document.getElementById('authf'), btn = document.getElementById('au-go'); if (btn.disabled) return;
  const email = f.elements.email.value.trim(); FB.lastEmail = email;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return FB.screen('כתובת המייל אינה תקינה.');
  const pw = f.elements.password ? f.elements.password.value : '';
  if (FB.mode !== 'reset' && pw.length < 6) return FB.screen('הסיסמה צריכה להיות באורך 6 תווים לפחות.');
  if (FB.mode === 'up' && pw !== f.elements.password2.value) return FB.screen('שתי הסיסמאות אינן זהות.');
  if (FB.mode === 'up' && !f.elements.agree.checked) return FB.screen('כדי להירשם יש לסמן את תיבת האישור.');
  btn.disabled = true; btn.textContent = 'רגע…';
  try {
    if (FB.local) { const acc = await FB.localGo(FB.mode, email, pw); localStorage.setItem(FB.LSES, acc.id); location.hash = ''; location.reload(); return; }
    if (FB.mode === 'reset') { await FB.call('sendOobCode', {requestType:'PASSWORD_RESET', email}); FB.mode = 'in'; return FB.screen('', 'אם קיים חשבון עם המייל הזה, נשלח אליו קישור לאיפוס הסיסמה.'); }
    const j = await FB.call(FB.mode === 'up' ? 'signUp' : 'signInWithPassword', {email, password:pw, returnSecureToken:true});
    FB.save(j); location.hash = ''; location.reload();
  } catch(e){ FB.screen(e.message); }
};
Act.authOut = () => UI.confirm(FB.session && FB.session.local ? 'לצאת מהמשתמש? היומן נשאר שמור במכשיר, ואפשר להיכנס שוב עם המייל והסיסמה.' : 'לצאת מהחשבון במכשיר הזה? היומן נשאר שמור בחשבון, ואפשר להיכנס שוב בכל עת.', () => FB.signOut(), {yes:'יציאה'});
