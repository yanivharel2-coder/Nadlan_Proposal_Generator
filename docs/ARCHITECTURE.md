# ארכיטקטורה

## עקרונות
1. **הפרדה בין תוכן, לוגיקה ותצוגה.** טקסט ההצעה (`templates/`) לא נוגע בקוד; קוד ה-docx (`src/js/docx`) לא נוגע ב-DOM; ה-UI (`src/js/ui`) לא יודע על XML.
2. **State אחד.** `QG.state` הוא מקור האמת. אירוע `input` כותב אליו, `renderSections` קורא ממנו. רינדור מחדש לא מאבד מידע.
3. **תצורה במקום קוד.** חבילה, שדות קלט, החלפות (`____`), מחירי ברירת מחדל והשאלת חבילות בין תבניות מוגדרים ב-`template.json`.
4. **כמה תבניות, קוד אחד.** כל סוג הצעה (כללי, אילת…) הוא חבילת docx עצמאית; הקוד לא יודע דבר על תבנית ספציפית.
5. **פלט יחיד.** `build.py` מאחד הכל לקובץ HTML אחד שאפשר לשלוח במייל / לארח ב-GitHub Pages.
6. **בלי framework/bundler.** סקריפטים קלאסיים עם namespace גלובלי יחיד (`QG`) – עובד גם מ-`file://`.

## זרימת נתונים

```
templates/<id>/ ──build.py──▶ dist/quote-generator.html
  package/*     ─┐                 ┌─ <script id="qg-data">  JSON: { order, templates:{ id:{ package, document, pricing… } } }
  document/*    ─┤  resolve_template()                       (חבילות מושאלות: בולטים ממופים, hyperlinks מועתקים)
  template.json ─┘                 └─ <script> src/js/* (בסדר קבוע) + <style> src/css/*

בדפדפן:
  main.js ─ loadData() ─▶ createState(data) ─▶ renderAll(app)   (ui/chrome.js: לשוניות + כרטיס מחיר; ui/sections.js: חבילות)
     ▲                                          │
     │ click / input (ui/actions.js)            ▼
  generate():  buildDocumentXml(tpl, state)      (docx/document.js)
                 └ applyPatches(...)             (docx/patches.js)
               createDocxBlob(tpl, xml)          (docx/package.js, JSZip – החבילה של התבנית הנבחרת בלבד)
               downloadBlob(...)
```

## מודל הנתונים

`data = { order: ["general","eilat"], templates: { <id>: tpl } }`
`tpl = { id, label, filePrefix, pricing{modes,default,priceLine}, package{path→base64}, document }`
`document = { prefix, suffix, header{customerLineAfter, paragraphs[]}, sections[], footer{totalPriceBeforeText?, paragraphs[]} }`
`paragraphs[] = { file, xml }` · `sections[] = { id, name, group?, fields?, patches?, price?, paragraphs[] }`

**State:** `{ customer, date, templateId, byTemplate:{ <id>: { priceMode, totalPrice, selected:Set, prices{}, fields{} } } }`
– הלקוח והתאריך משותפים; הבחירות, המחירים והשדות נפרדים לכל תבנית, כך שמעבר בין לשוניות לא מערבב ולא מאבד כלום.

### שדות והחלפות (`fields` / `patches`)

```jsonc
{ "id": "madad_hitchadshut", "name": "...", "dir": "sections/madad_hitchadshut",
  "fields":  [ { "key": "page", "type": "choice", "label": "גודל עמוד בספר", "default": "half",
                 "options": [ {"value":"half","label":"חצי עמוד"}, {"value":"full","label":"עמוד שלם"} ] } ],
  "patches": [ { "find": "_________", "replace": "{page}" } ] }   // find = regex, replace מכיל {key}
```
- `type: "number"` → הערך שהוקלד, או `___` אם ריק. `type: "choice"` → תווית האפשרות שנבחרה.
- ה-patch חל על כל פסקאות החבילה; ההחלפה הראשונה בכל פסקה (כמו ללא `g`).

### מחיר חבילה
- `pricing.modes` של התבנית קובע מה מוצג: `total` (סכום אחד לפני "תהליך עבודה"), `perPackage` (שורה לכל חבילה), או שניהם.
- חבילה עם `price` (אילת): הפסקה `price.paragraph` מכילה `{{price}}`; הערך שבשדה נכנס במקומו, וריק = הפסקה מושמטת.
- חבילה בלי `price`: שורה שנוצרת לפי `pricing.priceLine` אחרי הפסקה האחרונה של החבילה.

### חבילות מושאלות (`include`)
`build.py` טוען את הפסקאות מהתבנית המקור, ממפה בולטים (`numPrMap`) ומעתיק קשרי hyperlink אל
`document.xml.rels` של התבנית המקבלת (עם מזהים חדשים, כדי שלא יתנגשו). הקוד בדפדפן רואה חבילה רגילה לכל דבר.

## מבנה המסמך שנוצר
`prefix` → פסקאות header (+שורת "לכבוד" אחרי `customerLineAfter`) → חבילות שנבחרו לפי סדר התבנית → footer
(+"עלות כוללת" לפני הפסקה שמכילה `totalPriceBeforeText`, רק במצב total) → `suffix`.

## בדיקות
- `tests/test_template.py` – שלמות כל התבניות אחרי resolve (Python, בלי תלויות): XML, בולטים, קישורים, סגנונות, patches, חבילות מושאלות.
- `tests/docx.test.mjs` – לוגיקת בניית המסמך מול `dist/` (Node, `node:test`).
- בזמן ה-refactor אומת שהפלט של התבנית הכללית זהה בייט-לבייט לכלי המקורי ב-5 תרחישים, וש-LibreOffice פותח את ה-docx של שתי התבניות.

## הרחבות עתידיות (מקומות חיבור)
- **שמירת הצעות:** מודול `src/js/storage.js` שקורא/כותב `QG.state` (serialize של `templateId`, `byTemplate`, `customer`, `date`). אין תלות במבנה ה-DOM.
- **סוג הצעה חדש:** ראו `templates/README.md` – אין צורך לשנות קוד, רק להוסיף ל-`TEMPLATE_ORDER`.
- **ולידציה:** פונקציה `validate(state)` ב-`main.js` לפני `buildDocumentXml`.
