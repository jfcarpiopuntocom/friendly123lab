# L02 / L20 / F12 local dashboard — LAB v941
Base 0352dc1858ad321c088a50bd2c22e347b0d49a83. Port on concurrent e001f97e999a40ea07b91c1649d88a20ebe5014f, without modifying its backend blobs. Combined L02/L20 5af909615fcc6c0e8f00c4f2b2ba88423a448b77; F12 integrated 7343c1af7c18b9feeaa9b2dce8bf974e2d48d2d2.
## L02 and L20
For a fixed stable JSON snapshot, explicit month and deterministic date formatting, cmFilasDesde computes the same ordered rows per invocation. Partition ALL rows by String(ubicacionId||''); a bucket preserves the original subsequence for the former per-rack filter. cmSaldos reads rather than mutates rows. Therefore reusing a bucket preserves all per-rack outputs, including rows with absent commission percentage, adjustment, and cancellation credit. Original global grouping remains unchanged. One call replaces G+1 calls when ledger available; no global claim about other quadratic loops. Direct 4000 synthetic histories x2 modes using mocked projection. CI 46568492663 26/26 but wrong compiler yielded no updated dashboard bundle. CI 46568556324 causal RED 101 vs 1, 26/26 green, real cmFilasDesde and cmSaldos, 4000 histories x2 modes, mutation dropping non-commission rows caught. Benchmark 1000 sales+1000 obligations, fixed month date stub, 3 alternating samples, GC outside timer; exact full liquidation equality. 250 racks 3159.625→31.961ms, 98.86x. No whole-dashboard or device latency claim. CI 46568699206 2/2 actual Chromium/WebKit full extracted datosDesdeLocal, real ledger, fixed clock, fixtures 0/30/300 sales, return. L20 removes dead local variables entra, sale, nHoy and one date conversion per non-cancelled sale; no read outside the deleted statements, pure result daily remains. Port CI 46568973322 27/27 +2/2 real engine tests comparing 3 variants; removed date call count exactly N, full output same. Manifest and backend preserved, conditional fast-forward. L02 +30, L20 -156 characters, net -126.
## F12
Witness (month,rack,payee) = ('2026-11','a|b','c') and ('2026-11','a','b|c'). Both join('|') produce same key, 100+200 cents incorrectly assigned to first identity, reversing input assigns all 300 to other. Actual cmSaldos source direct. New key JSON.stringify(tuple.map(String)) uses previous falsy fallback and string coercion. For 3 strings, JSON.parse is left inverse; equal encodings imply component-wise equality. Thus no delimiter-induced cross-tuple merge in this projection, while same normalized tuple retains old first-occurrence and accumulation behavior. Not proof for other grouping sites, identity aliases, numeric-vs-string normalization, amount overflow, or admission via UI/API. No original records rewritten. Initial connector disconnect before branch creation, verified absent and retried. CI 46569389619 RED 1 vs 2 rows, 15/15 green +2/2 native ordinary dashboard reconstructions; 3000 ordinary complete differential histories, 1000 collision pairs x2 orders, mutation restoring delimiter caught. Direct Date.now probe 10k ordinary rows median 4→4ms (5 samples, coarse resolution; not a performance guarantee). Manifest verified, conditional fast-forward 7343c1af7c18b9feeaa9b2dce8bf974e2d48d2d2. F12 global remains open. No live/Workshop, customer data, real Supabase traffic, or hardware Safari.
## Budget
L19 frozen canonical paths: 4798344→4717433, net -80911 bytes (1.6862%); excluding 79915 relocated SW comments -996. Includes concurrent changes; not attributed solely to this turn. Four goals in progress.
## Raw L02 benchmark
```json
[
  {
    "groups": 10,
    "n": 1000,
    "before": 184.21048400000018,
    "after": 20.60960100000011,
    "callsBefore": 11,
    "callsAfter": 1,
    "samples": [
      [
        184.19017600000006,
        184.21048400000018,
        184.45282599999973
      ],
      [
        21.032540000000154,
        19.83606000000009,
        20.60960100000011
      ]
    ]
  },
  {
    "groups": 100,
    "n": 1000,
    "before": 1188.5927030000003,
    "after": 24.527500000000146,
    "callsBefore": 101,
    "callsAfter": 1,
    "samples": [
      [
        1188.5927030000003,
        1186.2700239999995,
        1189.0591479999994
      ],
      [
        24.527500000000146,
        24.220126000000164,
        24.724740999999995
      ]
    ]
  },
  {
    "groups": 250,
    "n": 1000,
    "before": 3159.6252490000006,
    "after": 31.960674999998446,
    "callsBefore": 251,
    "callsAfter": 1,
    "samples": [
      [
        3159.6252490000006,
        3253.7622669999982,
        3063.0113459999993
      ],
      [
        31.784787000000506,
        31.960674999998446,
        32.33825100000104
      ]
    ]
  }
]
```
