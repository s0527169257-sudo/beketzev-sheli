# הרשמה וסנכרון עם Google Firebase

כשמוגדר פרויקט Firebase, כל מי שנכנס לאתר או לאפליקציה נדרש להירשם או להיכנס עם מייל וסיסמה, והיומן שלו נשמר בחשבון ומסתנכרן בין המכשירים שלו.
כל עוד `app/js/firebase-config.js` ריק, האפליקציה פועלת בלי חשבונות והיומן נשמר במכשיר.

## הקמה (פעם אחת, כ־10 דקות)

1. נכנסים ל־https://console.firebase.google.com עם חשבון גוגל ולוחצים **Create a project** (יצירת פרויקט). שם לדוגמה: `beketzev-sheli`. את Google Analytics אפשר לכבות.
2. **Authentication** (אימות) ← **Get started** ← בלשונית **Sign-in method** בוחרים **Email/Password**, מפעילים (Enable) ושומרים.
3. **Firestore Database** ← **Create database** ← בוחרים מיקום (למשל `europe-west1`) ← **Start in production mode**.
4. בלשונית **Rules** של Firestore מדביקים את הכללים הבאים ולוחצים **Publish**:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

   הכללים האלה הם ההגנה על הנתונים: כל משתמש יכול לקרוא ולכתוב רק את היומן שלו.

5. **Project settings** (גלגל השיניים) ← **General** ← למטה **Your apps** ← סמל `</>` (Web) ← נותנים שם ורושמים. מהקוד שמוצג צריך שני ערכים: `apiKey` ו־`projectId`.
6. שמים אותם ב־`app/js/firebase-config.js`:

```js
window.FIREBASE_CONFIG = { apiKey: 'AIza…', projectId: 'beketzev-sheli-xxxxx' };
```

7. מומלץ: **Authentication** ← **Settings** ← **Authorized domains** — לוודא שהדומיין של האתר (`s0527169257-sudo.github.io`) מופיע. הוא נדרש לקישורי איפוס סיסמה.

## מה נשמר ואיפה
- **סיסמאות:** רק בשירות האימות של גוגל. האפליקציה שולחת אותן ישירות אליו בחיבור מאובטח ואינה שומרת אותן.
- **היומן:** ב־Firestore תחת `users/<מזהה המשתמש>/journal/`, מחולק לחלקים.
- **במכשיר:** עותק של היומן, כדי שייפתח גם בלי אינטרנט אחרי כניסה ראשונה. שינויים שנעשו בלי חיבור עולים כשהחיבור חוזר.
- **מפתח ה־API** של אפליקציית ווב אינו סוד ומותר שיופיע בקוד פומבי. ההגנה היא בכללי האבטחה שבסעיף 4.

## אחריות
הפרויקט ב־Firebase שייך למי שהקים אותו, והוא מחזיק בכתובות המייל וביומנים של הנרשמים. כדאי לכתוב למשתמשים מי מפעיל את השירות ואיך מוחקים חשבון (Authentication ← Users במסוף Firebase).

## בדיקות
`node tests/auth.js` — 17 בדיקות מול שרת מדומה: הרשמה, כניסה, שגיאות, הפרדה בין משתמשים, חסימת גישה ליומן של אחר, יציאה, איפוס סיסמה, סנכרון בין מכשירים ועבודה בלי אינטרנט. מול פרויקט Firebase אמיתי עדיין לא נבדק.
