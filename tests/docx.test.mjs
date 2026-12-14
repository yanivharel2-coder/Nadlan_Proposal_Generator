// Run: node --test tests/*.test.mjs      (build first: python scripts/build.py)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(ROOT, 'dist/quote-generator.html'), 'utf8');
const data = JSON.parse(html.match(/id="qg-data">(.*?)<\/script>/s)[1]);

// Load the DOM-free modules into an isolated context.
const ctx = {}; vm.createContext(ctx); ctx.globalThis = ctx;
for (const f of ['utils', 'state', 'docx/xml', 'docx/patches', 'docx/document']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/js', f + '.js'), 'utf8'), ctx, { filename: f });
}
const QG = ctx.QG;

/** Fresh state with customer/date filled; `tid` selects the template. */
function make(tid, selected = [], patch = {}) {
  const st = QG.createState(data);
  st.customer = 'חברת בדיקה'; st.date = '14/12/2026'; st.templateId = tid;
  const ts = st.byTemplate[tid];
  selected.forEach(id => ts.selected.add(id));
  Object.assign(ts, patch);
  return st;
}
const build = (tid, st) => QG.docx.buildDocumentXml(data.templates[tid], st);
const unescapeXml = s => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = xml => unescapeXml([...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map(m => m[1]).join(''));
const G = 'general', E = 'eilat';

test('both templates are present, general first', () => {
  assert.deepEqual(data.order, ['general', 'eilat']);
});

// ------------------------------------------------------------- general
test('general: header always present, with customer line', () => {
  const t = text(build(G, make(G, ['shulchan_agol'])));
  assert.match(t, /הצעת מחיר/);
  assert.match(t, /לכבוד: חברת בדיקה\s+תאריך: 14\/12\/2026/);
});

test('general: only selected sections are emitted', () => {
  const only = text(build(G, make(G, ['shulchan_agol'])));
  assert.match(only, /שולחן עגול/);
  assert.doesNotMatch(only, /כנס דרום/);
});

test('general: footer (work process, terms) is always emitted', () => {
  assert.match(text(build(G, make(G, ['shulchan_agol']))), /תהליך עבודה/);
});

test('general: total price is inserted before the footer anchor', () => {
  const t = text(build(G, make(G, ['shulchan_agol'], { totalPrice: '120,000' })));
  assert.ok(t.indexOf('עלות כוללת: 120,000') > 0);
  assert.ok(t.indexOf('עלות כוללת') < t.indexOf('תהליך עבודה'));
});

test('general: per-package price appears only for selected sections with a price', () => {
  const st = make(G, ['shulchan_agol', 'kenes_darom'], {
    priceMode: QG.PRICE_PER_PACKAGE,
    prices: { shulchan_agol: '10,000', kenes_darom: '', madad_hitchadshut: '99' },
    totalPrice: '777'
  });
  const t = text(build(G, st));
  assert.match(t, /עלות: 10,000 \+ מע"מ/);
  assert.doesNotMatch(t, /99/);
  assert.doesNotMatch(t, /עלות כוללת/);
});

test('general: number fields fill placeholders; empty ones fall back to ___', () => {
  const st = make(G, ['tochten_nadlan']);
  st.byTemplate[G].fields.tochten_nadlan.text = '4';
  const t = text(build(G, st));
  assert.match(t, /4 טקסט/);
  assert.match(t, /___ כתבות וידאו/);
});

test('general: choice field changes page size wording', () => {
  const st = make(G, ['madad_hitchadshut']);
  assert.match(text(build(G, st)), /עמוד פרינט חצי עמוד/);
  st.byTemplate[G].fields.madad_hitchadshut.page = 'full';
  assert.match(text(build(G, st)), /עמוד פרינט עמוד שלם/);
});

test('user input is XML-escaped', () => {
  const st = make(G, ['shulchan_agol']); st.customer = 'A & <B>';
  const t = build(G, st);
  assert.ok(t.includes('A &amp; &lt;B&gt;'));
});

test('general: no placeholders leak when all fields are filled', () => {
  const ids = data.templates[G].document.sections.map(s => s.id);
  const st = make(G, ids);
  for (const sec of data.templates[G].document.sections)
    for (const f of sec.fields || []) st.byTemplate[G].fields[sec.id][f.key] = f.type === 'choice' ? f.default : '3';
  assert.doesNotMatch(text(build(G, st)), /___/);
});

// --------------------------------------------------------------- eilat
test('eilat: own title and frame, not the general one', () => {
  const t = text(build(E, make(E, ['hartsaa'])));
  assert.match(t, /הסכם התקשרות השתתפות בועידת מרכז הנדל"ן אילת 2027/);
  assert.match(t, /אפשרויות החשיפה באירוע/);
  assert.match(t, /לכבוד: חברת בדיקה\s+תאריך: 14\/12\/2026/);
  assert.doesNotMatch(t, /תהליך עבודה/);          // general-only footer
  assert.doesNotMatch(t, /תוכנית עבודה רוחבית/);
});

test('eilat: native packages come prefilled with the default prices', () => {
  const st = make(E);
  const ts = st.byTemplate[E];
  assert.equal(ts.priceMode, QG.PRICE_PER_PACKAGE);
  assert.equal(ts.prices.hartsaa, '90,000');
  assert.equal(ts.prices.chsut_merkazit, '250,000');
  assert.equal(ts.prices.tochten_nadlan, undefined);   // borrowed: no default
});

test('eilat: default prices appear in the template price line', () => {
  const t = text(build(E, make(E, ['hartsaa', 'chsut_merkazit'])));
  assert.match(t, /עלות החבילה - 90,000 ₪ \+ מע"מ/);
  assert.match(t, /עלות החבילה - 250,000 ₪ \+ מע"מ/);
});

test('eilat: edited price replaces the default; empty price drops the line', () => {
  const st = make(E, ['hartsaa', 'panel']);
  st.byTemplate[E].prices.hartsaa = '85,500';
  st.byTemplate[E].prices.panel = '  ';
  const t = text(build(E, st));
  assert.match(t, /עלות החבילה - 85,500 ₪/);
  assert.doesNotMatch(t, /90,000/);
  assert.doesNotMatch(t, /80,000/);
});

test('eilat: price is XML-escaped', () => {
  const st = make(E, ['hartsaa']);
  st.byTemplate[E].prices.hartsaa = '1 & <2>';
  assert.ok(build(E, st).includes('1 &amp; &lt;2&gt;'));
});

test('eilat: only selected packages are emitted', () => {
  const t = text(build(E, make(E, ['panel'])));
  assert.match(t, /השתתפות בפאנל בנושא משמעותי/);
  assert.doesNotMatch(t, /ביצוע הרצאה מקצועית לקהל ייעודי/);
});

test('eilat: borrowed general package works, with fields and a generated price line', () => {
  const st = make(E, ['tochten_nadlan']);
  const ts = st.byTemplate[E];
  ts.fields.tochten_nadlan.text = '6'; ts.fields.tochten_nadlan.video = '2';
  ts.prices.tochten_nadlan = '30,000';
  const t = text(build(E, st));
  assert.match(t, /6 טקסט/);
  assert.match(t, /2 כתבות וידאו/);
  assert.match(t, /עלות החבילה - 30,000 ₪ \+ מע"מ/);
});

test('eilat: borrowed bullets are remapped to the Eilat check-mark list', () => {
  const xml = build(E, make(E, ['sidrat_hartsaot']));
  assert.doesNotMatch(xml, /<w:numId w:val="4"\/>/);
  assert.match(xml, /<w:ilvl w:val="0"\/>\s*<w:numId w:val="2"\/>/);
  assert.doesNotMatch(xml, /<w:ilvl w:val="1"\/>/);
});

test('eilat: tab states are independent', () => {
  const st = make(G, ['shulchan_agol']);
  assert.equal(st.byTemplate[E].selected.size, 0);
  assert.equal(st.byTemplate[G].selected.size, 1);
});

// --------------------------------------------- eilat category inside general
test('general: Eilat category offers all native Eilat packages', () => {
  const secs = data.templates[G].document.sections;
  const eilatSecs = secs.filter(s => s.group === 'אילת');
  assert.deepEqual(eilatSecs.map(s => s.id), [
    'eilat_hartsaa', 'eilat_panel', 'eilat_amda',
    'eilat_hartsaa_digitalit', 'eilat_shulchan_agol', 'eilat_chsut_merkazit',
  ]);
});

test('general: Eilat package renders in the general frame with its default price', () => {
  const st = make(G, ['eilat_hartsaa'], { priceMode: QG.PRICE_PER_PACKAGE });
  assert.equal(st.byTemplate[G].prices.eilat_hartsaa, '90,000');
  const t = text(build(G, st));
  assert.match(t, /ביצוע הרצאה מקצועית לקהל ייעודי/);
  assert.match(t, /עלות החבילה - 90,000 ₪ \+ מע"מ/);
  assert.match(t, /תהליך עבודה/);                        // general footer
  assert.match(t, /לכבוד: חברת בדיקה\s+תאריך: 14\/12\/2026/);
  assert.doesNotMatch(t, /הסכם התקשרות השתתפות בועידת/);  // eilat-only header
});

test('general: Eilat packages render without a price line in total mode', () => {
  const st = make(G, ['eilat_hartsaa'], { totalPrice: '120,000' });
  const t = text(build(G, st));
  assert.match(t, /ביצוע הרצאה מקצועית לקהל ייעודי/);
  assert.match(t, /עלות כוללת: 120,000/);
  assert.doesNotMatch(t, /עלות החבילה/);
});

test('general: borrowed Eilat bullets use the ported check-mark lists', () => {
  const secs = data.templates[G].document.sections;
  const xml = id => secs.find(s => s.id === id).paragraphs.map(p => p.xml).join('');
  const h = xml('eilat_hartsaa');
  assert.match(h, /<w:ilvl w:val="0"\/>\s*<w:numId w:val="10"\/>/);
  assert.doesNotMatch(h, /<w:numId w:val="2"\/>/);
  const c = xml('eilat_chsut_merkazit');
  assert.match(c, /<w:ilvl w:val="0"\/>\s*<w:numId w:val="11"\/>/);
  assert.match(c, /<w:ilvl w:val="1"\/>\s*<w:numId w:val="12"\/>/);
});

test('general: Eilat sponsorship hyperlink id resolves in the general rels', () => {
  const secs = data.templates[G].document.sections;
  const cxml = secs.find(s => s.id === 'eilat_chsut_merkazit').paragraphs.map(p => p.xml).join('');
  const rid = cxml.match(/r:id="(rId\d+)"/)[1];
  const rels = Buffer.from(data.templates[G].package['word/_rels/document.xml.rels'], 'base64').toString('utf8');
  assert.ok(rels.includes(`Id="${rid}"`));
  assert.ok(rels.includes('13tv.co.il'));
});
