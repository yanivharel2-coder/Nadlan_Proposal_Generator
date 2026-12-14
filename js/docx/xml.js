/*
 * WordprocessingML snippets for paragraphs that the app generates
 * (everything else comes from the template files in /template).
 */
(function () {
  'use strict';
  var QG = (globalThis.QG = globalThis.QG || {});
  QG.docx = QG.docx || {};
  var esc = QG.utils.escapeXml;

  var P_OPEN = ' w14:textId="77777777" w:rsidR="00246C37" w:rsidRDefault="00246C37">';
  var RFONTS = '<w:rFonts w:ascii="David" w:hAnsi="David" w:cs="David"/>';
  var SZ = '<w:color w:val="000000"/><w:sz w:val="24"/><w:szCs w:val="24"/>';

  function emptyParagraph() {
    return '<w:p w14:paraId="AABB0004"' + P_OPEN +
      '<w:pPr><w:spacing w:after="0" w:line="360" w:lineRule="auto"/></w:pPr></w:p>';
  }

  /** Bold, justified paragraph (used for price lines). */
  function boldParagraph(text) {
    return '<w:p w14:paraId="AABB0001"' + P_OPEN +
      '<w:pPr><w:pBdr><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:between w:val="nil"/></w:pBdr>' +
      '<w:spacing w:after="0" w:line="360" w:lineRule="auto"/><w:jc w:val="both"/>' +
      '<w:rPr>' + RFONTS + SZ + '</w:rPr></w:pPr>' +
      '<w:r><w:rPr>' + RFONTS + '<w:b/>' + SZ + '<w:rtl/></w:rPr>' +
      '<w:t xml:space="preserve">' + esc(text) + '</w:t></w:r></w:p>';
  }

  /** "לכבוד: X    תאריך: Y" line followed by a blank line. */
  function customerParagraphs(name, date) {
    var text = esc('לכבוד: ' + name + '        תאריך: ' + date);
    return '<w:p w14:paraId="AABB0002"' + P_OPEN +
      '<w:pPr><w:spacing w:after="0" w:line="360" w:lineRule="auto"/><w:jc w:val="both"/>' +
      '<w:rPr>' + RFONTS + SZ + '</w:rPr></w:pPr>' +
      '<w:r><w:rPr>' + RFONTS + SZ + '<w:rtl/></w:rPr>' +
      '<w:t xml:space="preserve">' + text + '</w:t></w:r></w:p>' +
      '<w:p w14:paraId="AABB0003"' + P_OPEN +
      '<w:pPr><w:spacing w:after="0" w:line="360" w:lineRule="auto"/></w:pPr></w:p>';
  }

  QG.docx.xml = {
    emptyParagraph: emptyParagraph,
    boldParagraph: boldParagraph,
    customerParagraphs: customerParagraphs
  };
})();
