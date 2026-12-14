# templates/

כל תיקייה כאן היא **סוג הצעה** אחד = מסמך Word שלם, ולשונית אחת בממשק (כללי, אילת, …).
סדר הלשוניות נקבע ב-`TEMPLATE_ORDER` שבראש `scripts/build.py`.

```
templates/<id>/
├── template.json        מניפסט: שם, תמחור, כותרת, חבילות, תחתית
├── package/             שאר ה-docx: סגנונות, numbering, כותרת עליונה (header*.xml), לוגואים (media/)
└── document/
    ├── prefix.xml · suffix.xml     פתיחת/סגירת document.xml (namespaces, הגדרות עמוד)
    ├── header/NN.xml               פסקאות קבועות בראש המסמך
    ├── sections/<חבילה>/NN.xml     פסקאות של כל חבילה (נכנסות רק אם נבחרה)
    └── footer/NN.xml               פסקאות קבועות בסוף (תנאים, דגשים, חתימה)
```

## template.json

```jsonc
{
  "id": "eilat", "label": "אילת",                  // label = שם הלשונית
  "filePrefix": "הצעת_מחיר_אילת_",                 // תחילת שם קובץ ה-docx שיורד
  "pricing": {
    "modes": ["perPackage"],                        // "total" · "perPackage" (אם יש רק אחד – כרטיס "הגדרת מחיר" מוסתר)
    "default": "perPackage",
    "priceLine": "עלות החבילה - {price} ₪ + מע\"מ"  // שורת מחיר שנוצרת לחבילה (במצב perPackage)
  },
  "header": { "dir": "header", "customerLineAfter": "02.xml" },  // אחרי איזו פסקה נכנסת שורת "לכבוד: … תאריך: …"
  "footer": { "dir": "footer", "totalPriceBeforeText": "..." },  // רק לתבנית שמאפשרת "total"
  "sections": [ ... ]
}
```

### חבילה רגילה
```jsonc
{ "id": "panel", "name": "פאנל", "group": "חבילות הועידה", "dir": "sections/panel",
  "price": { "default": "80,000", "paragraph": "09.xml" } }
```
- `group` – כותרת קבוצה מעל החבילות בממשק (אופציונלי).
- `price` – אופציונלי. קובץ הפסקה `paragraph` מכיל את הטקסט `{{price}}` במקום הסכום; הסכום ההתחלתי (`default`) מופיע בשדה המחיר וניתן לעריכה. מחיר ריק = השורה לא נכנסת למסמך.
  בלי `price`, מצב perPackage מוסיף שורה אחרי החבילה לפי `pricing.priceLine`.
- `fields` + `patches` – שדות קלט שממלאים `____` בטקסט (ראו `docs/ARCHITECTURE.md`).

### חבילה מושאלת מתבנית אחרת
```jsonc
{ "group": "השלמות מהתבנית הכללית",
  "include": { "template": "general", "section": "tochten_nadlan", "numPrMap": { "1/4": "0/2" } } }
```
הפסקאות, השדות וההחלפות נלקחים מהתבנית המקורית בזמן ה-build – **עורכים רק במקור**.
- `numPrMap` – מיפוי בולטים `"רמה/מזהה"` ← `"רמה/מזהה"` כדי שיתאימו להגדרות ה-numbering של המסמך המקבל
  (כאן: רמה 1 של רשימה 4 בכללי ← רמה 0 של רשימה 2 באילת, ה-✔).
- קישורים (hyperlinks) מועתקים אוטומטית ל-`word/_rels/document.xml.rels` של המסמך המקבל.
- אפשר רק לשאול חבילות מקוריות (לא שאולות), ורק עם קישורים חיצוניים.

## הוספת סוג הצעה חדש (למשל "פסגה")
1. צרו `templates/<id>/` לפי המבנה למעלה. הדרך הקלה: שכפלו תיקייה קיימת, ואז רעננו את `package/` מקובץ ה-docx שלכם:
   `python3 scripts/extract_template.py my.docx --template <id>`
2. כתבו `template.json`; פצלו את הפסקאות לקבצים (`scripts/inspect_template.py <id>` עוזר לאתר).
3. הוסיפו את ה-id ל-`TEMPLATE_ORDER` ב-`scripts/build.py`.
4. `npm test` – הבדיקות יבדקו את התבנית החדשה אוטומטית (XML, בולטים, קישורים, סגנונות, placeholders).

## פרסום ב-GitHub Pages

ב-GitHub: Settings → Pages → Build and deployment → Source → GitHub Actions.
ה-workflow `Deploy to Pages` מריץ את הבדיקות ובונה את האתר בכל push ל-main.
אפשר להפעיל אותו גם ידנית מלשונית Actions. ה-workflow `CI` בודק גם Pull Requests.
האתר ציבורי; אין להוסיף נתוני לקוחות או סודות למאגר. JSZip עדיין נטען מ-CDN.
