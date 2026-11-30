'use strict';
const Food = {
  ui: {q:'', cat:'', fav:false, arch:false, date:null, shopWeek:null},
  find(name){ const n = U.norm(name); if (!n) return null; const act = S.db.foods.filter(f => !f.archived); return act.find(f => U.norm(f.name) === n) || act.find(f => (f.aliases || []).some(a => U.norm(a) === n)) || null; },
  grams(food, qty, unit){ if (qty == null) return null; if (unit === 'גרם') return qty; const c = food && food.conv && food.conv[unit]; return c ? qty * c : null; },
  nutri(food, qty, unit){
    if (!food || qty == null) return null;
    let f = null;
    if (unit === food.unit) f = qty / (food.baseQty || 1);
    else { const g = Food.grams(food, qty, unit), bg = Food.grams(food, food.baseQty || 1, food.unit); if (g != null && bg) f = g / bg; }
    if (f == null) return null;
    const v = k => food[k] == null ? null : U.r1(food[k] * f);
    return {kcal: food.kcal == null ? null : Math.round(food.kcal * f), protein: v('protein'), carbs: v('carbs'), fat: v('fat')};
  },
  // יוצר "צילום" של הערכים בזמן הרישום. שורה שלא השתנתה שומרת על הצילום המקורי שלה.
  buildItems(rows){
    return rows.filter(r => r.name && r.name.trim()).map(r => {
      const food = Food.find(r.name), name = food ? food.name : r.name.trim();
      const sig = [U.norm(name), r.qty, r.unit].join('|');
      if (r.snap && r.snap.sig === sig) return r.snap;
      const n = food ? Food.nutri(food, r.qty, r.unit) : null;
      return {name, foodId: food ? food.id : null, qty: r.qty, unit: r.unit, kcal: n ? n.kcal : null, protein: n ? n.protein : null, carbs: n ? n.carbs : null, fat: n ? n.fat : null,
        source: n && n.kcal != null ? (food.source || 'local') : 'unknown', sig};
    });
  },
  totals(m){
    const it = m.items || [];
    if (!it.length) return {kcal:null, protein:null, complete:false};
    let kcal = 0, protein = 0, any = false, complete = true;
    it.forEach(x => { if (x.kcal == null) complete = false; else { kcal += x.kcal; any = true; } if (x.protein != null) protein += x.protein; });
    return {kcal: any ? Math.round(kcal) : null, protein: U.r1(protein), complete};
  },
  dayTotals(date){
    const ms = S.db.meals.filter(m => m.date === date && isLogged(m));
    let kcal = 0, complete = true, any = false;
    ms.forEach(m => { const t = Food.totals(m); if (!t.complete) complete = false; if (t.kcal != null) { kcal += t.kcal; any = true; } });
    return {count: ms.length, kcal: any ? kcal : null, complete};
  },
  title(m){
    if (m.title) return m.title;
    if (m.mode === 'hall') return 'חדר אוכל: ' + (m.eaten || m.served || 'ללא פירוט');
    if (m.mode === 'bought') return 'קנייה בחוץ: ' + ([m.dish, m.place ? 'ב' + m.place : ''].filter(Boolean).join(' ') || 'ללא פירוט');
    if (m.mode === 'items' && m.items && m.items.length) return m.items.map(i => i.name).join(', ');
    return m.text || 'ללא פירוט';
  },
  qtyText(i){ return i.qty == null ? unk : U.esc(U.r1(i.qty) + ' ' + i.unit); },
  kcalText(m){
    if (!S.p().showCalories || App.priv) return '';
    const t = Food.totals(m);
    if (t.kcal == null) return 'קלוריות: ' + unk;
    return t.complete ? `${t.kcal} קק״ל` : `${t.kcal} קק״ל ידועות · <span class="unk">נתונים חלקיים</span>`;
  },
  daySummary(date, home){
    const t = Food.dayTotals(date);
    if (!t.count && home) return '<p class="sub">עדיין לא דווחו ארוחות היום.</p>';
    if (!t.count) return `<div class="empty"><p>עדיין לא נרשמו ארוחות ביום זה.</p><button class="pri" data-act="mealForm" data-date="${date}">רישום ראשון</button><p class="hint">לדוגמה: „חביתה, שתי פרוסות לחם וסלט” — מספיק תיאור קצר.</p></div>`;
    if (!S.p().showCalories || App.priv) return `<p class="sub">נרשמו ${t.count} ארוחות.</p>`;
    if (t.complete) return `<div class="info">סיכום היום: ${t.count} ארוחות · ${t.kcal} קק״ל</div>`;
    return `<div class="note">סיכום חלקי — ${t.count} ארוחות · ${t.kcal == null ? 'אין ערכים ידועים' : t.kcal + ' קק״ל מתוך הערכים הידועים'}. בחלק מהארוחות חסרים כמות או ערך תזונתי.</div>`;
  },
  recipeRows(r, servings){ const f = servings / (r.servings || 1); return r.ingredients.map(i => ({name:i.name, qty: i.qty == null ? null : U.r1(i.qty * f * 10) / 10, unit:i.unit})); },
  guessType(){
    const now = U.nowTime(), mt = S.p().mealTimes; let best = 'lunch', bd = 1e9;
    const mins = t => +t.slice(0, 2) * 60 + +t.slice(3);
    Object.keys(mt).forEach(k => { if (mt[k]) { const d = Math.abs(mins(mt[k]) - mins(now)); if (d < bd) { bd = d; best = k; } } });
    return best;
  },
  recents(n){
    const seen = {}, out = [];
    S.db.meals.filter(m => m.status !== 'planned' && m.status !== 'skipped').sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || ''))).forEach(m => {
      const k = U.norm(Food.title(m)); if (!seen[k] && out.length < n) { seen[k] = 1; out.push(m); }
    });
    return out;
  },
  datalist(){ return '<datalist id="foodlist">' + S.db.foods.filter(f => !f.archived).map(f => `<option value="${U.esc(f.name)}"></option>` + (f.aliases || []).map(a => `<option value="${U.esc(a)}" label="${U.esc(f.name)}"></option>`).join('')).join('') + '</datalist>'; },
  rowsHtml(rows, pfx){
    return rows.map((r, i) => `<div class="irow"><input name="${pfx}_name_${i}" list="foodlist" value="${U.esc(r.name || '')}" placeholder="מאכל" aria-label="מאכל ${i + 1}" data-chg="rowFood" data-i="${i}" data-pfx="${pfx}" autocomplete="off">
      <input name="${pfx}_qty_${i}" inputmode="decimal" value="${r.qty == null ? '' : r.qty}" placeholder="כמות" aria-label="כמות ${i + 1} (אפשר להשאיר ריק)">
      <select name="${pfx}_unit_${i}" aria-label="יחידה ${i + 1}">${opt(L.units, r.unit || 'יחידה')}</select>
      <button type="button" class="sm ghost" data-act="rowDel" data-i="${i}" aria-label="הסרת רכיב ${i + 1}">הסר</button></div>`).join('') +
      `<button type="button" class="sm" data-act="rowAdd">+ הוספת רכיב</button> <span class="hint">כמות ריקה תסומן „לא ידוע”.</span>`;
  },
  rowsRead(form, rows, pfx){ rows.forEach((r, i) => { const n = form.elements[pfx + '_name_' + i]; if (!n) return; r.name = n.value.trim(); r.qty = U.num(form.elements[pfx + '_qty_' + i].value); r.unit = form.elements[pfx + '_unit_' + i].value; }); },
  itemsTable(items){
    const cal = S.p().showCalories, det = S.p().logMode === 'detailed';
    return `<div class="tw"><table><thead><tr><th>רכיב</th><th>כמות</th>${cal ? '<th>קלוריות</th>' : ''}${cal && det ? '<th>חלבון</th>' : ''}<th>מקור הנתון</th></tr></thead><tbody>` +
      items.map(i => `<tr><td>${U.esc(i.name)}</td><td>${Food.qtyText(i)}</td>${cal ? `<td>${i.kcal == null ? unk : i.kcal}</td>` : ''}${cal && det ? `<td>${i.protein == null ? unk : i.protein + ' ג׳'}</td>` : ''}<td>${L.source[i.source] || L.source.unknown}</td></tr>`).join('') + '</tbody></table></div>';
  },
  mealRow(m){
    const body = m.mode === 'hall' ? `<div class="m">הוגש: ${U.esc(m.served || '—')} · נאכל בפועל: ${U.esc(m.eaten || '—')} · גודל מנה: ${m.portion ? U.esc(m.portion) : unk}</div>` : '';
    const det = m.items && m.items.length ? `<details><summary>פירוט רכיבים</summary>${Food.itemsTable(m.items)}</details>` : '';
    const st = m.status === 'planned' ? `<button class="sm pri" data-act="mealStatus" data-id="${m.id}" data-st="done">✔ בוצע</button><button class="sm" data-act="mealStatus" data-id="${m.id}" data-st="partial">◐ חלקית</button><button class="sm" data-act="mealStatus" data-id="${m.id}" data-st="skipped">⤼ דילוג</button>` : '';
    return `<div class="item"><div class="row between"><div class="grow"><div class="t">${m.flag ? '🚩 ' : ''}${L.meal[m.mealType]}${m.time ? ' · <bdi>' + m.time + '</bdi>' : ''} — ${U.esc(Food.title(m))}</div>
      <div class="m">${Food.kcalText(m)}${m.retro ? ' · תועד בדיעבד' : ''}${m.incompleteKnown ? ' · „זה כל מה שזכרתי”' : ''}${m.shared ? ' · ארוחה משותפת' + (m.diners ? ' (כ־' + m.diners + ' סועדים)' : '') : ''}${m.mode === 'bought' && m.price != null ? ' · ' + m.price + ' ₪' : ''}${m.hungerBefore ? ' · רעב לפני: ' + m.hungerBefore : ''}${m.fullAfter ? ' · שובע אחרי: ' + m.fullAfter : ''}${m.note && !App.priv ? ' · ' + U.esc(m.note) : ''}</div>${body}</div>${badge(m.status)}</div>${det}
      ${m.circ && m.circ.length ? `<div class="m">${m.circ.map(c => `<span class="tag">${U.esc(c)}</span>`).join('')}</div>` : ''}
      <div class="row" style="margin-top:6px">${m.status === 'draft' ? `<button class="sm pri" data-act="mealForm" data-id="${m.id}">✎ השלמה</button>` : ''}${st}<button class="sm ghost" data-act="mealForm" data-id="${m.id}">עריכה</button>
      <details class="more"><summary class="btn sm ghost">עוד…</summary><div class="row"><button class="sm ghost" data-act="mealMoveDay" data-id="${m.id}" data-n="-1">העברה ליום הקודם</button><button class="sm ghost" data-act="mealMoveDay" data-id="${m.id}" data-n="1">העברה ליום הבא</button>
      ${m.status !== 'planned' ? `<button class="sm ghost" data-act="mealLeftover" data-id="${m.id}">שאריות למחר</button>` : ''}<button class="sm ghost" data-act="mealTpl" data-id="${m.id}">שמירה כתבנית</button><button class="sm ghost" data-act="flagItem" data-coll="meals" data-id="${m.id}">${m.flag ? 'הסרת סימון לבדיקה' : 'סימון לבדיקה'}</button><button class="sm ghost" data-act="mealDel" data-id="${m.id}">מחיקה</button></div></details>
      ${Share.threadBtn('meals', m)}</div></div>`;
  },
  fromTemplate(t, date, status, mealType){
    const mt = mealType || t.mealType;
    return {id:U.uid(), date, mealType:mt, time:S.p().mealTimes[mt] || '', status, mode:t.mode, text:t.text || '', title:t.name, items: t.mode === 'items' ? Food.buildItems(U.clone(t.items || [])) : [], served:t.served || '', eaten:t.eaten || '', portion:t.portion || '', templateId:t.id, createdAt:Date.now()};
  },
  fromRecipe(r, date, mealType, eat, cook, status){
    return {id:U.uid(), date, mealType, time:S.p().mealTimes[mealType] || '', status: status || 'planned', mode:'items', title:r.name, recipeId:r.id, eatServings:eat, cookServings:cook,
      items:Food.buildItems(Food.recipeRows(r, eat)), shopItems:Food.recipeRows(r, cook), cost: r.cost == null ? null : U.r1(r.cost * cook / (r.servings || 1)), createdAt:Date.now()};
  },
  // פירוק משפט חופשי לרכיבים: „אכלתי ביצה, שתי פרוסות לחם וגבינה”
  parse(text){
    const NUM = {'אחת':1,'אחד':1,'שתי':2,'שני':2,'שתיים':2,'שניים':2,'שלוש':3,'שלושה':3,'ארבע':4,'ארבעה':4,'חמש':5,'חמישה':5,'חצי':0.5,'רבע':0.25,'קצת':null,'מעט':null};
    const UNIT = {'פרוסה':'פרוסה','פרוסות':'פרוסה','כוס':'כוס','כוסות':'כוס','כף':'כף','כפות':'כף','כפית':'כפית','כפיות':'כפית','גרם':'גרם','ג׳':'גרם','גר':'גרם','יחידה':'יחידה','יחידות':'יחידה','מנה':'מנה','מנות':'מנה','צלחת':'מנה'};
    let t = ' ' + String(text || '').replace(/[.;!?]/g, ',').replace(/\s+/g, ' ') + ' ';
    t = t.replace(/ (אכלתי|שתיתי|היה לי|לקחתי|טעמתי)( גם)? /g, ' ').replace(/ (בחדר האוכל|בחדר אוכל|בישיבה|בבית|בעבודה|בדרך|בצהריים|בבוקר|בערב)/g, ' ');
    const parts = t.split(/,| עם | וגם |\+/).flatMap(p => p.trim().split(/ (?=ו[^ ]{2,})/)).map(p => p.trim()).filter(Boolean);
    return parts.map(p => {
      let w = p.split(' ').filter(Boolean); if (w[0] && w[0].length > 2 && w[0][0] === 'ו' && !Food.find(w.join(' '))) w[0] = w[0].slice(1);
      let qty = null, unit = null;
      if (w.length && /^\d+([.,]\d+)?$/.test(w[0])) { qty = U.num(w.shift()); } else if (w.length && w[0] in NUM) { qty = NUM[w.shift()]; }
      if (w.length > 1 && UNIT[w[0]]) unit = UNIT[w.shift()];
      if (w[0] === 'של') w.shift();
      let name = w.join(' ').trim(), f = Food.find(name) || (name[0] === 'ה' ? Food.find(name.slice(1)) : null) || (name.endsWith('ים') || name.endsWith('ות') ? Food.find(name.slice(0, -2)) || Food.find(name.slice(0, -2) + 'ה') : null);
      if (f) { name = f.name; if (!unit) unit = f.unit; if (qty == null && w.length === 0) qty = null; }
      return {name, qty, unit: unit || (f ? f.unit : 'יחידה'), known: !!f};
    }).filter(r => r.name);
  },
  lastQty(name){
    const f = Food.find(name); if (!f) return null;
    for (let i = S.db.meals.length - 1; i >= 0; i--) { const it = (S.db.meals[i].items || []).find(x => x.foodId === f.id && x.qty != null); if (it) return {qty:it.qty, unit:it.unit}; }
    return null;
  },
  savedMsg(m){ return `${L.meal[m.mealType]} נשמרה ל${m.date === U.today() ? 'היום (' + U.dayName(m.date) + ')' : U.dayName(m.date) + ', ' + U.fmtShort(m.date)}${m.status === 'draft' ? ' — מסומנת להשלמה' : ''}.`; },
  openMeal(o){
    o = o || {};
    const ex = o.id ? S.get('meals', o.id) : null, p = S.p(), date = o.date || App.ctxDate(), today = U.today();
    const dm = S.dayMode(date), rule = Rules.mealMode(date);
    const type = o.mealType || (date === today ? Food.guessType() : 'lunch');
    let draft;
    if (o.resume && S.db.resume && S.db.resume.kind === 'meal') draft = U.clone(S.db.resume.draft);
    else draft = ex ? U.clone(ex) : {id:U.uid(), date, mealType:type, time: o.status === 'planned' ? (p.mealTimes[type] || '') : (date === today ? U.nowTime() : ''), status:o.status || 'done',
      mode: o.mode || rule || (dm === 'yeshiva' ? 'hall' : null), text:'', items:[], served:'', eaten:'', portion:'', note:'', retro: date < today, circ:[], createdAt:Date.now()};
    if (!draft.rows) { draft.rows = (draft.items || []).map(s => ({name:s.name, qty:s.qty, unit:s.unit, snap:s})); }
    if (!draft.rows.length) draft.rows.push({name:'', qty:null, unit:'יחידה'});
    if (!draft.circ) draft.circ = [];
    const prev = ex ? U.clone(ex) : null, simple = Simple.on();
    const M = UI.modal({
      title: ex ? 'עריכת ארוחה' : (draft.status === 'planned' ? 'תכנון ארוחה' : 'דיווח ארוחה'), draft, kind:'meal', ex,
      sync(){ const f = M.form; ['date','mealType','time','status','note'].forEach(k => { if (f.elements[k]) draft[k] = f.elements[k].value; });
        if (f.elements.text) draft.text = f.elements.text.value; if (f.elements.mtitle) draft.title = f.elements.mtitle.value.trim();
        if (f.elements.served) { draft.served = f.elements.served.value; draft.eaten = f.elements.eaten.value; draft.portion = f.elements.portion.value; }
        if (f.elements.place) { draft.place = f.elements.place.value; draft.dish = f.elements.dish.value; draft.price = U.num(f.elements.price.value); }
        if (f.elements.hungerBefore) { draft.hungerBefore = U.num(f.elements.hungerBefore.value); draft.fullAfter = U.num(f.elements.fullAfter.value); }
        if (f.elements.shared) { draft.shared = f.elements.shared.checked; draft.diners = U.num(f.elements.diners.value); }
        if (f.querySelector('[name=circ]')) draft.circ = UI.multi(f, 'circ');
        Food.rowsRead(f, draft.rows, 'it'); if (f.elements.saveTpl) { draft.saveTpl = UI.checked(f, 'saveTpl'); draft.tplName = UI.val(f, 'tplName'); } },
      body(){
        const dateLine = `<div class="datebar"><span aria-hidden="true">📅</span> הדיווח הוא ל<strong>${date === today && draft.date === today ? 'היום — ' : ''}${U.fmtLong(draft.date)}</strong>${draft.date !== today ? ' <span class="tag">יום קודם</span>' : ''}</div>`;
        if (!draft.mode) {
          const rec = Food.recents(5), y = S.db.meals.find(m => m.date === U.addDays(draft.date, -1) && m.mealType === draft.mealType && m.status !== 'planned');
          return dateLine + `<div class="routescreen"></div><p class="sub">איך נוח לך לדווח? בכל מסלול אפשר לשמור עכשיו ולהשלים אחר כך.</p>
            <div class="grid g3 routes"><button type="button" class="big pri" data-act="mealMode" data-m="quick"><span class="ic" aria-hidden="true">✍️</span>טקסט חופשי<small>„מרק ולחם בחדר האוכל”</small></button>
            <button type="button" class="big" data-act="mealMode" data-m="recent"><span class="ic" aria-hidden="true">↻</span>מארוחה אחרונה<small>בחירה ועריכה</small></button>
            <button type="button" class="big" data-act="mealMode" data-m="items"><span class="ic" aria-hidden="true">⚖️</span>מילוי מפורט<small>רכיבים וכמויות</small></button></div>
            <div class="row" style="margin-top:10px"><button type="button" class="sm" data-act="mealMode" data-m="hall">🍲 חדר אוכל</button><button type="button" class="sm" data-act="mealMode" data-m="bought">🛍 קנייה בחוץ</button>${y ? `<button type="button" class="sm" data-act="mealPick" data-id="${y.id}">„בערך כמו אתמול” — ${U.esc(Food.title(y).slice(0, 30))}</button>` : ''}</div>
            ${rec.length ? `<h3>מהאחרונים — לחיצה אחת ממלאת</h3><div class="row">${rec.map(m => `<button type="button" class="sm ghost" data-act="mealPick" data-id="${m.id}">${U.esc(Food.title(m).slice(0, 36))}</button>`).join('')}</div>` : ''}`;
        }
        const tpl = S.db.templates.filter(t => !t.archived);
        const modes = [['quick','טקסט חופשי'],['recent','מארוחה אחרונה'],['items','מילוי מפורט'],['hall','חדר אוכל'],['bought','קנייה בחוץ']];
        let sec;
        if (draft.mode === 'recent') {
          const rec = Food.recents(10), ms = S.db.meals.filter(m => m.status !== 'planned' && m.status !== 'skipped').slice(-20).reverse();
          sec = `${rec.length ? `<h3>ארוחות אחרונות</h3><div class="row">${rec.map(m => `<button type="button" class="sm" data-act="mealPick" data-id="${m.id}">${U.esc(Food.title(m).slice(0, 40))}</button>`).join('')}</div>` : '<p class="sub">אין עדיין ארוחות קודמות. אפשר לבחור תבנית או לכתוב בטקסט חופשי.</p>'}
            ${tpl.length ? `<h3>התבניות שלי</h3><div class="row">${tpl.map(t => `<button type="button" class="sm" data-act="mealPickTpl" data-id="${t.id}">📋 ${U.esc(t.name)}</button>`).join('')}</div>` : ''}
            <label for="mcopy">העתקת ארוחה מתאריך קודם</label><select id="mcopy" data-chg="mealCopy"><option value="">בחירה…</option>${ms.map(m => `<option value="${m.id}">${U.fmtShort(m.date)} · ${L.meal[m.mealType]} · ${U.esc(Food.title(m).slice(0, 50))}</option>`).join('')}</select>`;
        } else if (draft.mode === 'quick') sec = `<label for="mtext">מה אכלת?</label><textarea id="mtext" name="text" rows="3" placeholder="לדוגמה: מרק ולחם בחדר האוכל">${U.esc(draft.text || '')}</textarea>
          <div class="row"><button type="button" class="sm" data-act="mealParse">פירוק לרכיבים לאישור</button><span class="hint">אפשר לשמור גם כך — כמות שלא צוינה תסומן „לא ידוע”.</span></div>`;
        else if (draft.mode === 'items') sec = `<label for="mtitle">שם לארוחה <span class="hint">(לא חובה)</span></label><input id="mtitle" name="mtitle" value="${U.esc(draft.title || '')}"><h3>רכיבים</h3>${Food.rowsHtml(draft.rows, 'it')}`;
        else if (draft.mode === 'hall') { const offer = (draft.served || '').split(/[,،]/).map(x => x.trim()).filter(Boolean);
          sec = `<label for="served">מה הוגש?</label><textarea id="served" name="served" rows="2" placeholder="לדוגמה: מרק, עוף, אורז, סלט" data-inp="hallOffer">${U.esc(draft.served || '')}</textarea>
          <div id="hall-offer">${Food.offerHtml(offer, draft.eaten)}</div>
          <label for="eaten">מה אכלתי בפועל?</label><textarea id="eaten" name="eaten" rows="2" placeholder="לדוגמה: עוף, מעט אורז וסלט">${U.esc(draft.eaten || '')}</textarea>
          <label for="portion">גודל המנה <span class="hint">(לא חובה)</span></label><select id="portion" name="portion"><option value="">לא ידוע</option>${opt(['קטנה','בינונית','גדולה'], draft.portion)}</select>
          <div class="hint">אין צורך במתכון או בכמות מדויקת. הערכים התזונתיים יסומנו „לא ידוע”.</div>`; }
        else sec = `<div class="grid g3"><div><label for="bp">מקום <span class="hint">(לא חובה)</span></label><input id="bp" name="place" value="${U.esc(draft.place || '')}"></div><div><label for="bd">מנה</label><input id="bd" name="dish" value="${U.esc(draft.dish || '')}"></div><div><label for="bpr">מחיר (₪) <span class="hint">(לא חובה)</span></label><input id="bpr" name="price" inputmode="decimal" value="${draft.price == null ? '' : draft.price}"></div></div>`;
        const extra = simple ? '' : `<details${draft.circ.length || draft.shared || draft.hungerBefore ? ' open' : ''}><summary>פרטים נוספים (לא חובה)</summary>
          <fieldset><legend>נסיבות</legend><div class="row">${L.circ.concat(S.db.tags || []).map(c => `<label class="chk"><input type="checkbox" name="circ" value="${U.esc(c)}"${draft.circ.includes(c) ? ' checked' : ''}> ${U.esc(c)}</label>`).join('')}</div></fieldset>
          <label class="chk"><input type="checkbox" name="shared"${draft.shared ? ' checked' : ''}> ארוחה משותפת (מנה שהתחלקה בין כמה אנשים)</label><input name="diners" inputmode="numeric" aria-label="בערך כמה סועדים" placeholder="בערך כמה סועדים? (לא חובה)" value="${draft.diners == null ? '' : draft.diners}">
          ${p.showHunger ? `<div class="grid g2"><div><label for="hb">רעב לפני (1–5)</label><select id="hb" name="hungerBefore"><option value="">לא צוין</option>${[1,2,3,4,5].map(i => `<option${draft.hungerBefore === i ? ' selected' : ''}>${i}</option>`).join('')}</select></div><div><label for="fa">שובע אחרי (1–5)</label><select id="fa" name="fullAfter"><option value="">לא צוין</option>${[1,2,3,4,5].map(i => `<option${draft.fullAfter === i ? ' selected' : ''}>${i}</option>`).join('')}</select></div></div>` : ''}
          <label for="mnote">הערה</label><input id="mnote" name="note" value="${U.esc(draft.note || '')}">
          ${ex ? '' : `<label class="chk"><input type="checkbox" name="saveTpl"${draft.saveTpl ? ' checked' : ''}> לשמור גם כתבנית לשימוש חוזר</label><input name="tplName" aria-label="שם התבנית" placeholder="שם התבנית, לדוגמה: ארוחת הבוקר שלי" value="${U.esc(draft.tplName || '')}">`}</details>`;
        const when = `<details class="when"${ex || draft.status === 'planned' || draft.date !== today ? ' open' : ''}><summary>תאריך ומצב: ${draft.date === today ? 'היום' : U.fmtShort(draft.date)} · ${L.status[draft.status]}</summary><div class="grid g2"><div><label for="mdate">תאריך</label><input id="mdate" type="date" name="date" value="${draft.date}" data-chg="mealDateChg"></div>
          <div><label for="mstatus">מצב</label><select id="mstatus" name="status">${opt(['done','partial','draft','planned','skipped'], draft.status, L.status)}</select></div></div></details>`;
        return `${Food.datalist()}${dateLine}<div class="grid g2 mhead"><div><label for="mtype">ארוחה</label><select id="mtype" name="mealType">${opt(Object.keys(L.meal), draft.mealType, L.meal)}</select></div>
          <div><label for="mtime">שעה <span class="hint">(לא חובה)</span></label><input id="mtime" type="time" name="time" value="${draft.time || ''}"></div></div>
          <div class="seg modes" role="group" aria-label="אופן הדיווח">${modes.map(x => `<button type="button" class="sm" aria-pressed="${draft.mode === x[0]}" data-act="mealMode" data-m="${x[0]}">${x[1]}</button>`).join('')}</div>
          <div class="sec">${sec}</div>${when}${extra}`;
      },
      footer: (!ex || ex.status === 'draft') ? `<button type="button" data-act="mealSaveDraft">שמירה והשלמה אחר כך</button>${o.seq ? '<button type="button" data-act="seqAll">זה כל מה שאני זוכר</button><button type="button" class="ghost" data-act="seqNext">דילוג לבא</button>' : ''}` : '',
      onSave(){
        M.sync();
        if (!draft.mode) { UI.toast('יש לבחור אופן דיווח.'); return false; }
        if (draft.mode === 'recent') draft.mode = draft.rows.some(r => r.name) ? 'items' : 'quick';
        const rows = draft.rows.filter(r => r.name);
        if (!draft.date) { UI.toast('יש לבחור תאריך.'); return false; }
        ['text','served','eaten','portion','note'].forEach(k => { if (draft[k] == null) draft[k] = ''; });
        const empty = (draft.mode === 'quick' && !draft.text.trim()) || (draft.mode === 'items' && !rows.length) || (draft.mode === 'hall' && !draft.served.trim() && !draft.eaten.trim()) || (draft.mode === 'bought' && !(draft.dish || '').trim() && !(draft.place || '').trim());
        if (empty) { UI.toast('כדי לשמור, יש לכתוב לפחות תיאור קצר של מה שנאכל.'); const f = M.form.querySelector('.sec textarea, .sec input'); if (f) f.focus(); return false; }
        const m = U.clone(draft); delete m.rows; delete m.saveTpl; delete m.tplName;
        m.items = draft.mode === 'items' ? Food.buildItems(rows) : [];
        if (draft.mode !== 'items') { m.title = ''; delete m.recipeId; delete m.shopItems; }
        if (draft.mode === 'bought') m.text = [draft.dish, draft.place ? 'ב' + draft.place : ''].filter(Boolean).join(' ');
        if (m.date > U.today() && (m.status === 'done' || m.status === 'partial') && !ex) m.status = 'planned';
        m.dayMode = S.dayMode(m.date); m.updatedAt = Date.now(); if (ex) m.editedAt = Date.now();
        if (ex && ex.status === 'draft' && m.status === 'draft' && !M.asDraft) m.status = 'done';
        if (M.asDraft) m.status = 'draft';
        if (M.allKnown) { m.status = 'done'; m.incompleteKnown = true; }
        S.upsert('meals', m); S.db.resume = null; S.save();
        if (ex && ex.date !== m.date) S.log('ארוחה הועברה מ' + U.fmt(ex.date) + ' ל' + U.fmt(m.date), {coll:'meals', id:m.id});
        let tplId = null;
        if (draft.saveTpl) { const t = Food.tplFromMeal(m, draft.tplName || (L.meal[m.mealType] + ' שלי')); tplId = t.id; }
        Fun.did('log');
        UI.toast(Food.savedMsg(m) + (tplId ? ' התבנית נשמרה.' : ''), {
          undo(){ if (prev) S.upsert('meals', prev); else S.remove('meals', m.id); if (tplId) S.remove('templates', tplId); },
          edit(){ Food.openMeal({id:m.id}); }
        });
        if (o.seq) setTimeout(() => Complete.next(m.id), 0);
      }
    });
    M.onInput = () => { if (ex && ex.status !== 'draft') return; try { M.sync(); if (draft.text || draft.served || draft.eaten || draft.rows.some(r => r.name) || draft.dish) { S.db.resume = {kind:'meal', at:Date.now(), draft:U.clone(draft)}; S.save(); } } catch(e){} };
    return M;
  },
  offerHtml(offer, eaten){ if (!offer.length) return ''; const e = U.norm(eaten || '');
    return `<div class="hint">מה לקחת מההיצע? לחיצה מוסיפה ל„מה אכלתי בפועל”:</div><div class="row">${offer.map(x => `<button type="button" class="sm" aria-pressed="${e.includes(U.norm(x))}" data-act="hallTake" data-v="${U.esc(x)}">${U.esc(x)}</button>`).join('')}</div>`; },
  tplFromMeal(m, name){
    return S.upsert('templates', {id:U.uid(), name, mealType:m.mealType, mode:m.mode, text:m.text || '', served:m.served || '', eaten:m.eaten || '', portion:m.portion || '',
      items:(m.items || []).map(i => ({name:i.name, qty:i.qty, unit:i.unit})), archived:false});
  },
  applyPick(src, isTpl){
    const M = UI.cur, d = M.draft; M.sync();
    d.mode = src.mode || 'quick'; d.text = src.text || ''; d.served = src.served || ''; d.eaten = src.eaten || ''; d.portion = src.portion || '';
    d.title = isTpl ? src.name : (src.title || '');
    d.rows = (src.items || []).map(i => ({name:i.name, qty:i.qty, unit:i.unit}));
    if (!d.rows.length) d.rows.push({name:'', qty:null, unit:'יחידה'});
    M.refresh();
  },
  DEPT: {'ירקות':'🥬 ירקות ופירות','פירות':'🥬 ירקות ופירות','חלב וביצים':'🧊 מקרר','בשר ודגים':'🧊 מקרר','לחם ודגנים':'🥖 לחם ויבשים','קטניות':'🥖 לחם ויבשים','ממרחים ושומנים':'🥖 לחם ויבשים','שתייה':'🥤 שתייה','מרקים ותבשילים':'🍲 מוכן','אחר':'📦 אחר'},
  byDept(lines){ const g = {}; lines.forEach(l => { const f = Food.find(l.name), d = Food.DEPT[f ? f.category : 'אחר'] || '📦 אחר'; (g[d] = g[d] || []).push(l); });
    const out = []; Object.keys(g).sort().forEach(d => g[d].forEach((l, i) => out.push(Object.assign({}, l, {deptHead: i === 0 ? d : ''})))); return out; },
  shopping(ws){
    const we = U.addDays(ws, 6), meals = S.db.meals.filter(m => m.status === 'planned' && m.date >= ws && m.date <= we);
    const groups = {}, noItems = []; let cost = 0, costKnown = false;
    meals.forEach(m => {
      const src = (m.shopItems && m.shopItems.length) ? m.shopItems : (m.items || []);
      if (!src.length) noItems.push(m);
      if (m.cost != null) { cost += m.cost; costKnown = true; }
      src.forEach(i => { const k = U.norm(i.name); (groups[k] = groups[k] || {name:i.name, e:[]}).e.push({qty:i.qty, unit:i.unit}); });
    });
    const lines = [];
    Object.keys(groups).sort().forEach(k => {
      const g = groups[k], food = Food.find(g.name), byUnit = {}; let unknown = 0;
      g.e.forEach(e => { if (e.qty == null) unknown++; else byUnit[e.unit] = (byUnit[e.unit] || 0) + e.qty; });
      const units = Object.keys(byUnit);
      if (units.length > 1 && units.every(u => Food.grams(food, 1, u) != null)) {
        lines.push({key:k + '|גרם', name:g.name, text: Math.round(units.reduce((s, u) => s + Food.grams(food, byUnit[u], u), 0)) + ' גרם', note:'אוחד לפי המרה שהוגדרה במאגר'});
      } else units.forEach(u => lines.push({key:k + '|' + u, name:g.name, text: U.r1(byUnit[u]) + ' ' + u, note: units.length > 1 ? 'יחידות שונות, אין המרה מוגדרת' : ''}));
      if (unknown) lines.push({key:k + '|?', name:g.name, text:null, note:''});
    });
    return {lines, noItems, cost: costKnown ? U.r1(cost) : null, count: meals.length};
  }
};

/* ---------- פעולות ---------- */
Act.mealForm = d => Food.openMeal({id:d.id, date:d.date, mealType:d.type, status:d.status, mode:d.mode, retro:d.retro === '1', resume:d.resume === '1'});
Act.mealMode = d => { const M = UI.cur; M.sync(); M.draft.mode = d.m; M.refresh(); const f = M.form.querySelector('.sec textarea, .sec input:not([type=checkbox])'); if (f) f.focus(); };
Act.mealSaveDraft = () => { const M = UI.cur; M.asDraft = true; UI.submit(); if (UI.cur === M) M.asDraft = false; };
Act.mealParse = () => { const M = UI.cur; M.sync(); const rows = Food.parse(M.draft.text); if (!rows.length) { UI.toast('לא נמצאו רכיבים בטקסט.'); return; }
  M.draft.rows = rows.map(r => ({name:r.name, qty:r.qty, unit:r.unit})); M.draft.mode = 'items'; M.refresh();
  UI.toast('הטקסט פורק ל־' + rows.length + ' רכיבים. כדאי לבדוק ולאשר בשמירה.' + (rows.some(r => !r.known) ? ' רכיבים שאינם במאגר יסומנו „לא ידוע”.' : '')); };
Act.mealDateChg = (d, el) => { const M = UI.cur; M.sync(); M.refresh(); };
Act.hallOffer = (d, el) => { const box = document.getElementById('hall-offer'); if (box) box.innerHTML = Food.offerHtml(el.value.split(/[,،]/).map(x => x.trim()).filter(Boolean), UI.cur.form.elements.eaten.value); };
Act.hallTake = d => { const f = UI.cur.form, e = f.elements.eaten, has = U.norm(e.value).includes(U.norm(d.v));
  e.value = has ? e.value.split(/[,،]/).map(x => x.trim()).filter(x => U.norm(x) !== U.norm(d.v)).join(', ') : (e.value.trim() ? e.value.trim() + ', ' : '') + d.v;
  Act.hallOffer({}, f.elements.served); };
Act.mealPick = d => Food.applyPick(S.get('meals', d.id), false);
Act.mealPickTpl = d => Food.applyPick(S.get('templates', d.id), true);
Act.mealCopy = (d, el) => { if (el.value) Food.applyPick(S.get('meals', el.value), false); };
Act.rowAdd = () => { const M = UI.cur; M.sync(); M.draft.rows.push({name:'', qty:null, unit:'יחידה'}); M.refresh(); const ins = M.form.querySelectorAll('.irow input[list]'); if (ins.length) ins[ins.length - 1].focus(); };
Act.rowDel = d => { const M = UI.cur; M.sync(); M.draft.rows.splice(+d.i, 1); M.refresh(); };
Act.rowFood = (d, el) => { const f = Food.find(el.value), form = UI.cur.form; if (f) { const q = form.elements[d.pfx + '_qty_' + d.i]; if (!q.value) { const lq = Food.lastQty(f.name); if (lq) { q.value = lq.qty; if (document.activeElement === q) q.select(); else q.addEventListener('focus', () => q.select(), {once:true}); setTimeout(() => { if (document.activeElement === q) q.select(); }, 0); form.elements[d.pfx + '_unit_' + d.i].value = lq.unit; q.title = 'הכמות מהפעם הקודמת — אפשר לשנות או למחוק'; UI.toast('הוצעה הכמות מהפעם הקודמת: ' + lq.qty + ' ' + lq.unit + '. אפשר לשנות או למחוק.'); } else form.elements[d.pfx + '_unit_' + d.i].value = f.unit; } } };
Act.mealStatusRaw = d => { const m = S.get('meals', d.id), prev = m.status; m.status = d.st; S.save(); App.render(); UI.toast('המצב עודכן: ' + L.status[d.st], {undo(){ m.status = prev; S.save(); }}); };
Act.mealStatus = d => {
  const m = S.get('meals', d.id);
  if (m.status === 'planned' && d.st === 'done') return UI.modal({title:'אכלתי את המתוכנן', saveLabel:'אישור — אכלתי את זה', body:`<p>${L.meal[m.mealType]} · ${U.fmtLong(m.date)}</p><p><strong>${U.esc(Food.title(m))}</strong></p>${m.items && m.items.length ? Food.itemsTable(m.items) : ''}<p class="hint">הארוחה תסומן כבוצעה עם הפרטים שתוכננו. אפשר לערוך אחר כך.</p>`,
    onSave(){ const prev = U.clone(m); m.status = 'done'; m.time = m.time || ''; S.save(); Fun.did('log'); UI.toast(Food.savedMsg(m), {undo(){ S.upsert('meals', prev); }, edit(){ Food.openMeal({id:m.id}); }}); }});
  if (m.status === 'planned' && d.st === 'partial' && m.items && m.items.length > 1) return UI.modal({title:'אכלתי חלק', saveLabel:'שמירה',
    body:`<p class="sub">סמנו מה נאכל. הרכיבים שלא סומנו יישארו בתכנון המקורי.</p>${m.items.map((it, i) => `<label class="chk"><input type="checkbox" name="ate" value="${i}" checked> ${U.esc(it.name)} — ${Food.qtyText(it)}</label>`).join('')}`,
    onSave(f){ const ate = UI.multi(f, 'ate').map(Number); if (!ate.length) { UI.toast('יש לסמן רכיב אחד לפחות.'); return false; }
      const prev = U.clone(m), eaten = U.clone(m); eaten.id = U.uid(); eaten.status = 'partial'; eaten.items = m.items.filter((x, i) => ate.includes(i)); delete eaten.shopItems; eaten.createdAt = Date.now();
      const rest = m.items.filter((x, i) => !ate.includes(i));
      if (rest.length) { m.items = rest; S.upsert('meals', eaten); } else { Object.assign(m, eaten, {id:m.id}); S.save(); }
      UI.toast('נשמר מה שנאכל' + (rest.length ? '; ' + rest.length + ' רכיבים נשארו בתכנון.' : '.'), {undo(){ S.upsert('meals', prev); if (rest.length) S.remove('meals', eaten.id); }}); }});
  Act.mealStatusRaw(d);
};
Act.mealMoveDay = d => { const m = S.get('meals', d.id), prev = U.clone(m); m.date = U.addDays(m.date, +d.n); S.save(); S.log('ארוחה הועברה ל' + U.fmt(m.date), {coll:'meals', id:m.id}); App.render(); UI.toast('הרישום הועבר ל' + U.fmtLong(m.date) + '.', {undo(){ S.upsert('meals', prev); }}); };
Act.mealLeftover = d => { const m = S.get('meals', d.id), n = Week.cloneMeal(m, U.addDays(m.date, 1)); n.title = 'שאריות: ' + Food.title(m); n.leftoverOf = m.id; if (n.items && n.items.length) n.items = Food.buildItems(n.items.map(i => ({name:i.name, qty:null, unit:i.unit}))); delete n.shopItems; delete n.cost; S.upsert('meals', n); App.render(); UI.toast('השאריות נוספו לתכנון של ' + U.fmtLong(n.date) + '.', {undo(){ S.remove('meals', n.id); }}); };
Act.mealDel = d => { const m = S.get('meals', d.id); UI.confirm('למחוק את הרישום „' + U.esc(Food.title(m)) + '”?', () => { S.trash('meals', d.id); UI.toast('הרישום הועבר לסל המחזור.', {undo(){ S.upsert('meals', m); S.db.trash = S.db.trash.filter(t => t.item.id !== m.id); S.save(); }}); }, {yes:'מחיקה', danger:true}); };
Act.mealTpl = d => {
  const m = S.get('meals', d.id);
  UI.modal({title:'שמירת הארוחה כתבנית', body:`<label for="tn">שם התבנית</label><input id="tn" name="name" value="${U.esc(m.title || L.meal[m.mealType] + ' שלי')}"><p class="hint">התבנית תכלול: ${U.esc(Food.title(m))}</p>`,
    onSave(f){ const n = UI.val(f, 'name'); if (!n) { UI.toast('יש לתת שם לתבנית.'); return false; } Food.tplFromMeal(m, n); UI.toast('התבנית „' + n + '” נשמרה. אפשר למצוא אותה ב„אוכל ← תבניות”.'); }});
};
Act.quickLog = d => {
  const src = d.tpl ? S.get('templates', d.tpl) : S.get('meals', d.id); let m;
  if (d.tpl) m = Food.fromTemplate(src, U.today(), 'done', Food.guessType());
  else m = {id:U.uid(), date:U.today(), mealType:Food.guessType(), status:'done', mode:src.mode, text:src.text || '', title:src.title || '', served:src.served || '', eaten:src.eaten || '', portion:src.portion || '',
    items: Food.buildItems((src.items || []).map(i => ({name:i.name, qty:i.qty, unit:i.unit}))), createdAt:Date.now()};
  m.time = U.nowTime(); S.upsert('meals', m); App.render();
  UI.toast('נרשם: ' + Food.title(m).slice(0, 40), {undo(){ S.remove('meals', m.id); }, edit(){ Food.openMeal({id:m.id}); }});
};
Act.tplAdd = d => {
  const t = S.get('templates', d.id);
  UI.modal({title:'הוספת „' + t.name + '” ליום', saveLabel:'הוספה',
    body:`<label for="td">תאריך</label><input id="td" type="date" name="date" value="${U.addDays(U.today(), 1)}"><label for="tt">ארוחה</label><select id="tt" name="type">${opt(Object.keys(L.meal), t.mealType, L.meal)}</select>
      <label for="ts">מצב</label><select id="ts" name="status">${opt(['planned','done'], 'planned', L.status)}</select>`,
    onSave(f){ const date = UI.val(f, 'date'); if (!date) return false; const m = Food.fromTemplate(t, date, UI.val(f, 'status'), UI.val(f, 'type')); S.upsert('meals', m);
      UI.toast('התבנית נוספה ל' + U.fmtLong(date) + '.', {undo(){ S.remove('meals', m.id); }}); }});
};
Act.tplForm = d => {
  const ex = d.id ? S.get('templates', d.id) : null;
  const draft = ex ? U.clone(ex) : {id:U.uid(), name:'', mealType:'breakfast', mode:'items', text:'', items:[], archived:false};
  if (d.copy) { draft.id = U.uid(); draft.name += ' (העתק)'; }
  draft.rows = (draft.items || []).map(i => ({name:i.name, qty:i.qty, unit:i.unit})); if (!draft.rows.length) draft.rows.push({name:'', qty:null, unit:'יחידה'});
  const M = UI.modal({title: ex && !d.copy ? 'עריכת תבנית ארוחה' : 'תבנית ארוחה חדשה', draft,
    sync(){ const f = M.form; draft.name = UI.val(f, 'name'); draft.mealType = UI.val(f, 'mealType'); draft.text = f.elements.text.value; Food.rowsRead(f, draft.rows, 'it'); },
    body: () => `${Food.datalist()}<label for="tn">שם התבנית</label><input id="tn" name="name" value="${U.esc(draft.name)}"><label for="tm">ארוחה</label><select id="tm" name="mealType">${opt(Object.keys(L.meal), draft.mealType, L.meal)}</select>
      <label for="tx">תיאור חופשי <span class="hint">(אם אין רכיבים)</span></label><textarea id="tx" name="text" rows="2">${U.esc(draft.text || '')}</textarea><h3>רכיבים</h3>${Food.rowsHtml(draft.rows, 'it')}`,
    onSave(){ M.sync(); if (!draft.name) { UI.toast('יש לתת שם לתבנית.'); return false; } const rows = draft.rows.filter(r => r.name);
      if (!rows.length && !draft.text.trim() && !draft.served) { UI.toast('יש להוסיף רכיב או תיאור.'); return false; }
      const t = U.clone(draft); delete t.rows; t.items = rows; t.mode = rows.length ? 'items' : (t.mode === 'hall' ? 'hall' : 'quick'); S.upsert('templates', t); UI.toast('התבנית נשמרה.'); }});
};
Act.archive = d => { const x = S.get(d.coll, d.id); x.archived = !x.archived; S.save(); App.render(); UI.toast(x.archived ? 'הפריט הוצא משימוש. רישומי העבר לא השתנו.' : 'הפריט הוחזר לשימוש.', {undo(){ x.archived = !x.archived; S.save(); }}); };
Act.foodFav = d => { const f = S.get('foods', d.id); f.favorite = !f.favorite; S.save(); App.render(); };
Act.foodForm = d => {
  const ex = d.id ? S.get('foods', d.id) : null;
  const f0 = ex ? U.clone(ex) : {id:U.uid(), name:'', aliases:[], category:'אחר', baseQty:1, unit:'יחידה', kcal:null, protein:null, carbs:null, fat:null, conv:{}, kosher:'פרווה', source:'label', favorite:false, archived:false, price:null};
  if (d.copy) { f0.id = U.uid(); f0.name += ' (העתק)'; }
  const v = x => x == null ? '' : x;
  UI.modal({title: ex && !d.copy ? 'עריכת מאכל' : 'מאכל חדש',
    body:`<label for="fn">שם המאכל</label><input id="fn" name="name" value="${U.esc(f0.name)}">
      <label for="fa">שמות חלופיים <span class="hint">(מופרדים בפסיק)</span></label><input id="fa" name="aliases" value="${U.esc((f0.aliases || []).join(', '))}">
      <div class="grid g2"><div><label for="fc">קטגוריה</label><select id="fc" name="category">${opt(L.cats, f0.category)}</select></div><div><label for="fk">סיווג כשרות</label><select id="fk" name="kosher">${opt(L.kosher, f0.kosher)}</select></div></div>
      <fieldset><legend>גודל מנה וערכים תזונתיים</legend><div class="hint">אפשר להעתיק מתווית המוצר. שדה ריק יוצג „לא ידוע”.</div>
      <div class="grid g2"><div><label for="fq">גודל המנה</label><input id="fq" name="baseQty" inputmode="decimal" value="${v(f0.baseQty)}"></div><div><label for="fu">יחידה</label><select id="fu" name="unit">${opt(L.units, f0.unit)}</select></div>
      <div><label for="f1">קלוריות למנה</label><input id="f1" name="kcal" inputmode="decimal" value="${v(f0.kcal)}"></div><div><label for="f2">חלבון (גרם)</label><input id="f2" name="protein" inputmode="decimal" value="${v(f0.protein)}"></div>
      <div><label for="f3">פחמימות (גרם)</label><input id="f3" name="carbs" inputmode="decimal" value="${v(f0.carbs)}"></div><div><label for="f4">שומן (גרם)</label><input id="f4" name="fat" inputmode="decimal" value="${v(f0.fat)}"></div></div>
      <label for="fs">מקור הנתונים</label><select id="fs" name="source">${opt(['label','local','estimate'], f0.source === 'unknown' ? 'estimate' : f0.source, L.source)}</select></fieldset>
      <label for="fv">המרות לגרמים <span class="hint">(לא חובה, לדוגמה: כוס=240, כף=15)</span></label><input id="fv" name="conv" value="${U.esc(Object.keys(f0.conv || {}).map(k => k + '=' + f0.conv[k]).join(', '))}">
      <label for="fp">מחיר משוער ליחידת מנה, בש״ח <span class="hint">(לא חובה)</span></label><input id="fp" name="price" inputmode="decimal" value="${v(f0.price)}">
      ${ex && !d.copy ? '<p class="info">שינוי הערכים ישפיע על רישומים חדשים בלבד. ארוחות שכבר נרשמו ימשיכו להציג את הערכים שהיו בזמן הרישום.</p>' : ''}`,
    onSave(f){
      const name = UI.val(f, 'name'); if (!name) { UI.toast('יש להזין שם למאכל.'); return false; }
      const dup = S.db.foods.find(x => x.id !== f0.id && !x.archived && U.norm(x.name) === U.norm(name)); if (dup) { UI.toast('כבר קיים במאגר מאכל בשם זה.'); return false; }
      const conv = {}; UI.val(f, 'conv').split(',').forEach(p => { const a = p.split('='); const n = U.num(a[1]); if (a[0] && a[0].trim() && n) conv[a[0].trim()] = n; });
      Object.assign(f0, {name, aliases:UI.val(f, 'aliases').split(',').map(s => s.trim()).filter(Boolean), category:UI.val(f, 'category'), kosher:UI.val(f, 'kosher'), baseQty:U.num(UI.val(f, 'baseQty')) || 1, unit:UI.val(f, 'unit'),
        kcal:U.num(UI.val(f, 'kcal')), protein:U.num(UI.val(f, 'protein')), carbs:U.num(UI.val(f, 'carbs')), fat:U.num(UI.val(f, 'fat')), source:UI.val(f, 'source'), conv, price:U.num(UI.val(f, 'price'))});
      if (f0.kcal == null) f0.source = 'unknown';
      S.upsert('foods', f0); UI.toast('המאכל נשמר במאגר.');
    }});
};
Act.foodSearch = (d, el) => { Food.ui.q = el.value; document.getElementById('food-list').innerHTML = Food.libList(); };
Act.foodFilter = (d, el) => { Food.ui[d.k] = el.type === 'checkbox' ? el.checked : el.value; document.getElementById('food-list').innerHTML = Food.libList(); };
Food.libList = () => {
  const u = Food.ui, q = U.norm(u.q), cal = S.p().showCalories;
  const recentIds = {}; S.db.meals.slice(-30).forEach(m => (m.items || []).forEach(i => { if (i.foodId) recentIds[i.foodId] = 1; }));
  let list = S.db.foods.filter(f => (u.arch || !f.archived) && (!u.cat || f.category === u.cat) && (!u.fav || f.favorite) && (!u.recent || recentIds[f.id]) && (!q || U.norm(f.name).includes(q) || (f.aliases || []).some(a => U.norm(a).includes(q))));
  list.sort((a, b) => (b.favorite - a.favorite) || a.name.localeCompare(b.name, 'he'));
  if (!list.length) return '<p class="sub">לא נמצאו מאכלים מתאימים. אפשר להוסיף מאכל חדש.</p>';
  return list.map(f => `<div class="item"><div class="row between"><div class="grow"><div class="t">${f.favorite ? '★ ' : ''}${U.esc(f.name)}${f.archived ? ' <span class="tag">לא בשימוש</span>' : ''}</div>
    <div class="m"><span class="tag">${U.esc(f.category)}</span><span class="tag">${U.esc(f.kosher || '')}</span>${(f.aliases || []).length ? 'נקרא גם: ' + U.esc(f.aliases.join(', ')) + ' · ' : ''}
    מנה: ${U.esc(f.baseQty + ' ' + f.unit)}${cal ? ' · ' + (f.kcal == null ? 'קלוריות: ' + unk : f.kcal + ' קק״ל') : ''} · מקור: ${L.source[f.source] || ''}</div></div>
    <div class="row"><button class="sm ghost" data-act="foodFav" data-id="${f.id}" aria-pressed="${!!f.favorite}">${f.favorite ? '★ מועדף' : '☆ למועדפים'}</button><button class="sm ghost" data-act="foodForm" data-id="${f.id}">עריכה</button><button class="sm ghost" data-act="foodForm" data-id="${f.id}" data-copy="1">שכפול</button>
    <button class="sm ghost" data-act="archive" data-coll="foods" data-id="${f.id}">${f.archived ? 'החזרה לשימוש' : 'הוצאה משימוש'}</button></div></div></div>`).join('');
};
Act.recipeForm = d => {
  const ex = d.id ? S.get('recipes', d.id) : null;
  const draft = ex ? U.clone(ex) : {id:U.uid(), name:'', servings:4, prepMinutes:null, cost:null, tags:['פרווה'], mealType:'lunch', ingredients:[], instructions:'', archived:false};
  if (d.copy) { draft.id = U.uid(); draft.name += ' (העתק)'; }
  draft.rows = U.clone(draft.ingredients); if (!draft.rows.length) draft.rows.push({name:'', qty:null, unit:'יחידה'});
  const TAGS = ['פרווה','חלבי','בשרי','מהיר','שבת'];
  const M = UI.modal({title: ex && !d.copy ? 'עריכת מתכון' : 'מתכון חדש', draft,
    sync(){ const f = M.form; draft.name = UI.val(f, 'name'); draft.servings = U.num(UI.val(f, 'servings')); draft.prepMinutes = U.num(UI.val(f, 'prep')); draft.cost = U.num(UI.val(f, 'cost')); draft.mealType = UI.val(f, 'mealType'); draft.tags = UI.multi(f, 'tag'); draft.instructions = f.elements.instructions.value; Food.rowsRead(f, draft.rows, 'it'); },
    body: () => `${Food.datalist()}<label for="rn">שם המתכון</label><input id="rn" name="name" value="${U.esc(draft.name)}">
      <div class="grid g2"><div><label for="rs">מספר מנות</label><input id="rs" name="servings" inputmode="decimal" value="${draft.servings == null ? '' : draft.servings}"></div><div><label for="rp">זמן הכנה (דקות)</label><input id="rp" name="prep" inputmode="numeric" value="${draft.prepMinutes == null ? '' : draft.prepMinutes}"></div>
      <div><label for="rc">עלות משוערת (ש״ח)</label><input id="rc" name="cost" inputmode="decimal" value="${draft.cost == null ? '' : draft.cost}"></div><div><label for="rm">מתאים לארוחה</label><select id="rm" name="mealType">${opt(Object.keys(L.meal), draft.mealType, L.meal)}</select></div></div>
      <fieldset><legend>תגיות</legend><div class="row">${TAGS.map(t => `<label class="chk"><input type="checkbox" name="tag" value="${t}"${draft.tags.includes(t) ? ' checked' : ''}> ${t}</label>`).join('')}</div></fieldset>
      <h3>רכיבים (לכל המתכון)</h3>${Food.rowsHtml(draft.rows, 'it')}
      <label for="ri">אופן ההכנה</label><textarea id="ri" name="instructions" rows="3">${U.esc(draft.instructions || '')}</textarea>`,
    onSave(){ M.sync(); if (!draft.name) { UI.toast('יש לתת שם למתכון.'); return false; } if (!draft.servings || draft.servings <= 0) { UI.toast('יש להזין מספר מנות.'); return false; }
      const rows = draft.rows.filter(r => r.name); if (!rows.length) { UI.toast('יש להוסיף רכיב אחד לפחות.'); return false; }
      const r = U.clone(draft); delete r.rows; r.ingredients = rows.map(x => { const f = Food.find(x.name); return {name: f ? f.name : x.name, qty:x.qty, unit:x.unit}; }); S.upsert('recipes', r); UI.toast('המתכון נשמר.'); }});
};
Act.recipePlan = d => {
  const r = S.get('recipes', d.id);
  UI.modal({title:'הוספת „' + r.name + '” לתכנון', saveLabel:'הוספה לתכנון',
    body:`<div class="grid g2"><div><label for="pd">תאריך</label><input id="pd" type="date" name="date" value="${d.date || U.addDays(U.today(), 1)}"></div><div><label for="pt">ארוחה</label><select id="pt" name="type">${opt(Object.keys(L.meal), r.mealType || 'lunch', L.meal)}</select></div>
      <div><label for="pc">כמה מנות להכין <span class="hint">(לרשימת הקניות)</span></label><input id="pc" name="cook" inputmode="decimal" value="${r.servings}"></div><div><label for="pe">כמה מנות אוכל בארוחה</label><input id="pe" name="eat" inputmode="decimal" value="1"></div></div>
      <p class="hint">המתכון מיועד ל־${r.servings} מנות. רשימת הקניות תחושב לפי מספר המנות להכנה.</p>`,
    onSave(f){ const date = UI.val(f, 'date'), cook = U.num(UI.val(f, 'cook')), eat = U.num(UI.val(f, 'eat')); if (!date || !cook || !eat) { UI.toast('יש למלא תאריך ומספר מנות.'); return false; }
      const m = Food.fromRecipe(r, date, UI.val(f, 'type'), eat, cook); S.upsert('meals', m); UI.toast('המתכון נוסף לתכנון של ' + U.fmtLong(date) + '.', {undo(){ S.remove('meals', m.id); }}); }});
};
Act.shopHave = (d, el) => { const k = Food.ui.shopWeek + '|' + d.k; if (el.checked) S.db.shopHave[k] = 1; else delete S.db.shopHave[k]; S.save(); App.render(); };
Act.shopWeek = d => { Food.ui.shopWeek = U.addDays(Food.ui.shopWeek, +d.n); App.render(); };
Act.fridge = (d, el) => { if (el.checked) S.db.fridge[d.k] = 1; else delete S.db.fridge[d.k]; S.save(); App.render(); };
Act.diaryDay = d => { Food.ui.date = d.n === '0' ? U.today() : U.addDays(Food.ui.date, +d.n); App.render(); };
Act.diaryDate = (d, el) => { if (el.value) { Food.ui.date = el.value; App.render(); } };
Act.printPage = () => window.print();

/* ---------- מסכים ---------- */
const Views = {};
Views.food = sub => {
  sub = sub || 'diary'; const u = Food.ui; if (!u.date) u.date = U.today(); if (!u.shopWeek) u.shopWeek = U.weekStart(U.today());
  const tabs = UI.tabs('food', sub, [['diary','יומן אוכל'],['week','לוח שבועי'],['templates','תבניות ארוחה'],['recipes','מתכונים'],['lib','מאגר מאכלים'],['basket','🛒 סל לסופר'],['shop','רשימת קניות מהתכנון'],['fridge','מה יש לי במקרר?']]);
  let h = `<h1>🥗 אוכל</h1>${tabs}`;
  if (sub === 'week') return h + Week.view();
  if (sub === 'basket') return h + Views.basket();
  if (sub === 'diary') {
    const ms = S.db.meals.filter(m => m.date === u.date).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    h += `<div class="card"><div class="row between"><h2>${U.fmtLong(u.date)}${u.date === U.today() ? ' (היום)' : ''}</h2><div class="row"><button class="sm ghost" data-act="diaryDay" data-n="-1">→ יום קודם</button><button class="sm ghost" data-act="diaryDay" data-n="0">היום</button><button class="sm ghost" data-act="diaryDay" data-n="1">יום הבא ←</button>
      <input type="date" aria-label="מעבר לתאריך" value="${u.date}" data-chg="diaryDate" style="width:auto"></div></div>
      <p class="sub">מצב היום: ${L.mode[S.dayMode(u.date)]}</p>${Food.daySummary(u.date)}
      ${ms.map(Food.mealRow).join('') || ''}
      <div class="row" style="margin-top:10px"><button class="pri" data-act="mealForm" data-date="${u.date}"${u.date < U.today() ? ' data-retro="1"' : ''}${u.date > U.today() ? ' data-status="planned"' : ''}>+ ${u.date > U.today() ? 'תכנון ארוחה' : 'רישום ארוחה'}</button></div></div>`;
  } else if (sub === 'templates') {
    const ts = S.db.templates;
    h += `<div class="card"><div class="row between"><h2>תבניות ארוחה</h2><button class="pri" data-act="tplForm">+ תבנית חדשה</button></div><p class="sub">ארוחה שלמה שנשמרה לשימוש חוזר. אפשר להוסיף אותה לכל יום בלחיצה.</p>
      ${ts.map(t => `<div class="item"><div class="row between"><div class="grow"><div class="t">📋 ${U.esc(t.name)}${t.archived ? ' <span class="tag">לא בשימוש</span>' : ''}</div><div class="m">${L.meal[t.mealType]} · ${U.esc(t.mode === 'items' ? t.items.map(i => i.name + (i.qty != null ? ' (' + i.qty + ' ' + i.unit + ')' : '')).join(', ') : (t.text || t.eaten || t.served || ''))}</div></div>
      <div class="row">${t.archived ? '' : `<button class="sm pri" data-act="tplAdd" data-id="${t.id}">הוספה ליום…</button>`}<button class="sm ghost" data-act="tplForm" data-id="${t.id}">עריכה</button><button class="sm ghost" data-act="tplForm" data-id="${t.id}" data-copy="1">שכפול</button><button class="sm ghost" data-act="archive" data-coll="templates" data-id="${t.id}">${t.archived ? 'החזרה לשימוש' : 'הוצאה משימוש'}</button></div></div></div>`).join('') || '<p class="sub">אין עדיין תבניות.</p>'}</div>`;
  } else if (sub === 'recipes') {
    h += `<div class="card"><div class="row between"><h2>מתכונים</h2><button class="pri" data-act="recipeForm">+ מתכון חדש</button></div>
      ${S.db.recipes.map(r => { const t = Food.totals({items:Food.buildItems(Food.recipeRows(r, 1))});
        return `<div class="item"><div class="row between"><div class="grow"><div class="t">🍲 ${U.esc(r.name)}${r.archived ? ' <span class="tag">לא בשימוש</span>' : ''}</div>
        <div class="m">${r.tags.map(x => `<span class="tag">${U.esc(x)}</span>`).join('')}${r.servings} מנות · זמן הכנה: ${r.prepMinutes == null ? unk : r.prepMinutes + ' דק׳'} · עלות משוערת: ${r.cost == null ? unk : r.cost + ' ₪'}${S.p().showCalories ? ' · למנה: ' + (t.kcal == null ? unk : t.kcal + ' קק״ל' + (t.complete ? '' : ' (חלקי)')) : ''}</div>
        <div class="m">רכיבים: ${U.esc(r.ingredients.map(i => i.name + (i.qty != null ? ' ' + i.qty + ' ' + i.unit : '')).join(' · '))}</div></div>
        <div class="row">${r.archived ? '' : `<button class="sm pri" data-act="recipePlan" data-id="${r.id}">הוספה לתכנון</button>`}<button class="sm ghost" data-act="recipePrint" data-id="${r.id}">🖨 כרטיס</button><button class="sm ghost" data-act="recipeForm" data-id="${r.id}">עריכה</button><button class="sm ghost" data-act="recipeForm" data-id="${r.id}" data-copy="1">שכפול</button><button class="sm ghost" data-act="archive" data-coll="recipes" data-id="${r.id}">${r.archived ? 'החזרה לשימוש' : 'הוצאה משימוש'}</button></div></div></div>`; }).join('')}</div>`;
  } else if (sub === 'lib') {
    h += `<div class="card"><div class="row between"><h2>מאגר מאכלים</h2><button class="pri" data-act="foodForm">+ מאכל חדש</button></div>
      <div class="row"><div class="grow"><label for="fq0">חיפוש</label><input id="fq0" type="search" value="${U.esc(u.q)}" placeholder="שם מאכל או שם חלופי" data-inp="foodSearch"></div>
      <div><label for="fc0">קטגוריה</label><select id="fc0" data-chg="foodFilter" data-k="cat"><option value="">הכול</option>${opt(L.cats, u.cat)}</select></div></div>
      <div class="row"><label class="chk"><input type="checkbox" data-chg="foodFilter" data-k="fav"${u.fav ? ' checked' : ''}> מועדפים בלבד</label><label class="chk"><input type="checkbox" data-chg="foodFilter" data-k="recent"${u.recent ? ' checked' : ''}> בשימוש לאחרונה</label><label class="chk"><input type="checkbox" data-chg="foodFilter" data-k="arch"${u.arch ? ' checked' : ''}> להציג גם פריטים שלא בשימוש</label></div>
      <p class="hint">הערכים במאגר המקומי הם ערכים כלליים. לדיוק, אפשר לעדכן לפי תווית המוצר.</p><div id="food-list">${Food.libList()}</div></div>`;
  } else if (sub === 'shop') {
    const sh = Food.shopping(u.shopWeek), b = S.p().budget;
    h += `<div class="card"><div class="row between"><h2>רשימת קניות — שבוע ${U.fmtShort(u.shopWeek)} עד ${U.fmtShort(U.addDays(u.shopWeek, 6))}</h2><div class="row no-print"><button class="sm ghost" data-act="shopWeek" data-n="-7">→ שבוע קודם</button><button class="sm ghost" data-act="shopWeek" data-n="7">שבוע הבא ←</button><button class="sm" data-act="printPage2">הדפסה</button></div></div>
      <p class="sub">הרשימה נבנית מ־${sh.count} ארוחות מתוכננות בשבוע זה. רכיבים זהים מאוחדים.</p>
      ${sh.cost != null ? `<div class="info">עלות משוערת למתכונים המתוכננים: ${sh.cost} ₪${b ? ' · התקציב השבועי שהגדרת: ' + b + ' ₪' : ''}</div>` : ''}
      ${sh.lines.length ? `<div class="tw"><table><thead><tr><th>יש בבית</th><th>רכיב</th><th>כמות</th><th>הערה</th></tr></thead><tbody>${Food.byDept(sh.lines).map(l => { const have = !!S.db.shopHave[u.shopWeek + '|' + l.key];
        return (l.deptHead ? `<tr class="dept"><th colspan="4">${l.deptHead}</th></tr>` : '') + `<tr><td><input type="checkbox" aria-label="כבר יש בבית: ${U.esc(l.name)}" data-chg="shopHave" data-k="${U.esc(l.key)}"${have ? ' checked' : ''}></td><td>${have ? '<s>' + U.esc(l.name) + '</s>' : U.esc(l.name)}</td><td>${l.text == null ? unk : U.esc(l.text)}</td><td>${have ? 'כבר יש בבית' : U.esc(l.note)}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="sub">אין רכיבים לקנייה בשבוע זה. אפשר להוסיף מתכונים או תבניות לתכנון השבועי.</p>'}
      ${sh.noItems.length ? `<h3>ארוחות מתוכננות ללא פירוט רכיבים</h3><ul>${sh.noItems.map(m => `<li>${U.fmtShort(m.date)} · ${L.meal[m.mealType]} · ${U.esc(Food.title(m))}</li>`).join('')}</ul>` : ''}</div>`;
  } else if (sub === 'fridge') {
    const names = {}; S.db.recipes.filter(r => !r.archived).forEach(r => r.ingredients.forEach(i => { names[U.norm(i.name)] = i.name; }));
    const keys = Object.keys(names).sort(), fr = S.db.fridge;
    const res = S.db.recipes.filter(r => !r.archived).map(r => ({r, miss:r.ingredients.filter(i => !fr[U.norm(i.name)]).map(i => i.name)})).sort((a, b) => a.miss.length - b.miss.length);
    h += `<div class="card"><h2>מה יש לי במקרר?</h2><p class="sub">סמנו את הרכיבים שיש בבית, ויוצגו מתכונים מהמאגר המקומי לפי מה שחסר.</p>
      <div class="row">${keys.map(k => `<label class="chk" style="min-width:150px"><input type="checkbox" data-chg="fridge" data-k="${U.esc(k)}"${fr[k] ? ' checked' : ''}> ${U.esc(names[k])}</label>`).join('')}</div></div>
      <div class="card"><h2>מתכונים מתאימים</h2>${res.map(x => `<div class="item"><div class="row between"><div class="grow"><div class="t">${U.esc(x.r.name)}</div><div class="m">${x.miss.length ? '<span class="unk">חסר: ' + U.esc(x.miss.join(', ')) + '</span>' : '<strong>✔ כל הרכיבים בבית</strong>'}</div></div><button class="sm" data-act="recipePlan" data-id="${x.r.id}" data-date="${U.today()}">הוספה לתכנון</button></div></div>`).join('')}</div>`;
  }
  return h;
};
Act.printPage2 = () => { document.getElementById('print-area').innerHTML = document.querySelector('main .card').outerHTML; window.print(); };

Act.recipePrint = d => { const r = S.get('recipes', d.id); Recent.add('recipe', r.id, r.name);
  document.getElementById('print-area').innerHTML = `<h1>${U.esc(r.name)}</h1><p>${r.servings} מנות · זמן הכנה: ${r.prepMinutes == null ? 'לא ידוע' : r.prepMinutes + ' דקות'} · ${r.tags.join(', ')}</p><h2>רכיבים</h2><ul>${r.ingredients.map(i => `<li>${U.esc(i.name)} — ${i.qty == null ? 'כמות לא ידועה' : i.qty + ' ' + i.unit}</li>`).join('')}</ul><h2>אופן ההכנה</h2><p style="white-space:pre-wrap">${U.esc(r.instructions || '')}</p>`;
  window.print(); };
