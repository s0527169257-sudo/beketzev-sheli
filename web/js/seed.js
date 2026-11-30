'use strict';
const Seed = {
  foods(){
    const F = (name, aliases, category, baseQty, unit, kcal, protein, carbs, fat, conv, kosher, source) =>
      ({id:'f_' + U.norm(name).replace(/ /g, '_'), name, aliases, category, baseQty, unit, kcal, protein, carbs, fat, conv: conv || {}, kosher: kosher || 'פרווה', source: source || 'local', favorite:false, archived:false, price:null});
    return [
      F('לחם אחיד', ['לחם','לחם לבן'], 'לחם ודגנים', 1, 'פרוסה', 70, 2.5, 13, 0.8, {'פרוסה':30}),
      F('לחם מלא', ['לחם חיטה מלאה'], 'לחם ודגנים', 1, 'פרוסה', 65, 3, 11, 1, {'פרוסה':30}),
      F('חלה', [], 'לחם ודגנים', 1, 'פרוסה', 110, 3, 20, 2, {'פרוסה':40}),
      F('פיתה', [], 'לחם ודגנים', 1, 'יחידה', 165, 5.5, 33, 1, {'יחידה':60}),
      F('אורז מבושל', ['אורז'], 'לחם ודגנים', 1, 'כוס', 205, 4, 45, 0.5, {'כוס':160}),
      F('פסטה מבושלת', ['פסטה','אטריות'], 'לחם ודגנים', 1, 'כוס', 200, 7, 40, 1, {'כוס':140}),
      F('שיבולת שועל', ['קוואקר'], 'לחם ודגנים', 100, 'גרם', 380, 13, 60, 7, {'כוס':80,'כף':10}),
      F('ביצה', ['ביצה קשה','ביצים'], 'חלב וביצים', 1, 'יחידה', 75, 6.5, 0.5, 5, {'יחידה':55}),
      F('חביתה', ['חביתה מביצה'], 'חלב וביצים', 1, 'יחידה', 95, 6.5, 0.5, 7.5, {}, 'פרווה', 'estimate'),
      F('גבינה לבנה 5%', ['גבינה לבנה','גבינה'], 'חלב וביצים', 100, 'גרם', 95, 9.5, 4, 5, {'כף':20,'כוס':240}, 'חלבי'),
      F('קוטג׳ 5%', ['קוטג','קוטג׳'], 'חלב וביצים', 100, 'גרם', 97, 11, 3, 5, {'כף':20,'כוס':225}, 'חלבי'),
      F('יוגורט טבעי', ['יוגורט'], 'חלב וביצים', 1, 'יחידה', 95, 6, 7, 4.5, {'יחידה':150}, 'חלבי'),
      F('חלב 3%', ['חלב'], 'חלב וביצים', 1, 'כוס', 120, 6.5, 9.5, 6, {'כוס':200}, 'חלבי'),
      F('סלט ירקות', ['סלט'], 'ירקות', 1, 'כוס', 35, 1.5, 7, 0.3, {}),
      F('מלפפון', [], 'ירקות', 1, 'יחידה', 15, 0.7, 3, 0.1, {'יחידה':100}),
      F('עגבנייה', ['עגבניה'], 'ירקות', 1, 'יחידה', 20, 1, 4.5, 0.2, {'יחידה':120}),
      F('גזר', [], 'ירקות', 1, 'יחידה', 30, 0.7, 7, 0.2, {'יחידה':75}),
      F('בצל', [], 'ירקות', 1, 'יחידה', 40, 1, 9, 0.1, {'יחידה':100}),
      F('תפוח אדמה אפוי', ['תפוח אדמה','תפו״א'], 'ירקות', 1, 'יחידה', 130, 3, 30, 0.2, {'יחידה':150}),
      F('תפוח', ['תפוח עץ'], 'פירות', 1, 'יחידה', 80, 0.4, 21, 0.3, {'יחידה':150}),
      F('בננה', [], 'פירות', 1, 'יחידה', 100, 1.2, 26, 0.4, {'יחידה':115}),
      F('חזה עוף', ['עוף'], 'בשר ודגים', 100, 'גרם', 165, 31, 0, 3.6, {}, 'בשרי'),
      F('שניצל', [], 'בשר ודגים', 1, 'יחידה', 250, 20, 14, 12, {}, 'בשרי', 'estimate'),
      F('קציצות בקר', ['קציצות'], 'בשר ודגים', 1, 'יחידה', 120, 9, 4, 8, {}, 'בשרי', 'estimate'),
      F('דג אפוי', ['דג'], 'בשר ודגים', 100, 'גרם', 150, 22, 0, 6.5, {}),
      F('עדשים יבשות', ['עדשים'], 'קטניות', 100, 'גרם', 350, 25, 60, 1, {'כוס':190}),
      F('חומוס (ממרח)', ['חומוס'], 'ממרחים ושומנים', 1, 'כף', 50, 1.5, 3, 3.5, {'כף':20}),
      F('טחינה', [], 'ממרחים ושומנים', 1, 'כף', 90, 2.6, 3, 8, {'כף':15}),
      F('שמן זית', ['שמן'], 'ממרחים ושומנים', 1, 'כף', 120, 0, 0, 13.5, {'כף':14}),
      F('מרק ירקות', ['מרק'], 'מרקים ותבשילים', 1, 'כוס', 80, 2.5, 13, 2, {}, 'פרווה', 'estimate'),
      F('מרק עוף', [], 'מרקים ותבשילים', 1, 'כוס', 90, 7, 6, 4, {}, 'בשרי', 'estimate'),
      F('חמין', ['צ׳ולנט','טשולנט'], 'מרקים ותבשילים', 1, 'מנה', null, null, null, null, {}, 'בשרי', 'unknown'),
      F('מים', [], 'שתייה', 1, 'כוס', 0, 0, 0, 0, {}),
      F('קפה עם חלב', ['קפה'], 'שתייה', 1, 'כוס', 30, 1.5, 2.5, 1.5, {}, 'חלבי', 'estimate')
    ];
  },
  recipes(){
    const I = (name, qty, unit) => ({name, qty, unit});
    return [
      {id:'r_lentil', name:'מרק עדשים', servings:6, prepMinutes:40, cost:18, tags:['פרווה'], mealType:'lunch', ingredients:[I('עדשים יבשות',2,'כוס'), I('גזר',2,'יחידה'), I('בצל',1,'יחידה'), I('שמן זית',1,'כף')], instructions:'לטגן בצל וגזר, להוסיף עדשים ומים, לבשל כ־35 דקות.', archived:false},
      {id:'r_chicken', name:'עוף עם אורז', servings:4, prepMinutes:50, cost:45, tags:['בשרי'], mealType:'dinner', ingredients:[I('חזה עוף',600,'גרם'), I('אורז מבושל',4,'כוס'), I('בצל',1,'יחידה'), I('שמן זית',2,'כף')], instructions:'להשחים בצל ועוף, להגיש עם אורז.', archived:false},
      {id:'r_salad', name:'סלט ירקות עם טחינה', servings:2, prepMinutes:10, cost:8, tags:['פרווה','מהיר'], mealType:'dinner', ingredients:[I('מלפפון',2,'יחידה'), I('עגבנייה',2,'יחידה'), I('טחינה',2,'כף'), I('שמן זית',1,'כף')], instructions:'לחתוך ולערבב.', archived:false},
      {id:'r_oats', name:'דייסת שיבולת שועל', servings:1, prepMinutes:5, cost:4, tags:['חלבי','מהיר'], mealType:'breakfast', ingredients:[I('שיבולת שועל',0.5,'כוס'), I('חלב 3%',1,'כוס'), I('בננה',1,'יחידה')], instructions:'לחמם חלב עם שיבולת שועל, להוסיף בננה.', archived:false}
    ];
  },
  activities(){
    const S = (name, reps, seconds, rest, inShort) => ({name, reps: reps || null, seconds: seconds || null, rest: rest || 0, inShort: !!inShort});
    const A = (id, name, desc, type, place, equipment, minutes, shortMinutes, steps) => ({id, name, desc, type, place, equipment, kind: steps ? 'steps' : 'time', minutes, shortMinutes, steps: steps || [], altId:'', source:'manual', sourceNote:'', archived:false});
    return [
      A('a_walk', 'הליכה', 'הליכה בקצב נוח.', 'walk', 'בחוץ', '', 20, 10),
      A('a_walk_fast', 'הליכה מהירה', 'הליכה בקצב מוגבר.', 'walk', 'בחוץ', '', 30, 15),
      A('a_stairs', 'עלייה במדרגות', 'במקום המעלית, כמה קומות ברגל.', 'daily', 'כל מקום', '', 5, 3),
      A('a_stretch', 'מתיחות בוקר', 'רצף קצר של מתיחות.', 'mobility', 'בית', '', 5, 3, [S('מתיחת צוואר',0,30,10,true), S('סיבובי כתפיים',0,30,10,true), S('מתיחת גב',0,30,10,false), S('מתיחת ירכיים',0,30,0,false)]),
      A('a_strength', 'אימון כוח בסיסי', 'תרגילים עם משקל גוף.', 'strength', 'בית', 'כיסא', 15, 8, [S('קימה וישיבה מכיסא',10,0,45,true), S('שכיבות סמיכה על קיר',8,0,45,true), S('הרמת עקבים',12,0,45,false), S('פלאנק',0,20,0,false)]),
      A('a_seated', 'תרגילים בישיבה על כיסא', 'מתאים גם לזמן הלימוד או העבודה.', 'seated', 'כל מקום', 'כיסא', 6, 3, [S('הרמת ברכיים לסירוגין',10,0,20,true), S('סיבובי כתפיים',0,30,20,true), S('יישור רגל',10,0,0,false)]),
      A('a_water', 'הליכה במים', 'הליכה בבריכה במים רדודים.', 'water', 'בריכה', '', 20, 10),
      A('a_band', 'אימון גומייה', 'תרגילי משיכה עם גומיית התנגדות.', 'strength', 'בית', 'גומיית התנגדות', 12, 6, [S('משיכה לחזה',10,0,40,true), S('פתיחת ידיים',10,0,40,true), S('כפיפת מרפק',10,0,0,false)]),
      A('a_bike', 'רכיבה על אופני כושר', 'רכיבה בקצב קבוע.', 'other', 'בית', 'אופני כושר', 20, 10),
      A('a_rest', 'יום מנוחה', 'שריון זמן ללא אימון.', 'rest', 'כל מקום', '', 0, 0)
    ];
  },
  templates(){
    return [{id:'t_breakfast', name:'ארוחת בוקר קלה', mealType:'breakfast', mode:'items', text:'', items:[{name:'לחם מלא', qty:2, unit:'פרוסה'}, {name:'גבינה לבנה 5%', qty:2, unit:'כף'}, {name:'מלפפון', qty:1, unit:'יחידה'}], archived:false}];
  },
  week(db){ /* השבוע לדוגמה נבנה כבר ב־demo */ },
  demo(db){
    const t = U.today(), mk = (o) => Object.assign({id:U.uid(), demo:true, createdAt:Date.now()}, o);
    const items = (arr) => Food.buildItems(arr.map(a => ({name:a[0], qty:a[1], unit:a[2]})));
    for (let i = 6; i >= 1; i--) {
      const d = U.addDays(t, -i);
      db.meals.push(mk({date:d, mealType:'breakfast', time:'07:30', status:'done', mode:'items', title:'ארוחת בוקר קלה', items:items([['לחם מלא',2,'פרוסה'],['גבינה לבנה 5%',2,'כף'],['מלפפון',1,'יחידה']])}));
      db.meals.push(mk({date:d, mealType:'lunch', time:'13:00', status: i === 3 ? 'partial' : 'done', mode:'hall', served:'מרק, עוף, אורז, סלט', eaten:'עוף, חצי מנת אורז וסלט', portion:'בינונית', items:[]}));
      if (i % 2 === 0) db.meals.push(mk({date:d, mealType:'dinner', time:'19:30', status:'done', mode:'quick', text:'חביתה, שתי פרוסות לחם וסלט', items:[]}));
      const W = (o) => db.workouts.push(mk(Object.assign({date:d, wasPlanned:true, short:false}, o)));
      if (i === 6) W({time:'18:00', activityId:'a_walk', name:'הליכה', type:'walk', status:'done', plannedMinutes:20, doneMinutes:22, effort:4});
      if (i === 5) W({time:'21:00', activityId:'a_strength', name:'אימון כוח בסיסי', type:'strength', status:'skipped', plannedMinutes:15, doneMinutes:0, skipReason:'השעה לא התאימה'});
      if (i === 4) W({time:'18:00', activityId:'a_walk', name:'הליכה', type:'walk', status:'partial', plannedMinutes:20, doneMinutes:10, note:'עצרתי באמצע — התחיל גשם'});
      if (i === 3) W({time:'13:30', activityId:'a_seated', name:'תרגילים בישיבה על כיסא', type:'seated', status:'planned', plannedMinutes:6, doneMinutes:0});
      if (i === 2) W({time:'21:00', activityId:'a_strength', name:'אימון כוח בסיסי', type:'strength', status:'skipped', plannedMinutes:15, doneMinutes:0, skipReason:'השעה לא התאימה'});
      if (i === 1) W({time:'07:00', activityId:'a_stretch', name:'מתיחות בוקר', type:'mobility', status:'done', plannedMinutes:5, doneMinutes:5, effort:2});
      if (i === 4 || i === 3) db.dayModes[d] = i === 4 ? 'busy' : 'yeshiva';
      db.feelings.push(mk({date:d, sleep:6 + (i % 3), energy:2 + (i % 3), hunger:2 + ((i + 1) % 3), note: i === 4 ? 'יום ארוך' : ''}));
      db.habits.forEach((h, k) => { if ((i + k) % 2 === 0) db.habitLog.push(mk({habitId:h.id, date:d, status:'done'})); });
    }
    db.meals.push(Object.assign(Food.fromRecipe(db.recipes.find(r => r.id === 'r_salad'), t, 'dinner', 1, 2), {demo:true}));
    db.meals.push(mk({date:U.addDays(t, -1), mealType:'lunch', time:'', status:'draft', mode:'quick', text:'מרק ולחם בחדר האוכל', items:[], circ:[]}));
    db.ideas = [{id:U.uid(), text:'לנסות להכין מראש ביום חמישי', at:Date.now(), status:'open', demo:true}];
    db.workouts.push(mk({date:t, time:'18:00', activityId:'a_walk', name:'הליכה', type:'walk', status:'planned', plannedMinutes:20, doneMinutes:0, short:false}));
    db.workouts.push(mk({date:U.addDays(t, 2), time:'18:00', activityId:'a_strength', name:'אימון כוח בסיסי', type:'strength', status:'planned', plannedMinutes:15, doneMinutes:0, short:false}));
    [[-21, 82.4], [-14, 82.0], [-7, 81.7]].forEach(m => db.measurements.push(mk({date:U.addDays(t, m[0]), weight:m[1], waist:null, hips:null, chest:null, note:''})));
  }
};
