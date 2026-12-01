# H6 bounded hash verification — v941 LAB
Base 0841d258348609fbd4a934dfb4bb67ad4966bc19, integrated 7d712417906fe58f906615df6d9eedeefa82c05a.
## Invariant
Structural author/sequence/link validation is unchanged and precedes hashing. For stable finite JSON records and deterministic digest outcomes, each 64-element window computes the same canonical hash predicate as the full Promise.all. Promise.all preserves input order within a window, and windows are visited in increasing order, so the first failed predicate and rejection reason agree with the old validator. If all windows pass, every fact was checked exactly once. At most 64 digest operations can be outstanding (local verifier only); no later window is launched after a mismatch. The hash algorithms, weak legacy compatibility, canonical fields, and read-only contract are unchanged. Not a proof of hash authenticity, licence isolation, concurrent mutation of input, physical storage quota, or writer-side resource usage. Caller uses a stable snapshot. No hash rewrite, data deletion, or network.
## Evidence
CI 46559713448: new properties passed, 2/22 historical regression tests failed because source SHA d303b687... was absent from shallow checkout. Recovered exact product oracle read-only, not skipped. Also removed 5 redundant Promise.resolve wrappers after async conversion; net +7 source bytes. CI 46559825754: RED causal concurrency 2048 unbounded; 22/22 GREEN, 240 mixed histories, immutable input, missing crypto, weak parity, failure priority and early stop. 10,000 synthetic SHA256 facts with 2 KiB marker: three fresh-process runs per variant, GC before timer, median outstanding 10000→64, RSS 194176→147948 KiB, time 328.427→297.644ms. RSS includes whole Node process and corpus, not physical device heap.
CI 46560032271 10/10 native Chromium/WebKit, actual readonly IDB dashboard read, cap 64 on 257 facts, corrupted fact at index130 rejected with 192 digests launched, no customer data. Manifest verified. Guarded fast-forward readback 7d712417906fe58f906615df6d9eedeefa82c05a. Physical Safari/PWA remains unverified. No workshop/main/Supabase writes.
## Raw samples
```json
[
  {
    "variant": "base",
    "n": 10000,
    "ms": 314.00181699999996,
    "peak": 10000,
    "peakRSSKiB": 194176
  },
  {
    "variant": "candidate",
    "n": 10000,
    "ms": 292.754146,
    "peak": 64,
    "peakRSSKiB": 147948
  },
  {
    "variant": "candidate",
    "n": 10000,
    "ms": 297.643551,
    "peak": 64,
    "peakRSSKiB": 147756
  },
  {
    "variant": "base",
    "n": 10000,
    "ms": 347.0863939999999,
    "peak": 10000,
    "peakRSSKiB": 194236
  },
  {
    "variant": "base",
    "n": 10000,
    "ms": 328.42672500000003,
    "peak": 10000,
    "peakRSSKiB": 194012
  },
  {
    "variant": "candidate",
    "n": 10000,
    "ms": 298.550506,
    "peak": 64,
    "peakRSSKiB": 148300
  }
]
```
