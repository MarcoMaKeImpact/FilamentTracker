// Tests für docs/invoice-parser.js mit einer anonymisierten Bambu-Lab-Rechnung (nur Artikeltabelle)
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../docs/invoice-parser.js');
const pages = require('./fixtures/bambu-invoice-chunks.json');

test('Bambu-Rechnung: Kopfdaten', () => {
  const r = P.parse(pages);
  assert.equal(r.order, 'EN000000000000TEST');
  assert.equal(r.invoice, 'BBLEU0000TEST');
  assert.equal(r.date, '2026-12-02');
});

test('Bambu-Rechnung: alle Filament-Positionen mit Farbe, Nummer, Menge; Hotend ignoriert', () => {
  const r = P.parse(pages);
  assert.deepEqual(r.items.map(i => [i.material, i.color, i.num, i.qty, i.kind, i.gift]), [
    ['PLA Matte', 'Elfenbeinweiß', '11100', 6, 'Nachfüllung', false],
    ['PLA Matte', 'Dunkelbraun', '11801', 2, 'Nachfüllung', false],
    ['PLA Basic', 'Schwarz', '10101', 3, 'mit Spule', false],
    ['PLA Basic', 'Schwarz', '10101', 3, 'Nachfüllung', false],
    ['PETG Matte', 'Gray', '35102', 1, 'mit Spule', true]
  ]);
  assert.deepEqual(r.skipped.map(s => s.variant), ['A1-Serie']);
});

test('Zusammenfassen: Nachfüllung + mit Spule derselben Farbe', () => {
  const s = P.summarize(P.parse(pages).items);
  assert.deepEqual(s.map(e => [e.material, e.num, e.qty]), [
    ['PLA Matte', '11100', 6], ['PLA Matte', '11801', 2], ['PLA Basic', '10101', 6], ['PETG Matte', '35102', 1]]);
});
