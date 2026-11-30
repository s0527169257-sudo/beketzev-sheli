// שומר את קובצי האפליקציה במכשיר, כדי שתיפתח גם בלי אינטרנט (גרסת האתר בלבד)
const V = 'bks-2.4.0', FILES = ["./", "index.html", "css/style.css", "icon.svg", "icon-192.png", "icon-512.png", "manifest.json", "js/activity.js", "js/auth.js", "js/basket.js", "js/cloud.js", "js/daily.js", "js/firebase-config.js", "js/food.js", "js/home.js", "js/main.js", "js/progress.js", "js/seed.js", "js/settings.js", "js/share.js", "js/store.js", "js/summary.js", "js/today.js", "js/tools.js", "js/ui.js", "js/util.js", "js/week.js", "js/wizard.js"];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// רק קובצי האתר עצמו: רשת קודם (כדי לקבל עדכונים), ומטמון כשאין חיבור. בקשות לשירות החשבונות אינן נשמרות.
self.addEventListener('fetch', e => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request, {ignoreSearch:true}).then(r => r || caches.match('index.html')))); });
