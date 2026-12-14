# vendor/

כברירת מחדל הכלי טוען את JSZip מ-CDN. כדי שהקובץ הבנוי יעבוד גם **בלי אינטרנט**,
שים כאן את `jszip.min.js` (גרסה 3.10.1) – `build.py` ישלב אותו אוטומטית בתוך ה-HTML.

    curl -L -o vendor/jszip.min.js https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js
