const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(() => { window.BKS_NOAUTH = true; }); await p.goto('file://' + __dirname + '/../app/index.html');
  for (let i = 0; i < 4; i++) await p.click('[data-act=wizNext],[data-act=wizSkip] >> nth=0');
  await p.click('[data-act=wizFinish]');
  for (const h of ['today','food/diary','food/week','food/templates','food/recipes','food/lib','food/shop','food/fridge','activity/log','activity/week','activity/lib','progress/summary','progress/measures','progress/feeling','progress/weekly','progress/export','settings/personal','settings/home','settings/reminders','settings/data','settings/content','settings/roadmap','quick','daysum','complete','weekly','decisions','decisions/history','ideas','search','assistant','trash','work','work/share','work/meetings','work/log','work/pro']) {
    await p.evaluate(h => location.hash = h, '#' + h); await p.waitForTimeout(80);
    const t = await p.textContent('main'); if (t.includes('אירעה שגיאה')) errs.push(h + ': ' + t.slice(0, 200));
  }
  for (const a of ['mealForm','logActivity','habitQuick','changePlan']) { await p.evaluate(() => location.hash = '#today'); await p.waitForTimeout(50); await p.click(`.big[data-act=${a}]`); await p.waitForTimeout(80); await p.keyboard.press('Escape'); }
  await p.setViewportSize({width:390, height:800}); await p.evaluate(() => location.hash = '#today'); await p.waitForTimeout(100);
  await p.screenshot({path: process.argv[2] + '/mobile.png', fullPage:false});
  await p.setViewportSize({width:1280, height:900}); await p.waitForTimeout(100);
  await p.screenshot({path: process.argv[2] + '/desktop.png', fullPage:true});
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'OK no errors'); await b.close();
})();
