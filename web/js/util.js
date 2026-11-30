'use strict';
const U = {
  uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); },
  esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); },
  pad(n){ return String(n).padStart(2, '0'); },
  iso(d){ return d.getFullYear() + '-' + U.pad(d.getMonth() + 1) + '-' + U.pad(d.getDate()); },
  d(s){ const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); },
  today(){ return U.iso(new Date()); },
  addDays(s, n){ const d = U.d(s); d.setDate(d.getDate() + n); return U.iso(d); },
  weekStart(s){ const d = U.d(s); d.setDate(d.getDate() - d.getDay()); return U.iso(d); },
  dow(s){ return U.d(s).getDay(); },
  DAYS: ['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'],
  dayName(s){ return 'יום ' + U.DAYS[U.dow(s)]; },
  fmt(s){ const p = s.split('-'); return p[2] + '.' + p[1] + '.' + p[0]; },
  fmtShort(s){ const p = s.split('-'); return +p[2] + '.' + +p[1]; },
  fmtLong(s){ return U.dayName(s) + ', ' + U.fmt(s); },
  heb(s){ try { return new Intl.DateTimeFormat('he-IL-u-ca-hebrew', {day:'numeric', month:'long', year:'numeric'}).format(U.d(s)); } catch(e){ return ''; } },
  nowTime(){ const d = new Date(); return U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()); },
  num(v){ if (v == null) return null; v = String(v).trim().replace(',', '.'); if (v === '') return null; const n = Number(v); return isFinite(n) ? n : null; },
  r1(n){ return Math.round(n * 10) / 10; },
  norm(s){ return String(s || '').replace(/[֑-ׇ]/g, '').replace(/["'׳״`\-]/g, '').replace(/\s+/g, ' ').trim().toLowerCase(); },
  range(a, b){ const out = []; for (let s = a; s <= b; s = U.addDays(s, 1)) out.push(s); return out; },
  clone(o){ return JSON.parse(JSON.stringify(o)); },
  mmss(ms){ const t = Math.max(0, Math.floor(ms / 1000)); return U.pad(Math.floor(t / 60)) + ':' + U.pad(t % 60); },
  download(name, text, type){ const b = new Blob([text], {type: type || 'text/plain'}); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
};
const L = {
  meal: {breakfast:'ארוחת בוקר', lunch:'ארוחת צהריים', dinner:'ארוחת ערב', snack:'ארוחת ביניים', day:'במהלך היום'},
  timed: ['breakfast','lunch','dinner','snack'],
  status: {planned:'מתוכנן', done:'בוצע', partial:'בוצע חלקית', skipped:'דולג', postponed:'נדחה', draft:'להשלמה'},
  statusIcon: {planned:'🗓️', done:'✔', partial:'◐', skipped:'⤼', postponed:'⏰', draft:'✎'},
  mode: {regular:'יום רגיל', busy:'יום עמוס', yeshiva:'יום בישיבה', out:'מחוץ לבית', shabbat:'שבת או חג'},
  source: {label:'מתווית המוצר', local:'מאגר מקומי', estimate:'הערכה', unknown:'לא ידוע'},
  units: ['גרם','כוס','כף','כפית','פרוסה','יחידה','מנה'],
  cats: ['לחם ודגנים','חלב וביצים','ירקות','פירות','בשר ודגים','קטניות','מרקים ותבשילים','ממרחים ושומנים','שתייה','אחר'],
  kosher: ['פרווה','חלבי','בשרי'],
  atype: {walk:'הליכה', daily:'פעילות יום־יומית', strength:'כוח', mobility:'תנועתיות', seated:'פעילות בישיבה', water:'פעילות במים', other:'אחר', rest:'יום מנוחה'},
  circ: ['נסיעה','אירוע','לא היה זמן להכין','סעודה משפחתית','אכלתי בדרך'],
  place: ['כל מקום','בית','בחוץ','חדר כושר','בריכה'],
  env: {home:'בבית', yeshiva:'בישיבה או בחדר אוכל', work:'בעבודה', out:'מחוץ לבית'}
};
const badge = st => `<span class="badge st-${st}"><span aria-hidden="true">${L.statusIcon[st] || ''}</span> ${L.status[st] || st}</span>`;
const unk = '<span class="unk">לא ידוע</span>';
const opt = (list, sel, labels) => list.map(v => `<option value="${U.esc(v)}"${v === sel ? ' selected' : ''}>${U.esc(labels ? labels[v] : v)}</option>`).join('');

const isLogged = x => x.status === 'done' || x.status === 'partial' || x.status === 'draft';
