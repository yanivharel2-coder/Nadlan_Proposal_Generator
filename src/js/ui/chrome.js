/*
 * Everything around the package tiles that depends on the selected template:
 * the template tabs, the "price" card (hidden when the template only allows per-package
 * prices) and the price-mode switch.  renderAll() redraws the whole screen from state.
 */
(function () {
  'use strict';
  var QG = (globalThis.QG = globalThis.QG || {});
  QG.ui = QG.ui || {};
  var esc = QG.utils.escapeHtml;

  function renderTabs(data, state) {
    var box = document.getElementById('tpl-tabs');
    box.innerHTML = data.order.map(function (id) {
      var t = data.templates[id];
      return '<button class="pmb' + (id === state.templateId ? ' on' : '') + '" data-action="set-template" data-template="' +
        esc(id) + '">' + esc(t.label) + '</button>';
    }).join('');
  }

  function renderPriceCard(tpl, ts) {
    var card = document.getElementById('price-card');
    var modes = tpl.pricing.modes;
    card.hidden = modes.length < 2;   // single mode -> nothing to choose
    document.getElementById('bt').classList.toggle('on', ts.priceMode === QG.PRICE_TOTAL);
    document.getElementById('bp').classList.toggle('on', ts.priceMode === QG.PRICE_PER_PACKAGE);
    document.getElementById('tpw').classList.toggle('on', ts.priceMode === QG.PRICE_TOTAL);
    document.getElementById('tp').value = ts.totalPrice;
  }

  function renderAll(app) {
    var tpl = app.data.templates[app.state.templateId];
    var ts = QG.currentState(app.state);
    renderTabs(app.data, app.state);
    renderPriceCard(tpl, ts);
    QG.ui.renderSections(document.getElementById('sg'), tpl, ts);
  }

  QG.ui.renderAll = renderAll;
})();
