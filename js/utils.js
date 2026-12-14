/* Small, dependency-free helpers shared by all modules. */
(function () {
  'use strict';
  var QG = (globalThis.QG = globalThis.QG || {});

  function escapeXml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Same escaping works for HTML text and attribute values.
  var escapeHtml = escapeXml;

  function pad2(n) { return String(n).padStart(2, '0'); }

  function todayDDMMYYYY() {
    var d = new Date();
    return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  // File names: drop characters Windows/macOS do not allow.
  function sanitizeFilePart(s) {
    return String(s).replace(/[\\/:*?"<>|]/g, '');
  }

  QG.utils = {
    escapeXml: escapeXml,
    escapeHtml: escapeHtml,
    todayDDMMYYYY: todayDDMMYYYY,
    sanitizeFilePart: sanitizeFilePart
  };
})();
