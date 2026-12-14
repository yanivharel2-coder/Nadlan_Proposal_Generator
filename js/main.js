/*
 * Entry point: reads the embedded template data, creates the state,
 * renders the UI and implements "generate".
 */
(function () {
  'use strict';
  var QG = (globalThis.QG = globalThis.QG || {});

  function loadData() {
    return JSON.parse(document.getElementById('qg-data').textContent);
  }

  async function generate(app) {
    var s = app.state;
    var tpl = app.data.templates[s.templateId];
    var ts = QG.currentState(s);
    s.customer = s.customer.trim();
    s.date = s.date.trim();

    if (!s.customer) return QG.ui.toast('נא למלא שם לקוח', 'err');
    if (!s.date) return QG.ui.toast('נא למלא תאריך', 'err');
    if (!ts.selected.size) return QG.ui.toast('נא לבחור לפחות חבילה אחת', 'err');

    var btn = document.getElementById('gb');
    btn.classList.add('ld'); btn.disabled = true;
    try {
      var xml = QG.docx.buildDocumentXml(tpl, s);
      var blob = await QG.docx.createDocxBlob(tpl, xml);
      QG.docx.downloadBlob(blob, QG.docx.buildFileName(tpl.filePrefix, s.customer, s.date));
      QG.ui.toast('✓ המסמך הורד בהצלחה!', 'ok');
    } catch (err) {
      QG.ui.toast('שגיאה: ' + err.message, 'err');
      console.error(err);
    } finally {
      btn.classList.remove('ld'); btn.disabled = false;
    }
  }

  function init() {
    var data;
    try { data = loadData(); }
    catch (e) {
      document.body.innerHTML = '<div style="padding:40px;direction:rtl"><h2 style="color:red">שגיאה בטעינת התבנית: ' + e.message + '</h2></div>';
      throw e;
    }
    var app = { data: data, state: QG.createState(data) };
    app.generate = function () { return generate(app); };

    app.state.date = QG.utils.todayDDMMYYYY();
    document.getElementById('qd').value = app.state.date;

    QG.ui.bind(app);
    QG.ui.renderAll(app);
    QG.app = app;
  }

  document.addEventListener('DOMContentLoaded', init);
})();
