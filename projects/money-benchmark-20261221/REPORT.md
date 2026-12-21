# Money System Benchmark — `friendly-123` vs Global Libraries (2026-12-21)

- **Environment:** Node `v22.23.5` (Linux VM, V8)
- **Production baseline read-only:** `friendly-123` HEAD `2558774` (**unmodified**)
- **Harness:** [`benchmark.mjs`](./benchmark.mjs)
- **Raw output:** [`results.json`](./results.json)
- **Reproduce:** `node benchmark.mjs` inside `friendly123lab/projects/money-benchmark-20261221/`

## 1. Adversarial Arithmetic Vectors (12 cases)

| Implementation | Score | Failures |
|---|---|---|
| `f123-naive` (`Math.round(Number(n)*100)`) | **6/12** | `1.005`→100, `35.855`→3585, `0.50×1.15`→57, split `100/3`→9999, split `-100/3`→-9999, `>2^53` |
| `currency.js` v2.0.4 | **10/12** | `3×0.335`→102 (pre-rounds operand to 34¢ before ×3), `>2^53`→9007199254740996 |
| `f123-core` (`OCPayoutLedger.cents`) | **11/12** | `>2^53`→9007199254740992 |
| `dinero.js` v2.0.2 (number) | **11/12** | `>2^53`→9007199254740992 |
| **`dinero.js` v2.0.2 (bigint)** | **12/12** | None |
| **`big.js` v7.0.1** (HALF_UP) | **12/12** | None |
| **`decimal.js` v10.6.0** (HALF_UP) | **12/12** | None |

## 2. Split / Installment Conservation (1,900 cases: 1–100¢ × 2–20 installments)

All tested implementations (`dinero-v2-num`, `dinero-v2-bigint`, `currency.js`, `f123-plan-pagos-naive`) conserve sum on **1900/1900** cases; **190** cases produce at least one `0¢` installment when `cents < n` (expected F01 policy question, not arithmetic bug).

## 3. Canonical JSON (RFC 8785 JCS)

| Case | `canonicalize` v5.1.0 | `ledger.canonicalJson` | `payout-ledger.stableJSON` |
|---|---|---|---|
| `key_order` | `{"a":2,"m":{"a":4,"b":3},"z":1}` | MATCH | MATCH |
| `neg_zero` | `{"x":0}` | MATCH | MATCH |
| `undef_prop` | `{"a":1,"c":3}` | MATCH | **BROKEN:** `{"a":1,"b":undefined,"c":3}` (invalid JSON) |
| `undef_array` | `[1,null,3]` | MATCH | **BROKEN:** `[1,,3]` (invalid JSON) |
| `nan_inf` | throws `NaN is not allowed` | `{"a":null,"b":null}` | `{"a":null,"b":null}` |

## 4. V8 Performance (after warmup)

| Operation | Library | Time (ms) | Throughput (ops/sec) |
|---|---|---|---|
| ADD (200k) | `f123-core` (int +) | 2.26 | 88,615,441 |
| ADD (200k) | `big.js` plus | 27.50 | 7,271,630 |
| ADD (200k) | `decimal.js` plus | 63.85 | 3,132,406 |
| ADD (200k) | `dinero-v2-bigint` add | 144.47 | 1,384,347 |
| ADD (200k) | `dinero-v2-num` add | 152.13 | 1,314,650 |
| ADD (200k) | `currency.js` add | 268.43 | 745,082 |
| ALLOCATE (50k) | `f123-core` (int split/3) | 1.43 | 34,953,376 |
| ALLOCATE (50k) | `dinero-v2-bigint` alloc | 204.68 | 244,284 |
| ALLOCATE (50k) | `dinero-v2-num` allocate | 220.31 | 226,952 |
| ALLOCATE (50k) | `currency.js` distribute(3) | 258.95 | 193,084 |
| JCS (50k) | `npm canonicalize` | 258.22 | 193,634 |
| JCS (50k) | `ledger.canonicalJson` | 285.42 | 175,179 |
| JCS (50k) | `payout.stableJSON` | 296.35 | 168,721 |

## 5. Shipped File Sizes (raw / gzip level 9)

| File | Raw (B) | Gzip (B) |
|---|---|---|
| `currency.js` v2.0.4 min | 2,400 | 1,139 |
| `canonicalize` v5.1.0 (unmin) | 7,145 | 2,322 |
| `f123 plan-pagos.min.js` | 15,081 | 4,521 |
| `f123 payout-ledger.min.js` | 17,330 | 5,101 |
| `dinero.js` v2.0.2 UMD bigint prod | 19,239 | 5,204 |
| `dinero.js` v2.0.2 UMD prod | 19,041 | 5,259 |
| `big.js` v7.0.1 (unmin mjs) | 24,311 | 6,852 |
| `f123 ledger.min.js` | 21,058 | 6,903 |
| `f123 cartera.min.js` | 43,280 | 11,939 |
| `decimal.js` v10.6.0 (unmin mjs) | 127,787 | 32,041 |

## Verdict for `friendly123workshop`

1. **Drop `currency.js`** (fails `3 × 0.335`, slowest on add/alloc).
2. **Standardize on `dinero.js` v2.0.2 (`bigint` build)** OR keep `f123-core` integer cents for hot paths + `big.js` at decimal-string boundaries (taxes, percentages, discounts, unit-price × qty). `dinero-v2-bigint` beats `dinero-v2-num` in exactness (12/12 vs 11/12), speed, **and** gzipped size (5,204 B vs 5,259 B full UMD prod).
3. **Fix `payout-ledger.js` `stableJSON()`** (produces invalid JSON on `undefined` properties/array items) by reusing `ledger.js` `canonicalJson()` or vendoring `canonicalize` (~2.3 KB gz unmin, fastest of the three).
4. **Do NOT replace `OCLedger` / `OCPayoutLedger`** with server-side ledgers (TigerBeetle/Formance/Blnk).
5. **Kill `f123-naive` (`Math.round(Number(n)*100)`)** across `sales-audit.js`, `cartera.js`, `plan-pagos.js`, `caja-chica.js`, `commissions-by-person.js` — that pattern is where the real 1¢ drift bugs live (6/12 PASS).
