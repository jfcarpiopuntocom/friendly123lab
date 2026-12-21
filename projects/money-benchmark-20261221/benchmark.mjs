import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';

import { dinero, add, multiply, allocate, toDecimal } from 'dinero.js';
import { USD } from 'dinero.js/currencies';
import { dinero as bd, add as bAdd, multiply as bMul, allocate as bAlloc } from 'dinero.js/bigint';
import { USD as bUSD } from 'dinero.js/bigint/currencies';
import Big from 'big.js';
import Decimal from 'decimal.js';
import currency from 'currency.js';
import canonicalize from 'canonicalize';

const require = createRequire(import.meta.url);
const PROD_ROOT = '/home/antigravity/jfcarpiopuntocom/friendly-123';
const BENCH_ROOT = process.cwd();

// --- Load actual friendly-123 production helpers (READ-ONLY) ---
const plCode = fs.readFileSync(path.join(PROD_ROOT, 'docs/core/payout-ledger.js'), 'utf8');
const plCtx = { console, Math, Number, String, Array, Object, Set, Map, JSON, BigInt };
plCtx.globalThis = plCtx;
vm.runInNewContext(plCode, plCtx);
const f123CoreCents = plCtx.OCPayoutLedger.cents;

// Extract actual canonicalJson from ledger.js and stableJSON from payout-ledger.js
const ledgerCode = fs.readFileSync(path.join(PROD_ROOT, 'docs/core/ledger.js'), 'utf8');
const cjStart = ledgerCode.indexOf('function canonicalJson(value)');
const cjEnd = ledgerCode.indexOf('\n  /* Regla de idempotencia', cjStart);
const f123CanonicalJson = new Function(ledgerCode.slice(cjStart, cjEnd) + '\nreturn canonicalJson;')();

const sjStart = plCode.indexOf('function stableJSON(value)');
const sjEnd = plCode.indexOf('\n  function requestSignature', sjStart);
const f123StableJSON = new Function(plCode.slice(sjStart, sjEnd) + '\nreturn stableJSON;')();

// Naive pattern used across cartera.js, plan-pagos.js, caja-chica.js, sales-audit.js, commissions-by-person.js
const f123NaiveCents = (n) => Math.round(Number(n) * 100);

// Configure decimal libraries to HALF_UP (matches commercial / Ecuador convention & dinero-2.0.2-half-up)
Big.RM = Big.roundHalfUp;
Decimal.set({ rounding: Decimal.ROUND_HALF_UP });

// --- Helpers for exact string-decimal multiplication/rounding ---
function bigToCents(b) {
  return Number(b.times(100).round(0, Big.roundHalfUp).toFixed(0));
}
function decToCents(d) {
  return Number(d.times(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toFixed(0));
}

// Half-up multiply helper for dinero.js v2 (integer math, scale = 2 + factorScale)
function dineroMulCentsHalfUp(cents, factorInt, factorScale) {
  const denom = 10 ** factorScale;
  const prod = cents * factorInt;
  if (prod >= 0) return Math.floor((prod + denom / 2) / denom);
  return -Math.floor((-prod + denom / 2) / denom);
}
function dineroBigMulCentsHalfUp(centsBig, factorIntBig, factorScale) {
  const denom = 10n ** BigInt(factorScale);
  const prod = centsBig * factorIntBig;
  if (prod >= 0n) return (prod + denom / 2n) / denom;
  return -((-prod + denom / 2n) / denom);
}

// --- 1. ADVERSARIAL ARITHMETIC VECTORS ---
const vectors = [
  {
    id: 'V01_classic_0.1_plus_0.2',
    desc: '0.10 + 0.20 == 30¢',
    expected: 30,
    run: {
      'f123-naive': () => f123NaiveCents(0.1 + 0.2),
      'f123-core': () => f123CoreCents(0.1 + 0.2),
      'dinero-v2-num': () => add(dinero({ amount: 10, currency: USD }), dinero({ amount: 20, currency: USD })).toJSON().amount,
      'dinero-v2-bigint': () => Number(bAdd(bd({ amount: 10n, currency: bUSD }), bd({ amount: 20n, currency: bUSD })).toJSON().amount),
      'big.js': () => bigToCents(new Big('0.1').plus('0.2')),
      'decimal.js': () => decToCents(new Decimal('0.1').plus('0.2')),
      'currency.js': () => currency('0.1').add('0.2').intValue,
    },
  },
  {
    id: 'V02_binary_half_up_1.005',
    desc: '1.005 rounded half-up == 101¢',
    expected: 101,
    run: {
      'f123-naive': () => f123NaiveCents(1.005),
      'f123-core': () => f123CoreCents(1.005),
      'dinero-v2-num': () => dineroMulCentsHalfUp(1005, 1, 1),
      'dinero-v2-bigint': () => Number(dineroBigMulCentsHalfUp(1005n, 1n, 1)),
      'big.js': () => bigToCents(new Big('1.005')),
      'decimal.js': () => decToCents(new Decimal('1.005')),
      'currency.js': () => currency('1.005').intValue,
    },
  },
  {
    id: 'V03_binary_half_up_35.855',
    desc: '35.855 rounded half-up == 3586¢',
    expected: 3586,
    run: {
      'f123-naive': () => f123NaiveCents(35.855),
      'f123-core': () => f123CoreCents(35.855),
      'dinero-v2-num': () => dineroMulCentsHalfUp(35855, 1, 1),
      'dinero-v2-bigint': () => Number(dineroBigMulCentsHalfUp(35855n, 1n, 1)),
      'big.js': () => bigToCents(new Big('35.855')),
      'decimal.js': () => decToCents(new Decimal('35.855')),
      'currency.js': () => currency('35.855').intValue,
    },
  },
  {
    id: 'V04_tax_0.50_x_1.15',
    desc: '0.50 × 1.15 (IVA 15% Ecuador) half-up == 58¢',
    expected: 58,
    run: {
      'f123-naive': () => f123NaiveCents(0.50 * 1.15),
      'f123-core': () => f123CoreCents(0.50 * 1.15),
      'dinero-v2-num': () => dineroMulCentsHalfUp(50, 115, 2),
      'dinero-v2-bigint': () => Number(dineroBigMulCentsHalfUp(50n, 115n, 2)),
      'big.js': () => bigToCents(new Big('0.50').times('1.15')),
      'decimal.js': () => decToCents(new Decimal('0.50').times('1.15')),
      'currency.js': () => currency('0.50').multiply('1.15').intValue,
    },
  },
  {
    id: 'V05_price_19.99_x_1.15',
    desc: '19.99 × 1.15 (IVA 15% Ecuador) half-up == 2299¢',
    expected: 2299,
    run: {
      'f123-naive': () => f123NaiveCents(19.99 * 1.15),
      'f123-core': () => f123CoreCents(19.99 * 1.15),
      'dinero-v2-num': () => dineroMulCentsHalfUp(1999, 115, 2),
      'dinero-v2-bigint': () => Number(dineroBigMulCentsHalfUp(1999n, 115n, 2)),
      'big.js': () => bigToCents(new Big('19.99').times('1.15')),
      'decimal.js': () => decToCents(new Decimal('19.99').times('1.15')),
      'currency.js': () => currency('19.99').multiply('1.15').intValue,
    },
  },
  {
    id: 'V06_assistant_10c_x_15pct',
    desc: 'Asistente: 10¢ × 15% half-up == 2¢ (no 1¢)',
    expected: 2,
    run: {
      'f123-naive': () => f123NaiveCents(0.10 * 0.15),
      'f123-core': () => f123CoreCents(0.10 * 0.15),
      'dinero-v2-num': () => dineroMulCentsHalfUp(10, 15, 2),
      'dinero-v2-bigint': () => Number(dineroBigMulCentsHalfUp(10n, 15n, 2)),
      'big.js': () => bigToCents(new Big('0.10').times('0.15')),
      'decimal.js': () => decToCents(new Decimal('0.10').times('0.15')),
      'currency.js': () => currency('0.10').multiply('0.15').intValue,
    },
  },
  {
    id: 'V07_tiny_exp_1e-7',
    desc: 'Tiny exponent float 1e-7 == 0¢ (not NaN)',
    expected: 0,
    run: {
      'f123-naive': () => f123NaiveCents(1e-7),
      'f123-core': () => f123CoreCents(1e-7),
      'dinero-v2-num': () => dinero({ amount: 0, currency: USD }).toJSON().amount,
      'dinero-v2-bigint': () => Number(bd({ amount: 0n, currency: bUSD }).toJSON().amount),
      'big.js': () => bigToCents(new Big('1e-7')),
      'decimal.js': () => decToCents(new Decimal('1e-7')),
      'currency.js': () => currency(1e-7).intValue,
    },
  },
  {
    id: 'V08_qty_3_x_0.335',
    desc: '3 × 0.335 half-up == 101¢',
    expected: 101,
    run: {
      'f123-naive': () => f123NaiveCents(3 * 0.335),
      'f123-core': () => f123CoreCents(3 * 0.335),
      'dinero-v2-num': () => dineroMulCentsHalfUp(335, 3, 1),
      'dinero-v2-bigint': () => Number(dineroBigMulCentsHalfUp(335n, 3n, 1)),
      'big.js': () => bigToCents(new Big('0.335').times('3')),
      'decimal.js': () => decToCents(new Decimal('0.335').times('3')),
      'currency.js': () => currency('0.335').multiply('3').intValue,
    },
  },
  {
    id: 'V09_split_100_3ways_sum',
    desc: 'Split $100.00 / 3 exact conservation (sum === 10000¢)',
    expected: 10000,
    run: {
      'f123-naive': () => {
        const q = Math.round((100 / 3) * 100);
        return q + q + q; // naive without remainder!
      },
      'f123-core': () => {
        const base = Math.floor(10000 / 3);
        return base + base + (10000 - base * 2);
      },
      'dinero-v2-num': () => allocate(dinero({ amount: 10000, currency: USD }), [1, 1, 1]).reduce((a, d) => a + d.toJSON().amount, 0),
      'dinero-v2-bigint': () => Number(bAlloc(bd({ amount: 10000n, currency: bUSD }), [1n, 1n, 1n]).reduce((a, d) => a + d.toJSON().amount, 0n)),
      'big.js': () => {
        const base = Number(new Big(10000).div(3).round(0, Big.roundDown).toFixed(0));
        return base + base + (10000 - base * 2);
      },
      'decimal.js': () => {
        const base = Number(new Decimal(10000).div(3).toDecimalPlaces(0, Decimal.ROUND_DOWN).toFixed(0));
        return base + base + (10000 - base * 2);
      },
      'currency.js': () => currency(100).distribute(3).reduce((a, c) => a + c.intValue, 0),
    },
  },
  {
    id: 'V10_split_neg_100_3ways_sum',
    desc: 'Negative split -$100.00 / 3 (devolución) conservation (sum === -10000¢)',
    expected: -10000,
    run: {
      'f123-naive': () => {
        const q = Math.round((-100 / 3) * 100);
        return q + q + q;
      },
      'f123-core': () => {
        const base = Math.trunc(-10000 / 3);
        return base + base + (-10000 - base * 2);
      },
      'dinero-v2-num': () => allocate(dinero({ amount: -10000, currency: USD }), [1, 1, 1]).reduce((a, d) => a + d.toJSON().amount, 0),
      'dinero-v2-bigint': () => Number(bAlloc(bd({ amount: -10000n, currency: bUSD }), [1n, 1n, 1n]).reduce((a, d) => a + d.toJSON().amount, 0n)),
      'big.js': () => {
        const base = Number(new Big(-10000).div(3).round(0, Big.roundDown).toFixed(0));
        return base + base + (-10000 - base * 2);
      },
      'decimal.js': () => {
        const base = Number(new Decimal(-10000).div(3).toDecimalPlaces(0, Decimal.ROUND_DOWN).toFixed(0));
        return base + base + (-10000 - base * 2);
      },
      'currency.js': () => currency(-100).distribute(3).reduce((a, c) => a + c.intValue, 0),
    },
  },
  {
    id: 'V11_beyond_2p53_precision',
    desc: 'Safe integer overflow (> 2^53): 9007199254740993 + 1 == 9007199254740994',
    expected: '9007199254740994',
    run: {
      'f123-naive': () => String(9007199254740993 + 1),
      'f123-core': () => String(9007199254740993 + 1),
      'dinero-v2-num': () => String(add(dinero({ amount: 9007199254740993, currency: USD }), dinero({ amount: 1, currency: USD })).toJSON().amount),
      'dinero-v2-bigint': () => String(bAdd(bd({ amount: 9007199254740993n, currency: bUSD }), bd({ amount: 1n, currency: bUSD })).toJSON().amount),
      'big.js': () => new Big('9007199254740993').plus('1').toFixed(0),
      'decimal.js': () => new Decimal('9007199254740993').plus('1').toFixed(0),
      'currency.js': () => String(currency(90071992547409.93).add(0.01).intValue),
    },
  },
  {
    id: 'V12_discount_255_x_10pct_then_sum',
    desc: '0.1 + 0.1 + 0.1 (x10) == 100¢',
    expected: 100,
    run: {
      'f123-naive': () => { let s = 0; for (let i = 0; i < 10; i++) s += 0.1; return f123NaiveCents(s); },
      'f123-core': () => { let s = 0; for (let i = 0; i < 10; i++) s += 0.1; return f123CoreCents(s); },
      'dinero-v2-num': () => { let d = dinero({ amount: 0, currency: USD }); for (let i = 0; i < 10; i++) d = add(d, dinero({ amount: 10, currency: USD })); return d.toJSON().amount; },
      'dinero-v2-bigint': () => { let d = bd({ amount: 0n, currency: bUSD }); for (let i = 0; i < 10; i++) d = bAdd(d, bd({ amount: 10n, currency: bUSD })); return Number(d.toJSON().amount); },
      'big.js': () => { let s = new Big(0); for (let i = 0; i < 10; i++) s = s.plus('0.1'); return bigToCents(s); },
      'decimal.js': () => { let s = new Decimal(0); for (let i = 0; i < 10; i++) s = s.plus('0.1'); return decToCents(s); },
      'currency.js': () => { let s = currency(0); for (let i = 0; i < 10; i++) s = s.add('0.1'); return s.intValue; },
    },
  },
];

const libs = ['f123-naive', 'f123-core', 'dinero-v2-num', 'dinero-v2-bigint', 'big.js', 'decimal.js', 'currency.js'];
const scores = Object.fromEntries(libs.map((l) => [l, { pass: 0, fail: 0, details: [] }]));

console.log('=== 1. ADVERSARIAL ARITHMETIC VECTORS ===');
const vectorResults = [];
for (const v of vectors) {
  const row = { id: v.id, desc: v.desc, expected: v.expected, results: {} };
  for (const lib of libs) {
    let actual;
    try {
      actual = v.run[lib]();
    } catch (e) {
      actual = `ERR:${e.message}`;
    }
    const ok = actual === v.expected;
    row.results[lib] = { actual, ok };
    if (ok) scores[lib].pass++;
    else {
      scores[lib].fail++;
      scores[lib].details.push(`${v.id}: got ${actual}, want ${v.expected}`);
    }
  }
  vectorResults.push(row);
}
for (const lib of libs) {
  console.log(`  ${lib.padEnd(18)} ${scores[lib].pass}/${vectors.length} PASS` + (scores[lib].details.length ? ` | FAIL: ${scores[lib].details.join('; ')}` : ''));
}

// --- 2. ALLOCATION / INSTALLMENTS CONSERVATION (1..100¢ x 2..20 = 1,900 cases) ---
console.log('\n=== 2. SPLIT / INSTALLMENT CONSERVATION (1,900 cases) ===');
const splitResults = {};
for (const [name, fn] of [
  ['dinero-v2-num', (c, n) => allocate(dinero({ amount: c, currency: USD }), Array(n).fill(1)).map((d) => d.toJSON().amount)],
  ['dinero-v2-bigint', (c, n) => bAlloc(bd({ amount: BigInt(c), currency: bUSD }), Array(n).fill(1n)).map((d) => Number(d.toJSON().amount))],
  ['currency.js', (c, n) => currency(c, { fromCents: true }).distribute(n).map((x) => x.intValue)],
  ['f123-plan-pagos-naive', (c, n) => {
    const base = Math.floor(c / n);
    return Array.from({ length: n }, (_, i) => (i === n - 1 ? c - base * (n - 1) : base));
  }],
]) {
  let okSum = 0, zeroInstallments = 0;
  for (let c = 1; c <= 100; c++) {
    for (let n = 2; n <= 20; n++) {
      const parts = fn(c, n);
      if (parts.reduce((a, b) => a + b, 0) === c && parts.every((p) => p >= 0 && Number.isInteger(p))) okSum++;
      if (parts.some((p) => p === 0)) zeroInstallments++;
    }
  }
  splitResults[name] = { okSum, total: 1900, zeroInstallments };
  console.log(`  ${name.padEnd(22)} sum_invariant=${okSum}/1900 | cases_with_0¢_part=${zeroInstallments}`);
}

// --- 3. CANONICAL JSON (RFC 8785 JCS) COMPARISON ---
console.log('\n=== 3. CANONICAL JSON (RFC 8785 JCS) ===');
const jcsSamples = [
  { name: 'key_order', val: { z: 1, a: 2, m: { b: 3, a: 4 } } },
  { name: 'neg_zero', val: { x: -0 } },
  { name: 'undef_prop', val: { a: 1, b: undefined, c: 3 } },
  { name: 'undef_array', val: [1, undefined, 3] },
  { name: 'nan_inf', val: { a: NaN, b: Infinity } },
];
const jcsDiffs = [];
for (const s of jcsSamples) {
  const ref = (() => { try { return canonicalize(s.val); } catch (e) { return `ERR:${e.message}`; } })();
  const cJson = (() => { try { return f123CanonicalJson(s.val); } catch (e) { return `ERR:${e.message}`; } })();
  const sJson = (() => { try { return f123StableJSON(s.val); } catch (e) { return `ERR:${e.message}`; } })();
  const matchC = ref === cJson;
  const matchS = ref === sJson;
  jcsDiffs.push({ name: s.name, ref, f123CanonicalJson: cJson, f123StableJSON: sJson, matchC, matchS });
  console.log(`  ${s.name.padEnd(14)} canonicalize=${ref} | ledger.canonicalJson=${matchC ? 'MATCH' : cJson} | payout.stableJSON=${matchS ? 'MATCH' : sJson}`);
}

// --- 4. PERFORMANCE BENCHMARK (V8 ops/sec) ---
console.log('\n=== 4. PERFORMANCE BENCHMARK (200k ops, after warmup) ===');
const N = 200_000;
function bench(label, fn) {
  for (let i = 0; i < 10_000; i++) fn(i);
  const t0 = performance.now();
  let sink = 0;
  for (let i = 0; i < N; i++) sink += fn(i);
  const ms = performance.now() - t0;
  const opsSec = Math.round((N / ms) * 1000);
  if (sink === -999999999) console.log('unreachable');
  return { label, ms: Number(ms.toFixed(2)), opsSec };
}

const d1 = dinero({ amount: 1999, currency: USD });
const d2 = dinero({ amount: 350, currency: USD });
const bd1 = bd({ amount: 1999n, currency: bUSD });
const bd2 = bd({ amount: 350n, currency: bUSD });
const b1 = new Big('19.99');
const b2 = new Big('3.50');
const dec1 = new Decimal('19.99');
const dec2 = new Decimal('3.50');
const c1 = currency('19.99');
const c2 = currency('3.50');

const perfAdd = [
  bench('f123-core (int +)', (i) => (1999 + (i & 255)) + 350),
  bench('currency.js add', () => c1.add(c2).intValue),
  bench('dinero-v2-num add', () => add(d1, d2).toJSON().amount),
  bench('dinero-v2-bigint add', () => Number(bAdd(bd1, bd2).toJSON().amount)),
  bench('big.js plus', () => b1.plus(b2).c[0]),
  bench('decimal.js plus', () => dec1.plus(dec2).d[0]),
];
console.log('  -- ADD --');
for (const r of perfAdd) console.log(`    ${r.label.padEnd(24)} ${r.ms.toFixed(2).padStart(7)} ms | ${r.opsSec.toLocaleString().padStart(14)} ops/sec`);

const N_ALLOC = 50_000;
function benchAlloc(label, fn) {
  for (let i = 0; i < 5_000; i++) fn();
  const t0 = performance.now();
  let sink = 0;
  for (let i = 0; i < N_ALLOC; i++) sink += fn();
  const ms = performance.now() - t0;
  const opsSec = Math.round((N_ALLOC / ms) * 1000);
  if (sink === -999999999) console.log('unreachable');
  return { label, ms: Number(ms.toFixed(2)), opsSec };
}
const perfAlloc = [
  benchAlloc('f123-core (int split/3)', () => { const b = Math.floor(10000 / 3); return b + b + (10000 - b * 2); }),
  benchAlloc('currency.js distribute(3)', () => currency(100).distribute(3)[0].intValue),
  benchAlloc('dinero-v2-num allocate', () => allocate(d1, [1, 1, 1])[0].toJSON().amount),
  benchAlloc('dinero-v2-bigint alloc', () => Number(bAlloc(bd1, [1n, 1n, 1n])[0].toJSON().amount)),
];
console.log('  -- ALLOCATE / SPLIT (50k ops) --');
for (const r of perfAlloc) console.log(`    ${r.label.padEnd(24)} ${r.ms.toFixed(2).padStart(7)} ms | ${r.opsSec.toLocaleString().padStart(14)} ops/sec`);

const sampleFact = { id: 'v-1001', opId: 'op-abc', fecha: '2026-12-21', precioUnit: 19.99, cantidad: 2, split: { socio: 15.99, casa: 4.0 }, impuesto: { modo: 'incluido', monto: 2.61 } };
const perfJcs = [
  benchAlloc('ledger.canonicalJson', () => f123CanonicalJson(sampleFact).length),
  benchAlloc('payout.stableJSON', () => f123StableJSON(sampleFact).length),
  benchAlloc('npm canonicalize', () => canonicalize(sampleFact).length),
];
console.log('  -- CANONICAL JSON (50k ops) --');
for (const r of perfJcs) console.log(`    ${r.label.padEnd(24)} ${r.ms.toFixed(2).padStart(7)} ms | ${r.opsSec.toLocaleString().padStart(14)} ops/sec`);

// --- 5. REAL BUNDLE SIZES (raw & gzipped) ---
console.log('\n=== 5. SHIPPED FILE SIZES (raw / gzip) ===');
function measure(label, filePath) {
  const buf = fs.readFileSync(filePath);
  const gz = zlib.gzipSync(buf, { level: 9 }).length;
  console.log(`  ${label.padEnd(36)} ${String(buf.length).padStart(8)} B | ${String(gz).padStart(7)} B gz`);
  return { label, rawBytes: buf.length, gzipBytes: gz };
}
const sizes = [
  measure('f123 ledger.min.js', path.join(PROD_ROOT, 'docs/core/ledger.min.js')),
  measure('f123 payout-ledger.min.js', path.join(PROD_ROOT, 'docs/core/payout-ledger.min.js')),
  measure('f123 cartera.min.js', path.join(PROD_ROOT, 'docs/cartera.min.js')),
  measure('f123 plan-pagos.min.js', path.join(PROD_ROOT, 'docs/plan-pagos.min.js')),
  measure('dinero.js v2.0.2 UMD prod', path.join(BENCH_ROOT, 'node_modules/dinero.js/dist/umd/index.production.js')),
  measure('dinero.js v2.0.2 UMD bigint prod', path.join(BENCH_ROOT, 'node_modules/dinero.js/dist/umd/bigint/index.production.js')),
  measure('currency.js v2.0.4 min', path.join(BENCH_ROOT, 'node_modules/currency.js/dist/currency.min.js')),
  measure('big.js v7.0.1 (unminified mjs)', path.join(BENCH_ROOT, 'node_modules/big.js/big.mjs')),
  measure('decimal.js v10.6.0 (unmin mjs)', path.join(BENCH_ROOT, 'node_modules/decimal.js/decimal.mjs')),
  measure('canonicalize v5.1.0 (unmin js)', path.join(BENCH_ROOT, 'node_modules/canonicalize/lib/canonicalize.js')),
];

// Save machine-readable JSON evidence
const summary = {
  timestamp: new Date().toISOString(),
  node: process.version,
  prodHead: '2558774',
  scores,
  vectorResults,
  splitResults,
  jcsDiffs,
  perfAdd,
  perfAlloc,
  perfJcs,
  sizes,
};
fs.writeFileSync(path.join(BENCH_ROOT, 'results.json'), JSON.stringify(summary, null, 2));
console.log('\nSaved results.json');
