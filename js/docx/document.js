/*
 * Assembles word/document.xml from the template parts and the current state.
 * Pure function: no DOM access, so it is covered by tests/docx.test.mjs.
 *
 * Layout of the output:
 *   prefix.xml
 *   header paragraphs   (+ customer line after header.customerLineAfter)
 *   selected sections   (template order, + per-package price line)
 *   total-price line    (only in "total" mode, before the footer's anchor text)
 *   footer paragraphs
 *   suffix.xml
 *
 * Price of a section, in "perPackage" mode:
 *   - section.price.paragraph set : that template paragraph contains "{{price}}" and is
 *     emitted with the typed price (or skipped when the price is empty);
 *   - otherwise                   : a generated line, formatted by template.pricing.priceLine.
 */
(function () {
  'use strict';
  var QG = (globalThis.QG = globalThis.QG || {});
  QG.docx = QG.docx || {};

  var VAT = ' + מע"מ';

  var PRICE_TOKEN = '{{price}}';

  function buildDocumentXml(tpl, state) {
    var doc = tpl.document;
    var ts = state.byTemplate[tpl.id];
    var x = QG.docx.xml;
    var out = [];
    var perPackage = ts.priceMode === QG.PRICE_PER_PACKAGE;

    // 1. header (+ customer line)
    doc.header.paragraphs.forEach(function (p) {
      out.push(p.xml);
      if (p.file === doc.header.customerLineAfter) {
        out.push(x.customerParagraphs(state.customer, state.date));
      }
    });

    // 2. selected sections, in template order
    doc.sections.forEach(function (sec) {
      if (!ts.selected.has(sec.id)) return;
      var price = String(ts.prices[sec.id] || '').trim();
      var inline = sec.price && sec.price.paragraph;   // price lives inside the template
      sec.paragraphs.forEach(function (p) {
        if (inline && p.file === sec.price.paragraph) {
          if (!perPackage || !price) return;            // no price typed -> line omitted
          var escaped = QG.utils.escapeXml(price);
          out.push(p.xml.replace(PRICE_TOKEN, function () { return escaped; }));
          return;
        }
        out.push(QG.docx.applyPatches(p.xml, sec, ts.fields[sec.id]));
      });
      if (perPackage && !inline && price) {
        out.push(x.boldParagraph(tpl.pricing.priceLine.replace('{price}', function () { return price; })));
      }
    });

    // 3. footer (+ total price just before the anchor paragraph)
    var footer = doc.footer.paragraphs.map(function (p) { return p.xml; });
    var total = String(ts.totalPrice || '').trim();
    if (ts.priceMode === QG.PRICE_TOTAL && total) {
      var anchor = doc.footer.totalPriceBeforeText;
      var idx = -1;
      for (var i = 0; anchor && i < footer.length; i++) {
        if (footer[i].indexOf(anchor) >= 0) { idx = i; break; }
      }
      var priceLine = x.boldParagraph('עלות כוללת: ' + total + VAT);
      var blank = x.emptyParagraph();
      if (idx >= 0) footer.splice(idx, 0, priceLine, blank);
      else footer.push(blank, priceLine);
    }
    footer.forEach(function (p) { out.push(p); });

    return doc.prefix + out.join('\n') + doc.suffix;
  }

  QG.docx.buildDocumentXml = buildDocumentXml;
})();
