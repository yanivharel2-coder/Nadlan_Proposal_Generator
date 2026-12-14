/*
 * Packs the template package (styles, headers, media, ...) plus the generated
 * word/document.xml into a .docx file (a zip), and hands it to the browser.
 * Requires JSZip (global, loaded by index.html).
 */
(function () {
  'use strict';
  var QG = (globalThis.QG = globalThis.QG || {});
  QG.docx = QG.docx || {};

  var DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  async function createDocxBlob(tpl, documentXml) {
    var zip = new JSZip();
    // tpl.package: { "path/in/zip": "<base64>" } — [Content_Types].xml comes first.
    Object.keys(tpl.package).forEach(function (path) {
      zip.file(path, tpl.package[path], { base64: true });
    });
    zip.file('word/document.xml', documentXml);
    return zip.generateAsync({
      type: 'blob',
      mimeType: DOCX_MIME,
      compression: 'DEFLATE',
      compressionOptions: { level: 6 }
    });
  }

  function buildFileName(prefix, customer, date) {
    var u = QG.utils;
    return prefix + u.sanitizeFilePart(customer) + '_' + date.replace(/\//g, '-') + '.docx';
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }

  QG.docx.createDocxBlob = createDocxBlob;
  QG.docx.buildFileName = buildFileName;
  QG.docx.downloadBlob = downloadBlob;
})();
