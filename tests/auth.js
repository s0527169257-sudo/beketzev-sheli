// בדיקת הרשמה, כניסה וסנכרון לפי משתמש — מול שרת מדומה שמתנהג כמו Firebase (אימות + Firestore עם כלל "כל משתמש רק לשלו")
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const APP = path.resolve(__dirname, '../app');
const MIME = {'.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.json':'application/json'};
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  if (p === '/js/firebase-config.js') { r.writeHead(200, {'Content-Type':MIME['.js']}); return r.end("window.FIREBASE_CONFIG = {apiKey:'test-key', projectId:'test-proj', pollMs:400};"); }
  if (p === '/sw.js') { r.writeHead(404); return r.end(); }
  fs.readFile(path.join(APP, p), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, {'Content-Type':MIME[path.extname(p)] || 'application/octet-stream'}); r.end(d); }); });
const users = {}, docs = {}, denied = []; let seq = 0, resets = 0, down = false;
const mock = async route => {
  const q = route.request(), u = new URL(q.url()), J = (s, o) => route.fulfill({status:s, contentType:'application/json', headers:{'access-control-allow-origin':'*'}, body:JSON.stringify(o)});
  if (down) return route.abort('internetdisconnected');
  if (q.method() === 'OPTIONS') return route.fulfill({status:204, headers:{'access-control-allow-origin':'*', 'access-control-allow-headers':'*', 'access-control-allow-methods':'*'}});
  if (u.host === 'identitytoolkit.googleapis.com') { const b = JSON.parse(q.postData() || '{}'), op = u.pathname.split(':')[1];
    if (op === 'signUp') { if (users[b.email]) return J(400, {error:{message:'EMAIL_EXISTS'}}); if ((b.password || '').length < 6) return J(400, {error:{message:'WEAK_PASSWORD : Password should be at least 6 characters'}}); users[b.email] = {uid:'uid' + (++seq), pw:b.password}; }
    else if (op === 'signInWithPassword') { if (!users[b.email] || users[b.email].pw !== b.password) return J(400, {error:{message:'INVALID_LOGIN_CREDENTIALS'}}); }
    else if (op === 'sendOobCode') { resets++; return J(200, {email:b.email}); }
    const x = users[b.email]; return J(200, {localId:x.uid, email:b.email, idToken:'tok_' + x.uid, refreshToken:'ref_' + x.uid, expiresIn:'3600'}); }
  if (u.host === 'securetoken.googleapis.com') { const uid = /refresh_token=ref_(\w+)/.exec(q.postData() || '')[1]; return J(200, {id_token:'tok_' + uid, refresh_token:'ref_' + uid, expires_in:'3600', user_id:uid}); }
  if (u.host === 'firestore.googleapis.com') { const p = decodeURIComponent(u.pathname.split('/documents/')[1]), uid = ((q.headers().authorization || '').match(/tok_(\w+)/) || [])[1];
    if (!uid || !p.startsWith('users/' + uid + '/')) { denied.push(p); return J(403, {error:{status:'PERMISSION_DENIED'}}); }
    if (q.method() === 'GET') return docs[p] ? J(200, docs[p]) : J(404, {error:{status:'NOT_FOUND'}});
    docs[p] = JSON.parse(q.postData()); return J(200, docs[p]); }
  route.abort();
};
const res = []; const ok = (n, c, i) => { res.push([n, !!c, i || '']); console.log((c ? '✔' : '✘') + ' ' + n + (i ? ' — ' + i : '')); };
(async () => {
  await new Promise(r => srv.listen(0, r)); const URL = 'http://localhost:' + srv.address().port + '/';
  const b = await chromium.launch(); const errs = [];
  const device = async () => { const ctx = await b.newContext(); await ctx.route('https://**/*', mock); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(URL); await p.waitForTimeout(400); return p; };
  const form = async (p, mode, email, pw, pw2, agree) => { await p.click(`[data-act=authMode][data-m=${mode}]`); await p.fill('#au-e', email); if (pw != null) await p.fill('#au-p', pw); if (mode === 'up') { await p.fill('#au-p2', pw2 == null ? pw : pw2); if (agree !== false) await p.check('input[name=agree]'); } await p.click('#au-go'); await p.waitForTimeout(700); };
  const A = await device();
  ok('בלי כניסה מוצג רק מסך כניסה והרשמה — אין גישה ליומן', (await A.textContent('main')).includes('הרשמה') && !(await A.$('#nav a')) && await A.evaluate(() => document.getElementById('fab').hidden));
  await A.evaluate(() => { location.hash = '#today'; }); await A.waitForTimeout(200);
  ok('גם כתובת ישירה למסך פנימי לא עוקפת את הכניסה', !!(await A.$('#authf')) && !(await A.$('#nav a')));
  await form(A, 'up', 'not-an-email', 'secret1'); const e1 = await A.textContent('main');
  await form(A, 'up', 'a@example.com', 'secret1', 'other99'); const e2 = await A.textContent('main');
  await form(A, 'up', 'a@example.com', '123'); const e3 = await A.textContent('main');
  ok('בדיקות בטופס: מייל לא תקין, סיסמאות לא זהות, סיסמה קצרה', e1.includes('אינה תקינה') && e2.includes('אינן זהות') && e3.includes('6 תווים') && !Object.keys(users).length);
  await form(A, 'up', 'a@example.com', 'secret1'); await A.waitForTimeout(600);
  ok('הרשמה מצליחה ופותחת את ההגדרה הראשונית', !!users['a@example.com'] && (await A.evaluate(() => location.hash)) === '#wizard');
  for (let i = 0; i < 4; i++) await A.click('[data-act=wizNext]'); await A.click('[data-act=wizFinish]'); await A.waitForTimeout(300);
  await A.evaluate(() => S.upsert('meals', {id:U.uid(), date:U.today(), mealType:'lunch', status:'done', mode:'quick', text:'ארוחה של משתמש א', items:[], createdAt:Date.now()})); await A.waitForTimeout(2500);
  const uidA = users['a@example.com'].uid, keysA = Object.keys(docs);
  ok('היומן נשמר בחשבון, רק תחת המשתמש עצמו', keysA.length >= 2 && keysA.every(k => k.startsWith('users/' + uidA + '/journal/')) && (await A.textContent('#tools')).includes('נשמר בחשבון'), keysA.join(', '));
  ok('הסיסמה אינה נשמרת בדפדפן או ביומן', await A.evaluate(() => !JSON.stringify(Object.assign({}, localStorage)).includes('secret1')) && !JSON.stringify(docs).includes('secret1'));
  const B = await device();
  await form(B, 'in', 'a@example.com', 'wrong-pass'); const e4 = await B.textContent('main');
  ok('סיסמה שגויה נדחית בהודעה ברורה', e4.includes('המייל או הסיסמה שגויים') && !!(await B.$('#authf')));
  await form(B, 'in', 'a@example.com', 'secret1'); await B.waitForTimeout(900);
  ok('כניסה ממכשיר אחר — היומן מופיע', await B.evaluate(() => S.db.meals.some(m => m.text === 'ארוחה של משתמש א')) && (await B.evaluate(() => location.hash)) === '#today');
  await B.evaluate(() => S.upsert('meals', {id:U.uid(), date:U.today(), mealType:'dinner', status:'done', mode:'quick', text:'נרשם במכשיר השני', items:[], createdAt:Date.now()})); await A.waitForTimeout(4000);
  ok('רישום במכשיר אחד מגיע למכשיר השני הפתוח', await A.evaluate(() => S.db.meals.some(m => m.text === 'נרשם במכשיר השני')));
  const C = await device();
  await form(C, 'up', 'a@example.com', 'another1'); const e5 = await C.textContent('main');
  ok('הרשמה עם מייל שכבר רשום נדחית', e5.includes('כבר קיים חשבון'));
  await form(C, 'up', 'b@example.com', 'secret2'); await C.waitForTimeout(600);
  const cState = await C.evaluate(() => ({h: location.hash, meals: S.db.meals.length, profile: !!S.db.profile}));
  for (let i = 0; i < 4; i++) await C.click('[data-act=wizNext]'); await C.click('[data-act=wizFinish]'); await C.waitForTimeout(2500);
  const uidB = users['b@example.com'].uid;
  ok('משתמש שני מקבל יומן ריק משלו ואינו רואה את של הראשון', cState.h === '#wizard' && !cState.profile && !(await C.evaluate(() => S.db.meals.some(m => /משתמש א|במכשיר השני/.test(m.text || '')))) && Object.keys(docs).some(k => k.startsWith('users/' + uidB + '/')));
  const peek = await C.evaluate(async (uidA) => { const r = await fetch(FB.url('users/' + uidA + '/journal/meta'), {headers:{Authorization:'Bearer ' + await FB.token()}}); return r.status; }, uidA);
  ok('ניסיון לקרוא יומן של משתמש אחר נחסם בשרת (כלל האבטחה)', peek === 403 && denied.length === 1, 'סטטוס ' + peek);
  await C.click('[data-act=authOut]'); await C.click('#cfm-y'); await C.waitForTimeout(600);
  ok('יציאה מחזירה למסך הכניסה', !!(await C.$('#authf')) && !(await C.$('#nav a')));
  await form(C, 'in', 'a@example.com', 'secret1'); await C.waitForTimeout(900);
  ok('אותו דפדפן, משתמש אחר — רואה רק את היומן שלו', await C.evaluate(() => S.db.meals.some(m => m.text === 'ארוחה של משתמש א') && S.KEY.endsWith(FB.session.uid)));
  await C.click('[data-act=authOut]'); await C.click('#cfm-y'); await C.waitForTimeout(500);
  await C.click('[data-act=authMode][data-m=reset]'); await C.fill('#au-e', 'a@example.com'); await C.click('#au-go'); await C.waitForTimeout(500);
  ok('„שכחתי סיסמה” שולח בקשת איפוס', resets === 1 && (await C.textContent('main')).includes('קישור לאיפוס'));
  down = true; await B.reload(); await B.waitForTimeout(1500);
  const off = await B.evaluate(() => ({h: location.hash, has: S.db.meals.some(m => m.text === 'ארוחה של משתמש א'), tools: document.getElementById('tools').textContent}));
  await B.evaluate(() => S.upsert('meals', {id:U.uid(), date:U.today(), mealType:'snack', status:'done', mode:'quick', text:'נרשם בלי אינטרנט', items:[], createdAt:Date.now()}));
  await B.waitForTimeout(1500); down = false; await B.waitForTimeout(17000);
  ok('בלי אינטרנט (אחרי כניסה קודמת) היומן נפתח מהמכשיר, והרישום עולה לחשבון כשהחיבור חוזר', off.has && off.h === '#today' && await A.evaluate(() => S.db.meals.some(m => m.text === 'נרשם בלי אינטרנט')), off.tools.trim().slice(0, 50));
  ok('ללא שגיאות JavaScript', !errs.length, errs.join(' | '));
  fs.writeFileSync(path.join(__dirname, 'auth-results.json'), JSON.stringify(res, null, 1));
  console.log('\n' + res.filter(r => r[1]).length + '/' + res.length + ' עברו'); await b.close(); srv.close(); process.exit(res.every(r => r[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
