/*
 * Fills the "____" placeholders of a section with the values the user typed.
 * Which placeholders exist is declared per section in template/template.json
 * ("fields" = inputs shown in the UI, "patches" = regex -> replacement).
 *
 * A replacement may contain {fieldKey} tokens:
 *   number field  -> the typed number, or "___" if left empty
 *   choice field  -> the label of the selected option
 */
(function () {
  'use strict';
  var QG = (globalThis.QG = globalThis.QG || {});
  QG.docx = QG.docx || {};

  var EMPTY_NUMBER = '___';

  function tokenValues(section, values) {
    var map = {};
    (section.fields || []).forEach(function (f) {
      var v = values[f.key];
      if (f.type === 'choice') {
        var opt = (f.options || []).filter(function (o) { return o.value === v; })[0] || f.options[0];
        map[f.key] = opt.label;
      } else {
        map[f.key] = v ? QG.utils.escapeXml(v) : EMPTY_NUMBER;
      }
    });
    return map;
  }

  function applyPatches(xml, section, values) {
    if (!section.patches || !section.patches.length) return xml;
    var map = tokenValues(section, values || {});
    section.patches.forEach(function (patch) {
      var re = new RegExp(patch.find, patch.flags || '');
      var replacement = patch.replace.replace(/\{(\w+)\}/g, function (m, key) {
        return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : m;
      });
      xml = xml.replace(re, function () { return replacement; });
    });
    return xml;
  }

  QG.docx.applyPatches = applyPatches;
})();
