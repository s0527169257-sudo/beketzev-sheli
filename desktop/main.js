// בקצב שלי — מעטפת Windows. הממשק הוא אותו קוד ווב שבתיקייה app.
const { app, BrowserWindow, Menu, shell, session } = require('electron');
const path = require('path');
// הנתונים האישיים נשמרים בתיקיית המשתמש (%APPDATA%\BeketzevSheli), בנפרד מקובצי ההתקנה — ולכן נשמרים גם בעדכון גרסה.
app.setPath('userData', path.join(app.getPath('appData'), 'BeketzevSheli'));
app.setAppUserModelId('com.beketzevsheli.app');
if (!app.requestSingleInstanceLock()) app.quit();
let win;
function create(){
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 380, minHeight: 560, title: 'בקצב שלי',
    icon: path.join(__dirname, 'build', 'icon.png'), backgroundColor: '#f5f3ee', show: false, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, spellcheck: false }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'app', 'index.html'), { hash: 'today' });
  win.once('ready-to-show', () => win.show());
  // קישורים חיצוניים (אם יהיו) נפתחים בדפדפן; האפליקציה עצמה אינה ניגשת לאינטרנט.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, input) => { if (input.key === 'F11' && input.type === 'keyDown') win.setFullScreen(!win.isFullScreen()); if (input.key === 'F5' && input.type === 'keyDown') win.reload(); });
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  // הרשאות: התראות ומיקרופון (להקלטת הערה) בלבד
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(['notifications', 'media', 'fullscreen', 'clipboard-sanitized-write'].includes(perm)));
  create();
});
app.on('window-all-closed', () => app.quit());
