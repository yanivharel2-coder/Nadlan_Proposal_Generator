/*
 * Event wiring. One delegated listener handles every [data-action] click;
 * input events write straight into the state.
 */
(function () {
  'use strict';
  var QG = (globalThis.QG = globalThis.QG || {});
  QG.ui = QG.ui || {};

  function toast(msg, kind) {
    var el = document.getElementById('ts');
    el.textContent = msg;
    el.className = 'ts' + (kind ? ' ' + kind : '');
    void el.offsetWidth; // restart the CSS transition
    el.classList.add('on');
    setTimeout(function () { el.classList.remove('on'); }, 3400);
  }

  function bind(app) {
    var state = app.state;
    function ts() { return QG.currentState(state); }
    function tpl() { return app.data.templates[state.templateId]; }
    function rerender() { QG.ui.renderAll(app); }

    var handlers = {
      'set-template': function (el) { state.templateId = el.dataset.template; rerender(); },
      'set-price-mode': function (el) { ts().priceMode = el.dataset.mode; rerender(); },
      'toggle-section': function (el) {
        var id = el.dataset.section;
        if (ts().selected.has(id)) ts().selected.delete(id); else ts().selected.add(id);
        rerender();
      },
      'set-choice': function (el) {
        ts().fields[el.dataset.section][el.dataset.field] = el.dataset.value;
        rerender();
      },
      'select-all': function () {
        tpl().document.sections.forEach(function (s) { ts().selected.add(s.id); });
        rerender();
      },
      'clear-all': function () { ts().selected.clear(); rerender(); },
      'generate': function () { app.generate(); }
    };

    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-action]');
      if (el && handlers[el.dataset.action]) handlers[el.dataset.action](el);
    });

    document.addEventListener('input', function (e) {
      var t = e.target;
      if (t.id === 'cn') state.customer = t.value;
      else if (t.id === 'qd') state.date = t.value;
      else if (t.id === 'tp') ts().totalPrice = t.value;
      else if (t.dataset.price) ts().prices[t.dataset.price] = t.value;
      else if (t.dataset.field && t.dataset.section) ts().fields[t.dataset.section][t.dataset.field] = t.value;
    });
  }

  QG.ui.toast = toast;
  QG.ui.bind = bind;
})();
