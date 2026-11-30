// מעתיק את קוד הממשק (../app) לתוך תיקיית האפליקציה לפני הרצה או אריזה
const fs = require('fs'), path = require('path');
const src = path.resolve(__dirname, '../../app'), dst = path.resolve(__dirname, '../app');
fs.rmSync(dst, { recursive: true, force: true }); fs.cpSync(src, dst, { recursive: true });
console.log('app synced:', dst);
