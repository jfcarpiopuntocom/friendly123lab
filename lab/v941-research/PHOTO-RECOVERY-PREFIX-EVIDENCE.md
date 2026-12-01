# Photo recovery prefix experiment — LAB only
Base ba17d77fc30b2bc88f2207ecb309c0cdc37429c0; candidate 5ea1ce6d680396500bcd684ddb532bb9c6eac259.
Original reads every candidate, then selects the first available; for stable read ports returning immutable bytes, the earliest successful index and all subsequent explicit writes/result agree with a prefix scan. 3000 generated histories direct and 3000 in CI, full result and ordered writes, read-prefix, failed reads and CAS negative controls. CI 46592266664 causal RED 2001 vs 1, GREEN 12/12. 10000 history references: 20001→1 mock local/sync read calls when first succeeds; middle 20001→10001; last unchanged. This is read-count reduction, not product speed. Source 6268→5839 bytes, isolated only.
Counterexample: a later read can update external state even when the selected bytes do not change. Real adapter in docs/vista-perchas.js readByHash calls OCFotos.leerPorHash; docs/idb-fotos.js leerHashSoloIdb records or removes cached confirmed IDB evidence, leerPorHash invalidates proof on exception. readSyncByHash may call yjs.fotoSha.get and verify SHA. The original suffix reads can therefore have observable cache/network effects. Not proven redundant; do NOT integrate prefix until a port contract and actual adapter/race proof are established. No production reads, writes, data, or runtime promotion.
Raw samples:
```json
[
  {
    "n": 100,
    "first": 0,
    "samples": {
      "before": [
        {
          "ms": 1.1027429999999967,
          "reads": 201
        },
        {
          "ms": 0.5889570000000006,
          "reads": 201
        },
        {
          "ms": 0.14389200000000102,
          "reads": 201
        },
        {
          "ms": 0.13753299999999768,
          "reads": 201
        },
        {
          "ms": 0.1115039999999965,
          "reads": 201
        }
      ],
      "after": [
        {
          "ms": 0.23352400000000273,
          "reads": 1
        },
        {
          "ms": 0.0466689999999943,
          "reads": 1
        },
        {
          "ms": 0.12733699999999715,
          "reads": 1
        },
        {
          "ms": 0.07711399999999458,
          "reads": 1
        },
        {
          "ms": 0.0571340000000049,
          "reads": 1
        }
      ]
    }
  },
  {
    "n": 100,
    "first": 50,
    "samples": {
      "before": [
        {
          "ms": 0.4998250000000013,
          "reads": 201
        },
        {
          "ms": 0.043013000000001966,
          "reads": 201
        },
        {
          "ms": 0.03637300000000465,
          "reads": 201
        },
        {
          "ms": 0.037214000000005854,
          "reads": 201
        },
        {
          "ms": 0.13980499999999552,
          "reads": 201
        }
      ],
      "after": [
        {
          "ms": 0.11014199999999619,
          "reads": 101
        },
        {
          "ms": 0.06386400000000236,
          "reads": 101
        },
        {
          "ms": 0.024976999999999805,
          "reads": 101
        },
        {
          "ms": 0.024526000000001602,
          "reads": 101
        },
        {
          "ms": 0.02812099999999873,
          "reads": 101
        }
      ]
    }
  },
  {
    "n": 100,
    "first": 100,
    "samples": {
      "before": [
        {
          "ms": 0.08509600000000006,
          "reads": 201
        },
        {
          "ms": 0.03471100000000149,
          "reads": 201
        },
        {
          "ms": 0.037153999999993914,
          "reads": 201
        },
        {
          "ms": 0.03560300000000183,
          "reads": 201
        },
        {
          "ms": 0.034199999999998454,
          "reads": 201
        }
      ],
      "after": [
        {
          "ms": 0.03826600000000013,
          "reads": 201
        },
        {
          "ms": 0.035542999999996994,
          "reads": 201
        },
        {
          "ms": 0.13640099999999933,
          "reads": 201
        },
        {
          "ms": 0.03692399999999907,
          "reads": 201
        },
        {
          "ms": 0.04735000000000156,
          "reads": 201
        }
      ]
    }
  },
  {
    "n": 1000,
    "first": 0,
    "samples": {
      "before": [
        {
          "ms": 0.7519569999999973,
          "reads": 2001
        },
        {
          "ms": 0.5422879999999992,
          "reads": 2001
        },
        {
          "ms": 0.4969719999999995,
          "reads": 2001
        },
        {
          "ms": 1.3568369999999987,
          "reads": 2001
        },
        {
          "ms": 1.089373000000002,
          "reads": 2001
        }
      ],
      "after": [
        {
          "ms": 0.07840600000000109,
          "reads": 1
        },
        {
          "ms": 0.07288700000000148,
          "reads": 1
        },
        {
          "ms": 0.07487100000000169,
          "reads": 1
        },
        {
          "ms": 0.07132499999999453,
          "reads": 1
        },
        {
          "ms": 0.3445469999999986,
          "reads": 1
        }
      ]
    }
  },
  {
    "n": 1000,
    "first": 500,
    "samples": {
      "before": [
        {
          "ms": 0.41618199999999916,
          "reads": 2001
        },
        {
          "ms": 0.4291720000000012,
          "reads": 2001
        },
        {
          "ms": 0.42882099999999923,
          "reads": 2001
        },
        {
          "ms": 0.5103409999999968,
          "reads": 2001
        },
        {
          "ms": 0.4520860000000013,
          "reads": 2001
        }
      ],
      "after": [
        {
          "ms": 0.371337000000004,
          "reads": 1001
        },
        {
          "ms": 0.18796700000000044,
          "reads": 1001
        },
        {
          "ms": 0.18627399999999739,
          "reads": 1001
        },
        {
          "ms": 0.18698499999999996,
          "reads": 1001
        },
        {
          "ms": 0.3589890000000011,
          "reads": 1001
        }
      ]
    }
  },
  {
    "n": 1000,
    "first": 1000,
    "samples": {
      "before": [
        {
          "ms": 0.7110270000000014,
          "reads": 2001
        },
        {
          "ms": 0.5817460000000025,
          "reads": 2001
        },
        {
          "ms": 0.417625000000001,
          "reads": 2001
        },
        {
          "ms": 0.3608210000000014,
          "reads": 2001
        },
        {
          "ms": 0.3613320000000044,
          "reads": 2001
        }
      ],
      "after": [
        {
          "ms": 0.47202500000000214,
          "reads": 2001
        },
        {
          "ms": 0.6329720000000023,
          "reads": 2001
        },
        {
          "ms": 0.569507999999999,
          "reads": 2001
        },
        {
          "ms": 0.2921800000000019,
          "reads": 2001
        },
        {
          "ms": 0.25146099999999905,
          "reads": 2001
        }
      ]
    }
  },
  {
    "n": 10000,
    "first": 0,
    "samples": {
      "before": [
        {
          "ms": 7.7788109999999975,
          "reads": 20001
        },
        {
          "ms": 3.6175149999999974,
          "reads": 20001
        },
        {
          "ms": 3.620148999999998,
          "reads": 20001
        },
        {
          "ms": 4.437392000000003,
          "reads": 20001
        },
        {
          "ms": 6.570180999999991,
          "reads": 20001
        }
      ],
      "after": [
        {
          "ms": 1.0952120000000036,
          "reads": 1
        },
        {
          "ms": 1.157974000000003,
          "reads": 1
        },
        {
          "ms": 1.0013540000000063,
          "reads": 1
        },
        {
          "ms": 1.5532320000000084,
          "reads": 1
        },
        {
          "ms": 1.086429999999993,
          "reads": 1
        }
      ]
    }
  },
  {
    "n": 10000,
    "first": 5000,
    "samples": {
      "before": [
        {
          "ms": 4.36954200000001,
          "reads": 20001
        },
        {
          "ms": 3.0619470000000035,
          "reads": 20001
        },
        {
          "ms": 3.3367120000000057,
          "reads": 20001
        },
        {
          "ms": 2.9980429999999956,
          "reads": 20001
        },
        {
          "ms": 3.5762240000000105,
          "reads": 20001
        }
      ],
      "after": [
        {
          "ms": 2.7536640000000006,
          "reads": 10001
        },
        {
          "ms": 3.3943770000000058,
          "reads": 10001
        },
        {
          "ms": 2.189101999999991,
          "reads": 10001
        },
        {
          "ms": 2.1346419999999995,
          "reads": 10001
        },
        {
          "ms": 1.8293630000000007,
          "reads": 10001
        }
      ]
    }
  },
  {
    "n": 10000,
    "first": 10000,
    "samples": {
      "before": [
        {
          "ms": 4.391815000000008,
          "reads": 20001
        },
        {
          "ms": 5.9478759999999795,
          "reads": 20001
        },
        {
          "ms": 3.224086,
          "reads": 20001
        },
        {
          "ms": 2.8463199999999915,
          "reads": 20001
        },
        {
          "ms": 3.2892520000000047,
          "reads": 20001
        }
      ],
      "after": [
        {
          "ms": 3.771160999999992,
          "reads": 20001
        },
        {
          "ms": 6.3623950000000065,
          "reads": 20001
        },
        {
          "ms": 3.236683999999997,
          "reads": 20001
        },
        {
          "ms": 3.022399000000007,
          "reads": 20001
        },
        {
          "ms": 3.025373000000002,
          "reads": 20001
        }
      ]
    }
  }
]
```
