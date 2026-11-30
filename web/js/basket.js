'use strict';
/* =====================================================================
   סל לסופר: רשימת קניות בסיסית ומאוזנת לפי קבוצות מזון, עם הערכת עלות.
   זו רשימה כללית ולא תפריט טיפולי; הכמויות והמחירים הם הערכה שהמשתמש מעדכן.
   ===================================================================== */
const Basket = {
  // [שם, מחלקה, יחידה, כמות לאדם לשבוע, מחיר משוער ליחידה בש"ח, סוג, מזווה?]
  CAT: [
    ['מלפפונים', 'ירקות ופירות', 'ק״ג', 0.7, 7, 'parve'], ['עגבניות', 'ירקות ופירות', 'ק״ג', 0.7, 8, 'parve'], ['גזר', 'ירקות ופירות', 'ק״ג', 0.4, 5, 'parve'],
    ['פלפל', 'ירקות ופירות', 'ק״ג', 0.4, 10, 'parve'], ['בצל', 'ירקות ופירות', 'ק״ג', 0.3, 5, 'parve'], ['חסה או ירק עלים', 'ירקות ופירות', 'יחידה', 1, 6, 'parve'],
    ['תפוחי אדמה או בטטה', 'ירקות ופירות', 'ק״ג', 0.5, 6, 'parve'], ['תפוחים', 'ירקות ופירות', 'ק״ג', 0.7, 10, 'parve'], ['בננות', 'ירקות ופירות', 'ק״ג', 0.5, 8, 'parve'],
    ['פרי העונה', 'ירקות ופירות', 'ק״ג', 0.5, 9, 'parve'], ['לימון', 'ירקות ופירות', 'יחידה', 1, 1.5, 'parve'],
    ['לחם מלא', 'לחם ודגנים', 'כיכר', 1, 13, 'parve'], ['אורז מלא', 'לחם ודגנים', 'ק״ג', 0.25, 11, 'parve'], ['פסטה מחיטה מלאה', 'לחם ודגנים', 'חבילה', 0.5, 7, 'parve'],
    ['שיבולת שועל', 'לחם ודגנים', 'חבילה', 0.25, 10, 'parve', 1],
    ['עדשים', 'קטניות', 'חבילה', 0.25, 9, 'parve'], ['חומוס או שעועית (יבש או קופסה)', 'קטניות', 'חבילה', 0.5, 7, 'parve'],
    ['ביצים', 'מקרר', 'תבנית של 12', 0.5, 14, 'parve'], ['גבינה לבנה 5%', 'מקרר', 'גביע 500 גרם', 0.5, 10, 'dairy'], ['קוטג׳ 5%', 'מקרר', 'גביע', 1, 6, 'dairy'],
    ['יוגורט טבעי', 'מקרר', 'גביע', 3, 3.5, 'dairy'], ['חלב', 'מקרר', 'ליטר', 1, 7, 'dairy'], ['חומוס (ממרח)', 'מקרר', 'קופסה', 0.5, 9, 'parve'],
    ['חזה עוף', 'בשר ודגים', 'ק״ג', 0.4, 40, 'meat'], ['דג (פילה טרי או קפוא)', 'בשר ודגים', 'ק״ג', 0.25, 45, 'fish'], ['טונה בקופסה', 'בשר ודגים', 'רביעייה', 0.25, 22, 'fish'],
    ['שמן זית', 'מזווה', 'בקבוק 750 מ״ל', 0.1, 38, 'parve', 1], ['טחינה גולמית', 'מזווה', 'צנצנת 500 גרם', 0.15, 16, 'parve', 1], ['אגוזים או שקדים לא קלויים', 'מזווה', 'שקית 200 גרם', 0.5, 18, 'parve', 1],
    ['תבלינים ומלח', 'מזווה', 'לפי הצורך', 0, 0, 'parve', 1]
  ],
  DEPTS: ['ירקות ופירות', 'לחם ודגנים', 'קטניות', 'מקרר', 'בשר ודגים', 'מזווה'],
  st(){ const b = S.db.basket || (S.db.basket = {days:7, people:1, style:'all', budget:null, prices:{}, off:{}, have:{}, qty:{}, extra:[], plan:true}); ['prices','off','have','qty'].forEach(k => { if (!b[k]) b[k] = {}; }); if (!b.extra) b.extra = []; return b; },
  round(q, unit){ if (unit === 'ק״ג') return Math.max(0.5, Math.ceil(q * 2) / 2); return Math.max(1, Math.ceil(q)); },
  rows(){
    const b = Basket.st(), avoid = (S.p().avoid || '').split(/[,،]/).map(U.norm).filter(Boolean), f = b.people * b.days / 7, out = [];
    Basket.CAT.forEach(c => {
      const [name, dept, unit, per, price, kind, pantry] = c;
      if (b.style === 'veg' && (kind === 'meat' || kind === 'fish')) return;
      if (b.style === 'parve' && (kind === 'meat' || kind === 'dairy')) return;
      if (b.style === 'meat' && kind === 'dairy') return;
      if (avoid.some(a => U.norm(name).includes(a))) return;
      const qty = b.qty[name] != null ? b.qty[name] : (per ? Basket.round(per * f, unit) : null), pr = b.prices[name] != null ? b.prices[name] : price;
      const on = b.off[name] === undefined ? !pantry : !b.off[name], have = !!b.have[name];
      out.push({name, dept, unit, qty, price:pr, edited:b.prices[name] != null, pantry:!!pantry, on, have, cost: qty != null && pr ? U.r1(qty * pr) : 0});
    });
    b.extra.forEach(x => out.push({name:x.name, dept:'נוספו ידנית', unit:x.unit || 'יחידה', qty:x.qty, price:x.price, edited:true, on:b.off[x.name] === undefined ? true : !b.off[x.name], have:!!b.have[x.name], extra:true, cost: x.qty && x.price ? U.r1(x.qty * x.price) : 0}));
    return out;
  },
  total(rows){ const buy = rows.filter(r => r.on && !r.have); return {sum:Math.round(buy.reduce((s, r) => s + r.cost, 0)), n:buy.length, noPrice:buy.filter(r => !r.price && r.qty != null).length}; },
  text(){ const b = Basket.st(), rows = Basket.rows().filter(r => r.on && !r.have), t = Basket.total(Basket.rows());
    return 'רשימת קניות — בקצב שלי\n' + b.people + ' נפשות · ' + b.days + ' ימים\n\n' + Basket.DEPTS.concat(['נוספו ידנית']).map(d => { const l = rows.filter(r => r.dept === d); return l.length ? d + ':\n' + l.map(r => '☐ ' + r.name + (r.qty != null ? ' — ' + r.qty + ' ' + r.unit : '') + (r.cost ? ' (כ־' + r.cost + ' ₪)' : '')).join('\n') + '\n' : ''; }).filter(Boolean).join('\n') + '\nסה״כ משוער: כ־' + t.sum + ' ₪'; }
};
Act.basketSet = () => { const f = document.getElementById('bkf'), b = Basket.st(); b.days = +f.elements.days.value; b.people = Math.max(1, Math.min(12, Math.round(U.num(f.elements.people.value) || 1))); b.style = f.elements.style.value; b.budget = U.num(f.elements.budget.value); b.plan = f.elements.plan.checked; b.qty = {}; S.save(); App.render(); };
Act.basketOn = (d, el) => { Basket.st().off[d.n] = !el.checked; S.save(); App.render(); };
Act.basketHave = (d, el) => { const b = Basket.st(); if (el.checked) b.have[d.n] = 1; else delete b.have[d.n]; S.save(); App.render(); };
Act.basketPrice = (d, el) => { const b = Basket.st(), v = U.num(el.value); if (v == null || v < 0) delete b.prices[d.n]; else b.prices[d.n] = v; const x = b.extra.find(e => e.name === d.n); if (x) x.price = v; S.save(); App.render(); };
Act.basketQty = (d, el) => { const b = Basket.st(), v = U.num(el.value); if (v == null || v < 0) delete b.qty[d.n]; else b.qty[d.n] = v; const x = b.extra.find(e => e.name === d.n); if (x) x.qty = v; S.save(); App.render(); };
Act.basketAdd = () => UI.modal({title:'הוספת פריט לסל', saveLabel:'הוספה', body:`<label for="ba1">מה לקנות?</label><input id="ba1" name="name"><div class="grid g3"><div><label for="ba2">כמות</label><input id="ba2" name="qty" inputmode="decimal" value="1"></div><div><label for="ba3">יחידה</label><input id="ba3" name="unit" value="יחידה"></div><div><label for="ba4">מחיר ליחידה (₪) <span class="hint">(לא חובה)</span></label><input id="ba4" name="price" inputmode="decimal"></div></div>`,
  onSave(f){ const name = UI.val(f, 'name'); if (!name) { UI.toast('יש לכתוב שם פריט.'); return false; } const b = Basket.st(); if (b.extra.some(x => x.name === name) || Basket.CAT.some(c => c[0] === name)) { UI.toast('הפריט כבר ברשימה.'); return false; } b.extra.push({name, qty:U.num(UI.val(f, 'qty')) || 1, unit:UI.val(f, 'unit') || 'יחידה', price:U.num(UI.val(f, 'price'))}); S.save(); UI.toast('הפריט נוסף.'); }});
Act.basketDel = d => { const b = Basket.st(); b.extra = b.extra.filter(x => x.name !== d.n); S.save(); App.render(); };
Act.basketReset = () => UI.confirm('לאפס את הסימונים, הכמויות והפריטים שהוספת? המחירים שעדכנת יישמרו.', () => { const b = Basket.st(); b.off = {}; b.have = {}; b.qty = {}; b.extra = []; S.save(); }, {yes:'איפוס'});
Act.basketCopy = () => { const t = Basket.text(); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => UI.toast('הרשימה הועתקה. אפשר להדביק בהודעה או בפתק.'), () => UI.modal({title:'הרשימה להעתקה', body:`<textarea rows="16" readonly aria-label="רשימת הקניות">${U.esc(t)}</textarea>`})); };
Act.basketPrint = () => { document.getElementById('print-area').innerHTML = '<pre style="font:14pt/1.6 Arial;white-space:pre-wrap">' + U.esc(Basket.text()) + '</pre>'; window.print(); };
Views.basket = () => {
  const b = Basket.st(), rows = Basket.rows(), t = Basket.total(rows), sh = b.plan ? Food.shopping(U.weekStart(U.today())) : null;
  const over = b.budget && t.sum > b.budget;
  return `<div class="card"><h2>🛒 סל לסופר</h2><p class="sub">רשימה בסיסית ומאוזנת לפי קבוצות מזון: ירקות ופירות, דגנים מלאים, קטניות, מוצרי חלב וביצים, עוף ודגים. מסמנים מה צריך, והסכום מתעדכן.</p>
    <form id="bkf" onsubmit="return false"><div class="grid g4"><div><label for="bk1">לכמה ימים?</label><select id="bk1" name="days" data-chg="basketSet">${opt(['3','7','14'], String(b.days), {'3':'3 ימים','7':'שבוע','14':'שבועיים'})}</select></div>
      <div><label for="bk2">כמה נפשות?</label><input id="bk2" name="people" inputmode="numeric" value="${b.people}" data-chg="basketSet"></div>
      <div><label for="bk3">סוג הסל</label><select id="bk3" name="style" data-chg="basketSet">${opt(['all','veg','meat','parve'], b.style, {all:'הכול (חלבי, עוף ודגים)', veg:'בלי בשר ודגים', meat:'בלי מוצרי חלב', parve:'פרווה בלבד'})}</select></div>
      <div><label for="bk4">תקציב (₪) <span class="hint">(לא חובה)</span></label><input id="bk4" name="budget" inputmode="decimal" value="${b.budget == null ? '' : b.budget}" data-chg="basketSet"></div></div>
      <label class="chk"><input type="checkbox" name="plan"${b.plan ? ' checked' : ''} data-chg="basketSet"> להציג גם את הרכיבים מהתכנון השבועי שלי</label></form></div>
    <div class="card total ${over ? 'over' : ''}" role="status"><div class="row between"><div><div class="hint">עלות משוערת</div><div class="bigsum">כ־${t.sum} ₪</div><div class="hint">${t.n} פריטים לקנייה${t.noPrice ? ' · ל־' + t.noPrice + ' אין מחיר' : ''}${b.budget ? ' · תקציב: ' + b.budget + ' ₪' + (over ? ' — חריגה של כ־' + (t.sum - b.budget) + ' ₪' : ' — נשארו כ־' + (b.budget - t.sum) + ' ₪') : ''}</div></div>
      <div class="row no-print"><button class="pri" data-act="basketCopy">העתקת הרשימה</button><button data-act="basketPrint">הדפסה</button></div></div>
      <p class="hint">המחירים הם הערכה כללית ואינם מחירי הסופר שלך. עדכון מחיר בשדה נשמר לפעמים הבאות.</p></div>
    ${Basket.DEPTS.concat(['נוספו ידנית']).map(d => { const l = rows.filter(r => r.dept === d); if (!l.length) return '';
      return `<section class="card"><h3>${d}${d === 'מזווה' ? ' <span class="hint">— מוצרים שמחזיקים זמן רב; לסמן רק אם חסר</span>' : ''}</h3><div class="tw"><table class="bk"><thead><tr><th>לקנות</th><th>פריט</th><th>כמות</th><th>מחיר ליחידה</th><th>סה״כ</th><th>יש בבית</th></tr></thead><tbody>${l.map(r => `<tr class="${!r.on || r.have ? 'offrow' : ''}">
        <td><input type="checkbox" aria-label="לקנות ${U.esc(r.name)}" data-chg="basketOn" data-n="${U.esc(r.name)}"${r.on ? ' checked' : ''}></td><td>${U.esc(r.name)}${r.extra ? ` <button class="sm ghost" data-act="basketDel" data-n="${U.esc(r.name)}" aria-label="הסרת ${U.esc(r.name)}">✕</button>` : ''}</td>
        <td>${r.qty == null ? '—' : `<input class="mini" inputmode="decimal" aria-label="כמות ${U.esc(r.name)}" value="${r.qty}" data-chg="basketQty" data-n="${U.esc(r.name)}"> <span class="hint">${U.esc(r.unit)}</span>`}</td>
        <td>${r.qty == null ? '—' : `<input class="mini" inputmode="decimal" aria-label="מחיר ליחידה ${U.esc(r.name)}" value="${r.price == null ? '' : r.price}" data-chg="basketPrice" data-n="${U.esc(r.name)}"> ₪${r.edited ? '' : ' <span class="hint">משוער</span>'}`}</td>
        <td>${r.on && !r.have && r.cost ? 'כ־' + r.cost + ' ₪' : '—'}</td><td><input type="checkbox" aria-label="כבר יש בבית: ${U.esc(r.name)}" data-chg="basketHave" data-n="${U.esc(r.name)}"${r.have ? ' checked' : ''}></td></tr>`).join('')}</tbody></table></div></section>`; }).join('')}
    <div class="row no-print"><button data-act="basketAdd">+ הוספת פריט</button><button class="ghost" data-act="basketReset">איפוס הסימונים</button></div>
    ${sh && sh.lines.length ? `<section class="card"><h3>מהתכנון השבועי שלי (${sh.count} ארוחות מתוכננות)</h3><ul class="plain">${sh.lines.map(l => `<li>☐ ${U.esc(l.name)} — ${l.text == null ? 'כמות לא ידועה' : U.esc(l.text)}</li>`).join('')}</ul><a class="btn sm" href="#food/shop">לרשימה המלאה מהתכנון</a></section>` : ''}
    <p class="hint">הסל הוא רשימה כללית לפי קבוצות מזון ואינו תפריט או המלצה אישית. התאמה אישית של תזונה נעשית עם דיאטן.</p>`;
};
