/*
 * Application state — the single source of truth.
 * The UI writes into it on every input event, and renders from it.
 *
 * Customer name/date are shared; everything else is kept per template
 * (state.byTemplate[templateId]) so switching tabs never mixes selections or prices.
 */
(function () {
  'use strict';
  var QG = (globalThis.QG = globalThis.QG || {});

  var PRICE_TOTAL = 'total';
  var PRICE_PER_PACKAGE = 'perPackage';

  function createTemplateState(tpl) {
    var ts = {
      priceMode: tpl.pricing.default,
      totalPrice: '',
      selected: new Set(),   // section ids
      prices: {},            // sectionId -> price text (perPackage mode); prefilled from section.price.default
      fields: {}             // sectionId -> { fieldKey: value }
    };
    tpl.document.sections.forEach(function (sec) {
      var values = {};
      (sec.fields || []).forEach(function (f) {
        values[f.key] = f.type === 'choice' ? f.default : '';
      });
      ts.fields[sec.id] = values;
      if (sec.price && sec.price.default) ts.prices[sec.id] = sec.price.default;
    });
    return ts;
  }

  function createState(data) {
    var state = { customer: '', date: '', templateId: data.order[0], byTemplate: {} };
    data.order.forEach(function (id) { state.byTemplate[id] = createTemplateState(data.templates[id]); });
    return state;
  }

  /** State of the template that is currently shown. */
  function current(state) { return state.byTemplate[state.templateId]; }

  QG.PRICE_TOTAL = PRICE_TOTAL;
  QG.PRICE_PER_PACKAGE = PRICE_PER_PACKAGE;
  QG.createState = createState;
  QG.currentState = current;
})();
