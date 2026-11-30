# L02 expense scope and F27 exact derived cents — LAB v941
Base dc32cd8d9e435fad1d7272c7797b6ec63481cc45. Combined runtime 26ff05ee8e4f3884a975ffecdccb7b4e218274c7.
## Expense index
Reuse existing sales receipt index, general sentinel ALL, scope keys identical to core expense predicate (event occurrence aliases take precedence, general location absent or todas). For fixed stable JSON records partitioned by receipt ID, an unconflicted group contributes only to the scope(s) of its first record. Every conflicting group can affect any scope touched by a relevant copy; all copies retained for every touched scope, or once in the general bucket if any general copy exists. Therefore scoped core sees the same relevant group and conflict evidence as full scan. General groups are disjoint from specific buckets. Anonymous records retained individually. Extra direct references capped at input count, otherwise fallback original scan. Within scope expense sums are exact, unknown absorbing, IDs and warnings sorted, category flag boolean; order change cannot change these outputs for the same accepted multiset. Scope expansion is bounded; per-row general evidence still costs O(scopes × general expense count), unavoidable for returning every general source ID in every row under current output contract. Not a proof for non-JSON getters, arbitrary invalid input, other projections, or actual browser heap.
Direct 5000 histories ×2 modes full parity; another 3500 histories ×2 modes against base, earlier separate index and shared index (with adjustments and edge IDs). Earlier candidate fd850eafdf4c834e085f7bc00209ad467669951e, CI 46498491538 SUCCESS 2/2, separate benchmark with 1% general; no comparison of latency across dissimilar fixtures. Shared variant 8154 vs 9039 characters, 885 fewer than earlier alternative, +544 UTF-8 source bytes vs integrated base. Earlier branch retained; no edits to it. [CI 46534417405](https://github.com/jfcarpiopuntocom/friendly123lab/actions/runs/46534417405): causal RED old 101000 vs 2000 expense entries, 53/53 green, 5000 new generated histories ×2 and original sales/adjustment suites, explicit conflict/general/alias/cap cases, manifest verified. One early test assertion was revised before CI to distinguish a conflicting copy outside the selected period from a relevant copy (still retained globally). Integrated 35679c3a2268ef7d55912b7e9a029e281825a608 conditional non-force, readback.
10k sales +10k expenses; five alternating samples, GC outside time; full projection equality + independent overall expense cents. 500 scopes 0% general: 5832.957→103.605 ms (56.30×), 5010000→20000 entries to core (250.5× fewer). 10% general: 6341.396→1130.906 ms (5.61×), 5010000→519000. Counts are records delivered, not internal row reads. Synthetic Node, not end-to-end latency. Remaining repeated adjustment scans not changed.
## F27 derived totals
Witness M=MAX_SAFE_INTEGER cents, valid sale house share M, returned cost -100 from prior month, direct expense 100: M-(-100)-100=M, prior contribution and houseAfterExpenses null despite all three components safe. New sumCents delegates to existing exact accumulate and seal for these two fields only. Invariant by induction over safe signed cent operands: null absorbing for invalid/unknown; otherwise exact mathematical prefix sum in Number or BigInt; final range test alone determines whether representable. Does not recover components already sealed as null, change per-sale derived profit, rounding, units, tax, API admission, or global F27 status. Direct 1000 boundary ×2 orders and 3000 ordinary differential histories. +102 source bytes. [CI 46534823911](https://github.com/jfcarpiopuntocom/friendly123lab/actions/runs/46534823911): RED causal→55/55; explicit genuine overflow, incomplete coverage, inventory classification and unknown controls; served minified parity/hash. Candidate 0494415101c9eaf6c426aa6ff910f2035b8541f9.
[Combined CI 46535015408](https://github.com/jfcarpiopuntocom/friendly123lab/actions/runs/46535015408): 74/74 Node +2/2 native Chromium/WebKit actual Worker/importScripts loopback only, 8 fixtures ×2 scope modes per engine, including conflicting general expense and exact M contribution, manifest hashes. Integrated 26ff05ee8e4f3884a975ffecdccb7b4e218274c7 and readback. Not physical iPhone or live customer proof.
## L28 controls
[CI 46535283560](https://github.com/jfcarpiopuntocom/friendly123lab/actions/runs/46535283560) 4/4: positive control and three mutants killed by precise assertions (discard conflicting direct copies, exclude all general expenses, reintroduce early range check). Mutations only in memory, clean checkout. Exact finance/core source blobs verified identical to combined branch; permanent test b724f36c31f4effeb61ecd2d1b3351c12ba21167 reads actual integrated source instead of pinned copy. Original test gate used pinned core.
## Budget and scope
126 canonical source paths L19: 4798344→4716544, -81800 bytes (1.70475%); excluding 79915 SW comment relocation -1885. Session +646 bytes vs dc32cd8. Shared index smaller than earlier alternative but not net source deletion vs baseline; no global 100× or 50% claim. No production/workshop, actual data or Supabase traffic. L15 other agents preserved.
## Raw independent benchmark samples
```json
[
  {
    "groups": 10,
    "general": 0,
    "before": 216.76171999999997,
    "after": 104.745633,
    "entriesBefore": 110000,
    "entriesAfter": 20000,
    "t": [
      220.851768,
      229.7987199999999,
      199.16812100000016,
      216.76171999999997,
      199.774312
    ],
    "u": [
      104.745633,
      123.20297600000004,
      95.254952,
      118.55028500000003,
      96.93019900000013
    ]
  },
  {
    "groups": 10,
    "general": 0.1,
    "before": 240.64991100000043,
    "after": 118.74577999999974,
    "entriesBefore": 110000,
    "entriesAfter": 29000,
    "t": [
      260.72673799999984,
      248.56662000000006,
      218.89774899999975,
      222.92445700000007,
      240.64991100000043
    ],
    "u": [
      117.7386919999999,
      116.06910199999993,
      118.74577999999974,
      142.2714149999997,
      123.26103400000011
    ]
  },
  {
    "groups": 100,
    "general": 0,
    "before": 1240.0037679999996,
    "after": 108.78448599999956,
    "entriesBefore": 1010000,
    "entriesAfter": 20000,
    "t": [
      1240.0037679999996,
      1248.3765480000002,
      1234.576411,
      1263.0081800000007,
      1236.9025970000002
    ],
    "u": [
      108.78448599999956,
      124.5635000000002,
      102.31799500000125,
      125.09538499999871,
      101.67043299999932
    ]
  },
  {
    "groups": 100,
    "general": 0.1,
    "before": 1343.152729999998,
    "after": 300.8182859999979,
    "entriesBefore": 1010000,
    "entriesAfter": 119000,
    "t": [
      1356.7199010000022,
      1352.234081999999,
      1328.236449,
      1343.152729999998,
      1340.2123900000006
    ],
    "u": [
      300.15168300000005,
      300.6173400000007,
      300.8182859999979,
      347.70015599999897,
      356.01089499999944
    ]
  },
  {
    "groups": 500,
    "general": 0,
    "before": 5832.957022000002,
    "after": 103.60521200000221,
    "entriesBefore": 5010000,
    "entriesAfter": 20000,
    "t": [
      5832.957022000002,
      5922.275763999998,
      5836.474234000001,
      5831.307197000002,
      5832.941174
    ],
    "u": [
      103.60521200000221,
      124.0472230000014,
      102.93749599999865,
      123.53842799999984,
      101.63428299999941
    ]
  },
  {
    "groups": 500,
    "general": 0.1,
    "before": 6341.395741,
    "after": 1130.9061849999998,
    "entriesBefore": 5010000,
    "entriesAfter": 519000,
    "t": [
      6293.717757000006,
      6378.363647999999,
      6344.620072999998,
      6307.973075999995,
      6341.395741
    ],
    "u": [
      1079.4388520000066,
      1076.6981060000107,
      1130.9061849999998,
      1176.9260760000034,
      1178.8342930000072
    ]
  }
]
```
