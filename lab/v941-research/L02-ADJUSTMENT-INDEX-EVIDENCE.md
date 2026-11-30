# L02 — historical adjustment scope index
Base 81e668c36dc90d6ee28e0ef650d6a959b881d76d; integrated runtime 4b049b128000cd6d062cf57b260d1b9ad2831201.
## Contract and proof
Each scoped businessResult admits an adjustment only through its referenced sale; conflict relevance is existence of at least one referenced sale candidate in scope with an adjustment date relevant to period. Index all sale candidates by String(id), use existing scope key and String(ventaId||'') semantics. Historical/deleted/anulled/conflicting sales are retained as evidence. For every adjustment identity class (including anonymous singletons), put all its copies in each scope in the union of linked-sale candidate scopes. If scope is absent from union, no member can satisfy scoped relevance or affect accepted scoped adjustment, hence omission preserves result. If scope is present, full class is retained so duplicate identity, conflict predicate and accepted amount are unchanged. Global result sees untouched input. No reliance on order because signed-cent accumulation is exact, unknown absorbing, warning and source ID outputs sorted. Proof assumes stable JSON records, existing receipt identity and scope rules, not correctness of all legacy policies. Empty-string sale ID alias and prior sales cap fallback keep original adjustment scan. Shared recordsByScope handles scalar and multiple keys; checks extra references while adding keys, so for non-general records bucket references <=2N (input count N), or fallback. Sale scope map itself O(sales); general expense output remains scope-dependent. No persisted index or data mutation.
## Verification
6000 direct generated histories ×2 modes full parity. Same 6000 histories ×2 in CI, immutable input, conflicting adjustment IDs across historical sale scopes, explicit orphan and cap cases; one new mutant drops later same-ID adjustment, detected. Existing L28 mutation anchors updated for refactored shared index, properties retained. [CI 46539008196](https://github.com/jfcarpiopuntocom/friendly123lab/actions/runs/46539008196) RED causal 101000 vs 2000 adjustment inputs; GREEN 62/62, manifest hash verified. 10k sales +10k adjustments, half of sales in prior month; full projection and independent -1000000 cents adjustment oracle; 5 alternating samples GC outside timer. Counts are entries delivered to core, not internal reads. No-adjustment direct Date.now probe with 100 scopes, 5% general expenses, medians 70→72ms (1000 sales), 704→684ms (10000 sales), 5 samples; not independent CI or rigorous nonregression proof.
Native first [46539236789](https://github.com/jfcarpiopuntocom/friendly123lab/actions/runs/46539236789) failed 0/2 due to shifted fixture indices for two previous assertions. Corrected indices without dropping assertions. [46539295683](https://github.com/jfcarpiopuntocom/friendly123lab/actions/runs/46539295683) SUCCESS 2/2 actual Worker Chromium/WebKit over loopback, 12 fixtures ×2 modes per engine, includes history/conflict/cap/1000 adjustments plus previous fixtures. Exact core/finance/worker blobs matched candidate; retained native test and guarded fast-forward verified readback 4b049b128000cd6d062cf57b260d1b9ad2831201. No physical Safari/PWA or end-to-end UI proof.
## Source budget
+1020 UTF-8 source bytes. L19 frozen 126 source paths 4798344→4717564, -80780 (1.6835%), excluding SW comment relocation -865 bytes. No net code deletion this session. No global 100× or half codebase claim. No production/workshop, real data, Supabase or other agents' reserved L15.
## Raw benchmark samples
```json
[
  {
    "groups": 10,
    "before": 143.27250800000002,
    "after": 73.45398399999999,
    "entriesBefore": 110000,
    "entriesAfter": 20000,
    "t": [
      145.616065,
      143.27250800000002,
      132.563761,
      154.34367999999995,
      134.12787200000002
    ],
    "u": [
      65.89572199999998,
      74.66734599999995,
      64.53643999999997,
      81.56399699999997,
      73.45398399999999
    ]
  },
  {
    "groups": 100,
    "before": 853.709038,
    "after": 67.06327600000031,
    "entriesBefore": 1010000,
    "entriesAfter": 20000,
    "t": [
      868.126221,
      857.8457540000004,
      841.9482859999998,
      853.709038,
      846.6594160000004
    ],
    "u": [
      67.06327600000031,
      65.12962199999993,
      67.1279340000001,
      76.21176100000048,
      66.90150999999969
    ]
  },
  {
    "groups": 500,
    "before": 3887.0477189999983,
    "after": 74.65497000000323,
    "entriesBefore": 5010000,
    "entriesAfter": 20000,
    "t": [
      3895.083466,
      3872.7774240000017,
      3874.7023630000003,
      3887.0477189999983,
      3893.2150619999993
    ],
    "u": [
      69.5143509999998,
      67.99291900000026,
      77.98773000000074,
      74.65497000000323,
      80.37724100000196
    ]
  }
]
```
