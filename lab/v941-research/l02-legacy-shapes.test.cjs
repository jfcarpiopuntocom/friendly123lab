'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { build } = require('../../docs/core/finance-report.js');

const period = { from: '2026-11-01', to: '2026-11-30' };
const sale = id => ({
  id, ubicacionId: id, eventoId: id, eventoNombre: id, eventoFecha: '2026-11-10',
  fecha: '2026-11-10', cantidad: 1, precioUnit: 35, costoUnit: 10, noCommission: true
});
const location = { ubicacionId: { toString: null }, eventoId: { toString: null } };
const deleted = { id: 'legacy', borrado: true, fecha: '2026-11-10' };
const cases = {
  sales: { ...deleted, ...location },
  expenses: { ...deleted, ...location, monto: 1 },
  adjustments: { ...deleted, ventaId: { toString: null }, montoComisionSocio: 1, montoNetoDueno: -1 }
};

for (const [kind, legacy] of Object.entries(cases)) {
  test('a deleted legacy ' + kind + ' record cannot break either report grouping', () => {
    for (const events of [false, true]) {
      const clean = { sales: [sale('a'), sale('b')], expenses: [], adjustments: [], period };
      const expected = build(clean, events);
      assert.equal(expected[0].result.netCents, 7000);
      assert.deepEqual(expected.slice(1).map(({result}) => result.netCents), [3500, 3500]);
      for (const id of ['legacy', null]) {
        const rows = [{ ...legacy, id }, ...clean[kind]];
        for (const input of [rows, rows.slice().reverse()]) {
          const reference = build({ ...clean, [kind]: input.filter(row => !row.borrado) }, events);
          assert.deepEqual(build(structuredClone({ ...clean, [kind]: input }), events), reference);
        }
      }
    }
  });
}

test('an active malformed legacy sale keeps its existing error', () => {
  for (const events of [false, true]) {
    const sales = [sale('a'), sale('b'), { ...cases.sales, borrado: false }];
    assert.throws(() => build(structuredClone({ sales, period }), events), TypeError);
  }
});
