# מחולל הצעות מחיר

כלי web (קובץ HTML אחד, בלי שרת) שמרכיב הצעת מחיר כקובץ Word: ממלאים שם לקוח ותאריך, בוחרים חבילות
ושיטת תמחור, ולוחצים "הורד". כל הלוגיקה רצה בדפדפן.

הכלי תומך בכמה **סוגי הצעה** (לשוניות בבחירת החבילות): **כללי** ו-**אילת**. לכל סוג מסמך Word משלו
(כותרת עליונה, תנאים, חתימה), ובאילת יש גם חבילות שמושאלות מהכללי.

## הרצה מהירה

```bash
python3 scripts/build.py          # בונה dist/quote-generator.html
# פותחים את dist/quote-generator.html בדפדפן – אין צורך בשרת
```

דרישות: Python 3.9+ (בלי חבילות חיצוניות). להרצת הבדיקות גם Node 20+.

## מבנה התיקיות

```
quote-generator/
├── src/                      קוד האפליקציה (מה שרואים בדפדפן)
│   ├── index.html            שלד הדף, עם סמני build
│   ├── css/                  base · components · responsive
│   └── js/
│       ├── utils.js          עזרים כלליים
│       ├── state.js          ה-state היחיד (מקור האמת), נפרד לכל סוג הצעה
│       ├── docx/             לוגיקת המסמך (בלי DOM, נבדקת באוטומציה)
│       │   ├── xml.js        פסקאות שהקוד מייצר (לכבוד, שורות מחיר)
│       │   ├── patches.js    החלפת ____ בערכים מהמשתמש
│       │   ├── document.js   הרכבת word/document.xml
│       │   └── package.js    אריזה ל-.docx והורדה (JSZip)
│       ├── ui/               sections.js (חבילות) · chrome.js (לשוניות, כרטיס מחיר) · actions.js (אירועים)
│       └── main.js           נקודת כניסה + "generate"
├── templates/                תוכן ההצעות (Word) – כאן עורכים טקסטים
│   ├── general/              הצעה כללית:  template.json · package/ · document/
│   └── eilat/                ועידת אילת:  template.json · package/ · document/  (+ חבילות מושאלות מהכללי)
├── scripts/                  build.py · inspect_template.py · extract_template.py
├── tests/                    test_template.py (שלמות התבניות) · docx.test.mjs (לוגיקה)
├── docs/                     ARCHITECTURE.md · KNOWN_ISSUES.md
├── vendor/                   (אופציונלי) jszip.min.js לעבודה אופליין
└── dist/                     הפלט הבנוי – לא נכנס ל-git
```

פירוט מלא של `templates/` ושל `template.json` – ב-[`templates/README.md`](templates/README.md).

## מה עורכים איפה

| רוצה… | עורכים |
|-------|--------|
| לשנות טקסט בהצעה כללית | `templates/general/document/sections/<חבילה>/NN.xml` (או `header/`, `footer/`) |
| לשנות טקסט בהצעת אילת | `templates/eilat/document/...` – אותו מבנה |
| לשנות מחיר ברירת מחדל של חבילת אילת | `price.default` של החבילה ב-`templates/eilat/template.json` |
| להחליף לוגו | להחליף את הקובץ ב-`templates/<id>/package/word/media/` (אותו שם וסוג) |
| להוסיף / להסיר חבילה | תיקייה חדשה ב-`document/sections/` + רשומה ב-`template.json` של אותה תבנית |
| להשאיל חבילה מהכללי לאילת | רשומת `include` ב-`templates/eilat/template.json` |
| להוסיף שדה לחבילה (למשל "מס׳ הרצאות") | `fields` + `patches` של החבילה – בלי לגעת בקוד |
| להוסיף סוג הצעה חדש | ראו `templates/README.md` |
| לשנות עיצוב הממשק | `src/css/` |
| לשנות לוגיקה | `src/js/` |

**איתור פסקה:** `python3 scripts/inspect_template.py [תבנית] [שם-חבילה]` מדפיס כל קובץ פסקה עם הטקסט שלו.
**סדר הפסקאות:** לפי שם הקובץ (`01.xml`, `02.xml`…). **סדר החבילות:** לפי `template.json`.

### ייבוא קובץ Word שנערך

אם ערכתם סגנונות/לוגו/כותרת ב-Word: `python3 scripts/extract_template.py edited.docx --template eilat`
מרענן את `templates/eilat/package/`. (לעריכת טקסט עדיף לערוך את קבצי ה-XML או להשתמש ב-`--section`, ראו `-h`.)

## בדיקות

```bash
npm test      # או: python3 scripts/build.py && python3 -m unittest discover -s tests && node --test tests/*.test.mjs
```

בדיקות התבניות תופסות: XML שבור, `____` שנעלם מפסקה שיש לה patch, קובץ מדיה חסר, סיומת חסרה ב-`[Content_Types].xml`,
בולט שלא מוגדר ב-`numbering.xml`, קישור (hyperlink) ללא relationship, סגנון שלא קיים, ומחיר ברירת מחדל לא תקין.

## עבודה עם git

- ענף ראשי `main`; כל שינוי בענף (`feat/…`, `fix/…`, `content/…`) ו-Pull Request.
- הודעות commit: `content:` (טקסט הצעה) · `feat:` · `fix:` · `refactor:` · `docs:` · `test:`.
  לדוגמה: `content: עדכון תבנית ל-2028`.
- שינויי תוכן = diff קריא של קבצי XML קטנים (פסקה בקובץ), לא קובץ HTML ענק.
- עדכנו `CHANGELOG.md` בכל גרסה; תייגו (`git tag v1.1.0`) וצרפו את `dist/quote-generator.html` כ-Release.

### התחלה
```bash
cd quote-generator
git init -b main
git add .
git commit -m "chore: initial commit – modular quote generator"
git remote add origin <URL>
git push -u origin main
```
