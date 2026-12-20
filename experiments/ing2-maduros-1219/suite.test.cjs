'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const { canonicalize, sha256Canonical, deterministicMovimientoId } = require('./jcs.cjs');
const { parsePlainDate, diffDays, addDays, addMonthsAnchored, plainMonthOf } = require('./plain-date.cjs');
const { reduceMoneyFacts } = require('./money-reducer.cjs');
const { createWriteCoordinator } = require('./write-coordinator.cjs');

// Seeded Mulberry32 PRNG for reproducible property-based fuzzing (0 deps, fast)
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i]; out[i] = out[j]; out[j] = tmp;
  }
  return out;
}

// =========================================================================
// GRAFT 1: Canonical JSON (RFC 8785 JCS) + Deterministic Movement ID
// =========================================================================
test('Graft 1 · RFC 8785 JCS produces identical SHA-256 regardless of nested key order', () => {
  const a = { id: 'h1', datos: { monto: 2000, cliente: 'c1', extra: { z: 1, a: -0, b: [1, undefined, 2] } } };
  const b = { datos: { extra: { a: 0, b: [1, null, 2], z: 1 }, cliente: 'c1', monto: 2000 }, id: 'h1' };

  // Legacy JSON.stringify FAILS (RED proof)
  assert.notEqual(JSON.stringify(a), JSON.stringify(b));

  // RFC 8785 JCS PASSES (GREEN)
  assert.equal(canonicalize(a), canonicalize(b));
  assert.equal(sha256Canonical(a), sha256Canonical(b));
  assert.equal(canonicalize({ b: 2, a: -0, c: undefined }), '{"a":0,"b":2}');
});

test('Graft 1 · deterministicMovimientoId replaces Math.random() with idempotent content ID', () => {
  const movA = { tipo: 'ABONO', fecha: '2026-12-19', clienteId: 'cli-1', monto: 20, metodoPago: 'efectivo' };
  const movB = { metodoPago: 'efectivo', monto: 20, clienteId: 'cli-1', fecha: '2026-12-19', tipo: 'ABONO' };
  const id1 = deterministicMovimientoId(movA);
  const id2 = deterministicMovimientoId(movB);
  assert.equal(id1, id2);
  assert.match(id1, /^mov_[0-9a-f]{16}$/);
  assert.equal(deterministicMovimientoId({ id: 'keep-me', tipo: 'ABONO' }), 'keep-me');
});

// =========================================================================
// GRAFT 2: Pure ISO-8601 YYYY-MM-DD Calendar Math (Zero TZ Drift)
// =========================================================================
test('Graft 2 · Pure YYYY-MM-DD eliminates UTC-5 local shift bug and handles month-end clamping', () => {
  // Verify pure parsing never shifts day in any TZ
  assert.deepEqual(parsePlainDate('2026-10-01'), { y: 2026, m: 10, d: 1 });
  assert.equal(diffDays('2026-10-01', '2026-10-01'), 0);
  assert.equal(diffDays('2026-09-30', '2026-10-01'), 1);
  assert.equal(addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29'); // leap year

  // Non-sticky month-end anniversary clamp
  assert.equal(addMonthsAnchored('2026-01-31', 1, 31), '2026-02-28');
  assert.equal(addMonthsAnchored('2026-01-31', 2, 31), '2026-03-31');
  assert.equal(addMonthsAnchored('2026-01-31', 3, 31), '2026-04-30');
  assert.equal(addMonthsAnchored('2028-01-31', 1, 31), '2028-02-29');
  assert.equal(plainMonthOf('2026-10-01'), '2026-10');

  // If process TZ is UTC-5 (e.g. America/Guayaquil), prove legacy new Date("2026-10-01") would shift!
  const tzOffsetMin = new Date(2026, 9, 1).getTimezoneOffset();
  if (tzOffsetMin > 0) {
    const buggy = new Date('2026-10-01');
    buggy.setHours(0, 0, 0, 0);
    assert.equal(buggy.getDate(), 30, 'Legacy new Date("YYYY-MM-DD") shifts to Sep 30 in UTC-negative TZs');
  }
});

// =========================================================================
// GRAFT 3: Hybrid Yjs G-Set + Deterministic Anti-CRDT Money Reducer (HLC)
// =========================================================================
test('Graft 3 · Prevents double reversal across 2 offline devices (1-of-N deterministic winner)', () => {
  const facts = [
    { opId: 'f1', tipo: 'FIADO', clienteId: 'c1', centavos: 10000, fecha: '2026-12-10', deviceId: 'pc', hlcWallMs: 1000, hlcLogical: 0 },
    { opId: 'a1', tipo: 'ABONO', clienteId: 'c1', centavos: 3000, metodoPago: 'transferencia', fecha: '2026-12-11', deviceId: 'pc', hlcWallMs: 2000, hlcLogical: 0 },
    // Both devices go offline and reverse a1 independently
    { opId: 'rev-devA', tipo: 'DEV_ABONO', clienteId: 'c1', centavos: 3000, reversesReceiptId: 'a1', fecha: '2026-12-12', deviceId: 'devA', hlcWallMs: 3000, hlcLogical: 0 },
    { opId: 'rev-devB', tipo: 'DEV_ABONO', clienteId: 'c1', centavos: 3000, reversesReceiptId: 'a1', fecha: '2026-12-12', deviceId: 'devB', hlcWallMs: 3000, hlcLogical: 0 },
  ];

  const r1 = reduceMoneyFacts(facts);
  const r2 = reduceMoneyFacts(facts.slice().reverse());

  assert.equal(r1.debtByClient.c1, 10000, 'Must NOT double-reverse to 13000');
  assert.equal(r1.appliedReversals.a1, 'rev-devA');
  assert.equal(r1.ledgerBalanced, true);
  assert.equal(r1.stateHash, r2.stateHash);
  assert.ok(r1.exceptions.some((e) => e.code === 'IGNORED_DUPLICATE_REVERSAL' && e.opId === 'rev-devB'));
});

test('Graft 3 · Quarantines late offline facts targeting a closed period (EXTEMPORANEO_POST_CIERRE)', () => {
  const baseFacts = [
    { opId: 'f-oct', tipo: 'FIADO', clienteId: 'c1', centavos: 5000, fecha: '2026-10-15', deviceId: 'pc', hlcWallMs: 1000, hlcLogical: 0 },
    { opId: 'close-oct', tipo: 'CIERRE_MES', mes: '2026-10', deviceId: 'pc', hlcWallMs: 2000, hlcLogical: 0 },
  ];
  const beforeSync = reduceMoneyFacts(baseFacts);

  // Offline device with stale date/clock syncs a late October fact AFTER October was closed
  const withLateFact = baseFacts.concat([
    { opId: 'f-oct-late', tipo: 'FIADO', clienteId: 'c1', centavos: 2500, fecha: '2026-10-20', deviceId: 'iphone-offline', hlcWallMs: 3000, hlcLogical: 0 },
  ]);
  const afterSync = reduceMoneyFacts(withLateFact);

  // October frozen totals are 100% immutable
  assert.deepEqual(afterSync.periodTotals['2026-10'], beforeSync.periodTotals['2026-10']);
  // Quarantined into first open period (2026-11) with explicit audit exception
  assert.equal(afterSync.periodTotals['2026-11'].fiadosCents, 2500);
  assert.equal(afterSync.periodTotals['2026-11'].extemporaneos, 1);
  assert.equal(afterSync.debtByClient.c1, 7500);
  assert.equal(afterSync.ledgerBalanced, true);
  assert.ok(afterSync.exceptions.some((e) => e.code === 'EXTEMPORANEO_POST_CIERRE' && e.postedToYm === '2026-11'));
});

test('Graft 3 · Flags offline credit-limit overdraft and suspicious cross-device human duplicate without losing money', () => {
  const facts = [
    { opId: 'f1', tipo: 'FIADO', clienteId: 'c1', centavos: 6000, fecha: '2026-12-10', deviceId: 'devA', hlcWallMs: 1000, hlcLogical: 0 },
    { opId: 'f2', tipo: 'FIADO', clienteId: 'c1', centavos: 5000, fecha: '2026-12-10', deviceId: 'devB', hlcWallMs: 1050, hlcLogical: 0 },
    // Two clerks on two offline phones record the same $20 cash payment
    { opId: 'a1', tipo: 'ABONO', clienteId: 'c1', centavos: 2000, metodoPago: 'efectivo', fecha: '2026-12-10', deviceId: 'devA', hlcWallMs: 2000, hlcLogical: 0 },
    { opId: 'a2', tipo: 'ABONO', clienteId: 'c1', centavos: 2000, metodoPago: 'efectivo', fecha: '2026-12-10', deviceId: 'devB', hlcWallMs: 2060, hlcLogical: 0 },
  ];
  const res = reduceMoneyFacts(facts, { creditLimits: { c1: 10000 } });
  assert.ok(res.exceptions.some((e) => e.code === 'OFFLINE_CREDIT_LIMIT_OVERDRAFT' && e.debtCents === 11000));
  assert.ok(res.exceptions.some((e) => e.code === 'SUSPICIOUS_HUMAN_DUPLICATE' && e.opId === 'a2'));
  assert.equal(res.debtByClient.c1, 7000); // Both preserved until owner reviews
  assert.equal(res.ledgerBalanced, true);
});

// =========================================================================
// GRAFT 4: Consolidated Web Locks + BroadcastChannel Coordinator
// =========================================================================
test('Graft 4 · WriteCoordinator serializes concurrent writers and broadcasts COMMIT', async () => {
  const events = [];
  const listeners = [];
  const fakeChannel = {
    postMessage(msg) { listeners.forEach((fn) => fn({ data: msg })); },
    addEventListener(_t, fn) { listeners.push(fn); },
    removeEventListener(_t, fn) {
      const idx = listeners.indexOf(fn);
      if (idx >= 0) listeners.splice(idx, 1);
    },
    close() {},
  };

  let active = 0;
  let maxConcurrent = 0;
  const coord = createWriteCoordinator({ locksApi: null, channelFactory: () => fakeChannel });
  coord.onCommit((ev) => events.push(ev.meta));

  await Promise.all([1, 2, 3, 4].map((n) => coord.runExclusive(async () => {
    active++;
    if (active > maxConcurrent) maxConcurrent = active;
    await new Promise((r) => setTimeout(r, 8));
    active--;
    return n;
  }, { step: n })));

  assert.equal(maxConcurrent, 1, 'Exclusive writer must never overlap');
  assert.deepEqual(events.map((e) => e.step), [1, 2, 3, 4]);
  coord.close();
});

// =========================================================================
// GRAFT 5: Stateful Property-Based Fuzzing (2,000 Multi-Device Partition Runs)
// =========================================================================
test('Graft 5 · Stateful property-based fuzzing: 2,000 random multi-device partitions, clock skews & merges', () => {
  const rng = mulberry32(20261219);
  const t0 = performance.now();
  let totalFactsProcessed = 0;

  for (let run = 0; run < 2000; run++) {
    const facts = [];
    const abonoIds = [];
    const days = ['2026-10-05', '2026-10-18', '2026-10-31', '2026-11-03', '2026-11-20', '2026-12-01', '2026-12-19'];
    let wall = 1_700_000_000_000;
    const nOps = 8 + Math.floor(rng() * 14);
    let octClosedAt = null;

    for (let i = 0; i < nOps; i++) {
      // Simulate clock skew up to ±24h across 2 devices
      const skew = Math.floor((rng() - 0.5) * 2 * 86400000);
      wall += 1000 + Math.floor(rng() * 5000);
      const deviceId = rng() < 0.5 ? 'devA' : 'devB';
      const clienteId = rng() < 0.5 ? 'c1' : 'c2';
      const fecha = days[Math.floor(rng() * days.length)];
      const centavos = 1 + Math.floor(rng() * 25000);
      const roll = rng();

      if (roll < 0.12 && octClosedAt === null) {
        octClosedAt = wall;
        facts.push({ opId: `close-${run}-${i}`, tipo: 'CIERRE_MES', mes: '2026-10', deviceId, hlcWallMs: wall, hlcLogical: 0 });
      } else if (roll < 0.52) {
        facts.push({ opId: `f-${run}-${i}`, tipo: 'FIADO', clienteId, centavos, fecha, deviceId, hlcWallMs: wall + skew, hlcLogical: i });
      } else if (roll < 0.82) {
        const opId = `a-${run}-${i}`;
        abonoIds.push({ opId, clienteId, centavos });
        facts.push({ opId, tipo: 'ABONO', clienteId, centavos, metodoPago: rng() < 0.5 ? 'efectivo' : 'transferencia', fecha, deviceId, hlcWallMs: wall + skew, hlcLogical: i });
      } else if (abonoIds.length > 0) {
        const target = abonoIds[Math.floor(rng() * abonoIds.length)];
        facts.push({
          opId: `r-${run}-${i}`,
          tipo: 'DEV_ABONO',
          clienteId: target.clienteId,
          centavos: target.centavos,
          reversesReceiptId: target.opId,
          fecha,
          deviceId,
          hlcWallMs: wall + skew,
          hlcLogical: i,
        });
      }
    }

    // Deliver in original order vs shuffled + duplicated (simulating chaotic Yjs G-Set sync)
    const duplicatedAndShuffled = shuffle(facts.concat(facts.slice(0, Math.ceil(facts.length / 2))), rng);
    const rOrig = reduceMoneyFacts(facts, { creditLimits: { c1: 50000, c2: 50000 } });
    const rChaos = reduceMoneyFacts(duplicatedAndShuffled, { creditLimits: { c1: 50000, c2: 50000 } });

    // Invariant 1: 100% convergence regardless of order or duplicates
    assert.equal(rOrig.stateHash, rChaos.stateHash);
    // Invariant 2: Exact double-entry cent conservation
    assert.equal(rOrig.ledgerBalanced, true);
    assert.equal(rOrig.totalDebe, rOrig.totalHaber);
    // Invariant 3: Sum of period net deltas equals sum of client debts
    const sumDebts = Object.values(rOrig.debtByClient).reduce((a, b) => a + b, 0);
    const sumPeriodNets = Object.values(rOrig.periodTotals).reduce((a, p) => a + p.netDeltaCents, 0);
    assert.equal(sumDebts, sumPeriodNets);

    totalFactsProcessed += duplicatedAndShuffled.length;
  }

  const elapsedMs = performance.now() - t0;
  console.log(`FUZZ_STATS: runs=2000 facts=${totalFactsProcessed} elapsedMs=${elapsedMs.toFixed(1)} throughput=${Math.round((totalFactsProcessed / elapsedMs) * 1000)} facts/sec`);
});

// =========================================================================
// BUDGET CONTRACT: Total gzipped size of all 4 runtime grafts must stay < 10 KB
// =========================================================================
test('Budget contract · All 4 runtime grafts combined stay well under 10 KB gzipped', () => {
  const files = ['jcs.cjs', 'plain-date.cjs', 'money-reducer.cjs', 'write-coordinator.cjs'];
  let totalRaw = 0;
  let totalGz = 0;
  const breakdown = {};
  for (const f of files) {
    const buf = fs.readFileSync(path.join(__dirname, f));
    const gz = zlib.gzipSync(buf, { level: 9 });
    totalRaw += buf.length;
    totalGz += gz.length;
    breakdown[f] = `${buf.length}B raw / ${gz.length}B gz`;
  }
  console.log('SIZE_BUDGET:', JSON.stringify({ totalRaw, totalGz, breakdown }));
  assert.ok(totalGz < 10240, `Expected <10 KB gz, got ${totalGz} bytes`);
});
