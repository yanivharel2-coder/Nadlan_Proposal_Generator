/*
 * Renders the package tiles (checkbox + per-section fields + per-package price)
 * of the template that is currently selected.
 * Render is idempotent and reads QG state only; inputs write back to the state in
 * ui/actions.js, so re-rendering never loses what the user typed.
 */
(function () {
  'use strict';
  var QG = (globalThis.QG = globalThis.QG || {});
  QG.ui = QG.ui || {};
  var esc = QG.utils.escapeHtml;

  var CHECK_SVG = '<svg class="ck" width="11" height="9" viewBox="0 0 11 9" fill="none"><path d="M1 4L4 7.5L10 1" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function numberFieldHtml(sec, f, ts) {
    return '<div class="sub-fld"><label>' + esc(f.label) + '</label>' +
      '<input class="numinp" type="number" min="1" data-field="' + esc(f.key) + '" data-section="' + esc(sec.id) + '"' +
      ' placeholder="' + esc(f.placeholder || '') + '" value="' + esc(ts.fields[sec.id][f.key]) + '"></div>';
  }

  function choiceFieldHtml(sec, f, ts) {
    var current = ts.fields[sec.id][f.key];
    var buttons = f.options.map(function (o) {
      return '<button class="rbtn' + (o.value === current ? ' on' : '') + '" data-action="set-choice"' +
        ' data-section="' + esc(sec.id) + '" data-field="' + esc(f.key) + '" data-value="' + esc(o.value) + '">' +
        esc(o.label) + '</button>';
    }).join('');
    return '<div class="sub-block"><div class="sub-fld"><label>' + esc(f.label) + '</label></div>' +
      '<div class="radio-row">' + buttons + '</div></div>';
  }

  function fieldsHtml(sec, ts) {
    var fields = sec.fields || [];
    if (!fields.length) return '';
    var numbers = fields.filter(function (f) { return f.type !== 'choice'; })
      .map(function (f) { return numberFieldHtml(sec, f, ts); }).join('');
    var choices = fields.filter(function (f) { return f.type === 'choice'; })
      .map(function (f) { return choiceFieldHtml(sec, f, ts); }).join('');
    return '<div class="sub">' + (numbers ? '<div class="sub-row">' + numbers + '</div>' : '') + choices + '</div>';
  }

  function priceHtml(sec, ts) {
    return '<div class="spw"><span class="spl">מחיר (ללא מע"מ)</span>' +
      '<div class="pr"><input class="spi" type="text" data-price="' + esc(sec.id) + '"' +
      ' placeholder="לדוגמה: 45,000" value="' + esc(ts.prices[sec.id] || '') + '"><span class="ps">&#8362;</span></div></div>';
  }

  function renderSections(container, tpl, ts) {
    var perPackage = ts.priceMode === QG.PRICE_PER_PACKAGE;
    var lastGroup = null;
    container.innerHTML = '';
    tpl.document.sections.forEach(function (sec) {
      if (sec.group && sec.group !== lastGroup) {
        var title = document.createElement('div');
        title.className = 'sg-title';
        title.textContent = sec.group;
        container.appendChild(title);
      }
      lastGroup = sec.group || null;

      var selected = ts.selected.has(sec.id);
      var tile = document.createElement('div');
      tile.className = 'si' + (selected ? ' on' : '') + (selected && perPackage ? ' sp' : '');
      tile.innerHTML =
        '<div class="st" data-action="toggle-section" data-section="' + esc(sec.id) + '">' +
        '<div class="sc">' + CHECK_SVG + '</div><span class="sn">' + esc(sec.name) + '</span></div>' +
        (selected ? fieldsHtml(sec, ts) : '') +
        (selected && perPackage ? priceHtml(sec, ts) : '');
      container.appendChild(tile);
    });
    document.getElementById('scnt').textContent =
      ts.selected.size === 0 ? 'אין נבחרות' : ts.selected.size + ' נבחרו';
  }

  QG.ui.renderSections = renderSections;
})();
