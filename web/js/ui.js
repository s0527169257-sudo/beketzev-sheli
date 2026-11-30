'use strict';
const Act = {};
const UI = {
  cur: null,
  modal(o){
    const dlg = document.getElementById('dlg'), form = document.getElementById('dlg-form');
    UI.cur = o; o.saving = false;
    o.refresh = () => {
      form.innerHTML = `<div class="dh"><h2>${U.esc(o.title)}</h2><button type="button" class="ghost sm" data-act="closeModal" aria-label="סגירה">✕ סגירה</button></div>
        <div class="db">${typeof o.body === 'function' ? o.body() : o.body}</div>
        <div class="df">${o.onSave ? `<button type="submit" class="pri" id="dlg-save">${U.esc(o.saveLabel || 'שמירה')}</button>` : ''}${o.footer || ''}<button type="button" class="ghost" data-act="closeModal">${o.onSave ? 'ביטול' : 'סגירה'}</button></div>`;
    };
    o.form = form;
    o.refresh();
    if (!dlg.open) dlg.showModal();
    const first = form.querySelector('.db input:not([type=hidden]), .db select, .db textarea, .db button');
    if (first && !o.noFocus) first.focus();
    return o;
  },
  close(){ const dlg = document.getElementById('dlg'); if (dlg.open) dlg.close(); UI.cur = null; },
  submit(){
    const o = UI.cur; if (!o || !o.onSave || o.saving) return;
    o.saving = true;
    const btn = document.getElementById('dlg-save'); if (btn) btn.disabled = true;
    let ok;
    try { ok = o.onSave(o.form); } catch(e){ console.error(e); UI.toast('אירעה שגיאה בשמירה: ' + e.message); ok = false; }
    if (ok === false) { o.saving = false; if (btn) btn.disabled = false; return; }
    if (UI.cur === o) UI.close();
    App.render();
  },
  toast(msg, o){
    o = o || {};
    const t = document.getElementById('toast');
    t.innerHTML = `<div class="tt"><span>${U.esc(msg)}</span>${o.undo ? '<button type="button" id="t-undo">ביטול הפעולה</button>' : ''}${o.edit ? '<button type="button" id="t-edit">תיקון</button>' : ''}<button type="button" id="t-x" aria-label="סגירת ההודעה">✕</button></div>`;
    clearTimeout(UI._tt);
    const hide = () => { t.innerHTML = ''; };
    if (o.undo) document.getElementById('t-undo').onclick = () => { hide(); o.undo(); App.render(); };
    if (o.edit) document.getElementById('t-edit').onclick = () => { hide(); o.edit(); };
    document.getElementById('t-x').onclick = hide;
    UI._tt = setTimeout(hide, o.undo || o.edit ? 12000 : 5000);
  },
  confirm(msg, yes, o){
    o = o || {};
    const c = document.getElementById('cfm');
    document.getElementById('cfm-body').innerHTML = `<p>${msg}</p>${o.type ? `<label for="cfm-in">כדי לאשר, יש להקליד: ${U.esc(o.type)}</label><input id="cfm-in" autocomplete="off">` : ''}
      <div class="row" style="margin-top:14px"><button type="button" id="cfm-y" class="${o.danger ? 'danger' : 'pri'}">${U.esc(o.yes || 'אישור')}</button><button type="button" id="cfm-n" class="ghost">ביטול</button></div>`;
    c.showModal();
    document.getElementById('cfm-n').onclick = () => c.close();
    document.getElementById('cfm-y').onclick = () => {
      if (o.type && document.getElementById('cfm-in').value.trim() !== o.type) { document.getElementById('cfm-in').focus(); return; }
      c.close(); yes(); App.render();
    };
    (o.type ? document.getElementById('cfm-in') : document.getElementById('cfm-n')).focus();
  },
  tabs(base, cur, list){
    return `<nav class="tabs no-print" aria-label="תת־תפריט">${list.map(t => `<a href="#${base}/${t[0]}"${t[0] === cur ? ' aria-current="page"' : ''}>${t[1]}</a>`).join('')}</nav>`;
  },
  val(form, name){ const el = form.elements[name]; return el ? el.value.trim() : ''; },
  checked(form, name){ const el = form.elements[name]; return !!(el && el.checked); },
  multi(form, name){ return Array.from(form.querySelectorAll(`input[name="${name}"]:checked`)).map(x => x.value); }
};
Act.closeModal = () => UI.close();
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = Act[el.dataset.act]; if (!fn) return;
  e.preventDefault(); fn(el.dataset, el, e);
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-chg]'); if (!el) return;
  const fn = Act[el.dataset.chg]; if (fn) fn(el.dataset, el, e);
});
document.addEventListener('input', e => {
  const el = e.target.closest('[data-inp]'); if (!el) return;
  const fn = Act[el.dataset.inp]; if (fn) fn(el.dataset, el, e);
});
(() => { let t; const h = () => { clearTimeout(t); t = setTimeout(() => { if (UI.cur && UI.cur.onInput) UI.cur.onInput(); }, 400); };
  document.getElementById('dlg-form').addEventListener('input', h); document.getElementById('dlg-form').addEventListener('change', h); })();
document.getElementById('dlg-form').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); UI.submit(); } });
document.getElementById('dlg-form').addEventListener('submit', e => { e.preventDefault(); UI.submit(); });
document.getElementById('dlg').addEventListener('close', () => { UI.cur = null; });
