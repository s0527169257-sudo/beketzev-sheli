'use strict';
const S = {
  KEY: 'bekitzbi_sheli_v1',
  db: null,
  blank(){
    return {app:'bekitzbi-sheli', version:2, profile:null, foods:Seed.foods(), recipes:Seed.recipes(), templates:Seed.templates(), activities:Seed.activities(),
      meals:[], workouts:[], habits:[], habitLog:[], measurements:[], feelings:[], dayModes:{}, weekTemplates:[], shopHave:{}, fridge:{}, reminders:[], weeklyNotes:{}, session:null, lastBackup:null,
      resume:null, daySummaries:{}, weekReviews:{}, contacts:[], comments:[], proposals:[], outbox:[], shareLog:[], meetings:[], trash:[], changes:[], tags:[], savedSearches:[], recent:[], pantry:[], commitments:[], planSnapshots:{}, shopStore:{}, achievements:{}, voiceNotes:{}, imports:[]};
  },
  defaultProfile(){
    return {name:'', manage:{meals:true, activity:true, weight:false, habits:true}, mealTimes:{breakfast:'07:30', lunch:'13:00', dinner:'19:30', snack:''}, trainDays:[0,2,4], freeMinutes:20,
      env:'home', kosher:'', budget:null, liked:'', avoid:'', equipment:'', weight:null, goalWeight:null, logMode:'simple', showCalories:true, showWeight:true,
      homeOrder:['meals','activity','habits','tips','feeling'], pinned:['quick','summary','basket'], startView:'today', compact:false, theme:'auto', fontScale:100, reduceMotion:false, animations:true, quietMode:false, feedback:'short', showHunger:true, timerSound:'beep', autoPauseHidden:false, notifyComments:false, privateNotif:true, equipByPlace:{'בית':'','חדר כושר':'','בחוץ':''}, weekGoal:'', challenge:'', quietFrom:'22:00', quietTo:'07:00', shabbatFrom:'16:00', shabbatTo:'20:00', shabbatQuiet:true, created:Date.now()};
  },
  load(){
    let raw = null;
    try { raw = localStorage.getItem(S.KEY); } catch(e){}
    if (raw) { try { S.db = S.migrate(JSON.parse(raw)); return; } catch(e){ try { localStorage.setItem(S.KEY + '_corrupt_' + Date.now(), raw); } catch(e2){} } }
    S.db = S.blank();
  },
  migrate(db){
    const b = S.blank();
    Object.keys(b).forEach(k => { if (db[k] === undefined) db[k] = (k === 'foods' || k === 'recipes' || k === 'templates' || k === 'activities') ? b[k] : b[k]; });
    if (db.profile) db.profile = Object.assign(S.defaultProfile(), db.profile);
    if ((db.version || 1) < 2) { try { localStorage.setItem(S.KEY + '_pre_v2', JSON.stringify(db)); } catch(e){} db.version = 2;
      if (!db.activities.some(a => a.id === 'a_rest')) db.activities.push(Seed.activities().find(a => a.id === 'a_rest')); }
    return db;
  },
  save(){
    ['meals','workouts'].forEach(c => S.db[c].forEach(x => { if (x.status === 'planned') x.wasPlanned = true; }));
    try { localStorage.setItem(S.KEY, JSON.stringify(S.db)); return true; }
    catch(e){ if (window.UI) UI.toast('השמירה נכשלה: אין מספיק מקום אחסון במכשיר. מומלץ לייצא גיבוי.'); return false; }
  },
  get(coll, id){ return S.db[coll].find(x => x.id === id); },
  upsert(coll, obj){ const a = S.db[coll], i = a.findIndex(x => x.id === obj.id); if (i >= 0) a[i] = obj; else a.push(obj); S.save(); return obj; },
  trash(coll, id){ const o = S.remove(coll, id); if (o) { S.db.trash.push({id:U.uid(), coll, item:o, at:Date.now()}); S.save(); } return o; },
  log(text, ref){ S.db.changes.push({id:U.uid(), at:Date.now(), text, ref:ref || null}); if (S.db.changes.length > 300) S.db.changes.splice(0, S.db.changes.length - 300); S.save(); },
  remove(coll, id){ const a = S.db[coll], i = a.findIndex(x => x.id === id); let o = null; if (i >= 0) o = a.splice(i, 1)[0]; S.save(); return o; },
  p(){ return S.db.profile || S.defaultProfile(); },
  dayMode(date){
    if (S.db.dayModes[date]) return S.db.dayModes[date];
    if (U.dow(date) === 6) return 'shabbat';
    const e = S.p().env; return e === 'yeshiva' ? 'yeshiva' : e === 'out' ? 'out' : 'regular';
  },
  validate(o){
    if (!o || typeof o !== 'object') return 'הקובץ אינו קובץ גיבוי של „בקצב שלי”.';
    const d = o.data;
    if (o.app !== 'bekitzbi-sheli' || !d || typeof d !== 'object') return 'הקובץ אינו קובץ גיבוי של „בקצב שלי”.';
    for (const k of ['foods','recipes','templates','activities','meals','workouts','habits','habitLog','measurements','feelings'])
      if (!Array.isArray(d[k])) return 'קובץ הגיבוי חסר או פגום (חסר החלק „' + k + '”).';
    return null;
  }
};
