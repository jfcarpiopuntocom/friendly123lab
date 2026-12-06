'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');

const {
  transformCarteraSpeed,
  transformPlanPagosSpeed,
  transformPlanPagosUISpeed
} = require('./paso2-speed.cjs');

const productDir = path.resolve(process.env.PRODUCT_DIR);
const loadSource = (rel) => fs.readFileSync(path.join(productDir, rel), 'utf8');

function buildDataset({ clients = 200, facts = 5000, sales = 3000 } = {}) {
  const clientIds = Array.from({ length: clients }, (_, i) => `cli-${String(i + 1).padStart(3, '0')}`);
  const t0 = Date.UTC(2026, 9, 1, 12, 0, 0);
  const ventas = [];
  for (let i = 0; i < sales; i++) {
    const cid = clientIds[i % clients];
    const isFiado = i % 3 === 0;
    const v = {
      id: `v-${i + 1}`,
      clienteId: cid,
      precioUnit: 10 + (i % 7) * 2.5,
      cantidad: 1 + (i % 2),
      fecha: new Date(t0 + i * 3600000).toISOString(),
      anulada: i % 40 === 0,
      devuelta: false,
      info: { formaPago: isFiado ? 'fiado' : 'efectivo', fiadoAtomico: isFiado && i % 9 === 0 }
    };
    ventas.push(v);
    if (v.anulada && i + 1 < sales) {
      ventas.push({
        id: `v-${i + 1}-rest`,
        clienteId: cid,
        restauracionDe: v.id,
        precioUnit: v.precioUnit,
        cantidad: v.cantidad,
        fecha: new Date(t0 + i * 3600000 + 60000).toISOString(),
        anulada: false,
        devuelta: false,
        info: { formaPago: isFiado ? 'fiado' : 'efectivo', fiadoAtomico: isFiado && i % 9 === 0 }
      });
    }
  }
  const trimmedVentas = ventas.slice(0, sales);

  const todos = [];
  let seq = 0;
  for (let i = 0; i < clients; i++) {
    const cid = clientIds[i];
    todos.push({
      id: `f-${String(++seq).padStart(5, '0')}`,
      tipo: 'plan_pago_creado',
      ts: t0 + seq * 1000,
      datos: {
        clienteId: cid,
        montoTotal: 60,
        numCuotas: 3,
        montoCuota: 20,
        primerVencimiento: new Date(t0 + 10 * 86400000).toISOString(),
        frecuencia: 'mensual',
        avisarDesdeDias: 0
      }
    });
  }
  const cargosByClient = new Map();
  const abonosByClient = new Map();
  while (todos.length < facts) {
    const cid = clientIds[seq % clients];
    const mod = seq % 5;
    if (mod === 0 || mod === 1) {
      const id = `f-${String(++seq).padStart(5, '0')}`;
      todos.push({
        id,
        tipo: 'cartera_cargo',
        ts: t0 + seq * 1000,
        datos: { clienteId: cid, monto: 25, motivo: 'Fiado', opId: `c-op-${seq}` }
      });
      if (!cargosByClient.has(cid)) cargosByClient.set(cid, []);
      cargosByClient.get(cid).push(id);
    } else if (mod === 2 || mod === 3) {
      const id = `f-${String(++seq).padStart(5, '0')}`;
      const abOp = `p-op-${seq}`;
      todos.push({
        id,
        tipo: 'cartera_abono',
        ts: t0 + seq * 1000,
        datos: { clienteId: cid, monto: 10, motivo: 'Abono', opId: abOp }
      });
      if (!abonosByClient.has(cid)) abonosByClient.set(cid, []);
      abonosByClient.get(cid).push(id);
      if (seq % 50 === 0 && todos.length < facts) {
        todos.push({
          id: `f-${String(++seq).padStart(5, '0')}`,
          tipo: 'cartera_abono',
          ts: t0 + seq * 1000,
          datos: { clienteId: cid, monto: 10, motivo: 'Abono', opId: abOp }
        });
      }
    } else {
      const cs = cargosByClient.get(cid);
      const as = abonosByClient.get(cid);
      if (cs && cs.length && as && as.length) {
        const id = `f-${String(++seq).padStart(5, '0')}`;
        todos.push({
          id,
          tipo: 'cartera_aplicacion',
          ts: t0 + seq * 1000,
          datos: {
            clienteId: cid,
            abonoId: as[as.length - 1],
            accion: 'aplicar',
            opId: `ap-op-${seq}`,
            partes: [{ cargoKey: 'cargo:' + cs[cs.length - 1], monto: 5 }]
          }
        });
      } else {
        const id = `f-${String(++seq).padStart(5, '0')}`;
        todos.push({
          id,
          tipo: 'cartera_cargo',
          ts: t0 + seq * 1000,
          datos: { clienteId: cid, monto: 15, motivo: 'Fiado extra' }
        });
      }
    }
  }
  return { clientIds, todos, ventas: trimmedVentas, now: t0 + 45 * 86400000 };
}

function loadEnv(carteraSrc, planSrc, { todos, ventas }) {
  const ctx = {
    console: { error: () => {}, warn: () => {} },
    Date, Math, JSON, Object, Array, Number, String, Boolean, Error, Map, Set, WeakMap, Promise,
    AMG: {
      ventasActuales: () => ventas,
      Hechos: {
        todos: async () => todos,
        verificarCadenas: async () => ({ ok: true, rotos: 0, cadena: todos.length })
      }
    }
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.runInNewContext(carteraSrc, ctx);
  vm.runInNewContext(planSrc, ctx);
  return { Cartera: ctx.AMG.Cartera, PlanPagos: ctx.AMG.PlanPagos };
}

test('PASO 2 Lab Benchmark & 100% Parity: 200 clients · 5,000 facts · 3,000 sales', async () => {
  const baseCartera = loadSource('docs/cartera.js');
  const basePlan = loadSource('docs/plan-pagos.js');
  const candCartera = transformCarteraSpeed(baseCartera);
  const candPlan = transformPlanPagosSpeed(basePlan);

  const data = buildDataset({ clients: 200, facts: 5000, sales: 3000 });
  const base = loadEnv(baseCartera, basePlan, data);
  const cand = loadEnv(candCartera, candPlan, data);

  const tBase0 = performance.now();
  const basePlans = await base.PlanPagos.estadosDePlanes(data.clientIds, data.now);
  const baseMs = performance.now() - tBase0;

  const tCand0 = performance.now();
  const candPlans = await cand.PlanPagos.estadosDePlanes(data.clientIds, data.now);
  const candMs = performance.now() - tCand0;

  const speedup = baseMs / Math.max(candMs, 0.001);
  console.log(`[PASO 2 LAB BENCHMARK] 200 clients / 5,000 facts / 3,000 sales:`);
  console.log(`  Baseline : ${baseMs.toFixed(1)} ms`);
  console.log(`  Candidate: ${candMs.toFixed(1)} ms (${speedup.toFixed(1)}x faster)`);
  console.log(`  Index stats:`, cand.Cartera._snapshotStats);

  assert.equal(cand.Cartera._snapshotStats.sorts, 1, 'exact 1 sort of todos for all 200 clients');
  assert.equal(cand.Cartera._snapshotStats.dagBuilds, 1, 'exact 1 sales DAG build for all 200 clients');
  assert.equal(cand.Cartera._snapshotStats.hits, 199, '199 cache hits across 200 clients');
  assert.ok(speedup >= 10, `expected >=10x speedup, got ${speedup.toFixed(1)}x (${baseMs.toFixed(1)}ms -> ${candMs.toFixed(1)}ms)`);

  assert.equal(candPlans.length, 200);
  for (let i = 0; i < data.clientIds.length; i++) {
    assert.deepEqual(JSON.parse(JSON.stringify(candPlans[i])), JSON.parse(JSON.stringify(basePlans[i])), `PlanPagos parity mismatch on ${data.clientIds[i]}`);
    const bSal = base.Cartera.calcularSaldo(data.todos, data.clientIds[i], data.ventas);
    const cSal = cand.Cartera.calcularSaldo(data.todos, data.clientIds[i], data.ventas);
    assert.equal(cSal.saldo, bSal.saldo, `Cartera saldo mismatch on ${data.clientIds[i]}`);
    assert.equal(cSal.movimientos.length, bSal.movimientos.length, `Cartera mov count mismatch on ${data.clientIds[i]}`);
    assert.equal(cSal.conflictosAplicacion, bSal.conflictosAplicacion, `Cartera app conflicts mismatch on ${data.clientIds[i]}`);
    assert.equal(cSal.conflictosIdentidadExperimental, bSal.conflictosIdentidadExperimental, `Cartera identity conflicts mismatch on ${data.clientIds[i]}`);
  }
});

test('PASO 2 Lab UI: _pagoIDB memoized per session (preserving _pagoAutorizarCobro) + centavosElegidos/partesElegidas O(1) Map', () => {
  const baseUi = loadSource('docs/plan-pagos-ui.js');
  const candUi = transformPlanPagosUISpeed(baseUi);
  assert.match(candUi, /var _pagoIDBCache = null;/);
  assert.match(candUi, /_pagoAutorizarCobro\(\); \/\/ authorize BEFORE falling back to localStorage or cache/);
  assert.match(candUi, /var pendientePorClave = new Map\(\);/);
  assert.equal(candUi.includes('q("pp-ab-consumos").querySelectorAll(".pp-chip")'), false, 'zero DOM chip scans in centavosElegidos');
  new Function(candUi);
});
