# L01/L23 density and ablation — decision

Baseline 86c387228d19d231de6bf0ba5c5626efb15077b7. Integrated reference 7f24a556b81878b08763e886982796093460e908. Exact cartera source 43a1b6ccbe66820ae771ec8139e1c6ffe073f843. Seven synthetic scenarios, five variants, 5 rotated timing samples and 3 independent process peak RSS samples each, full projection equality and independent balance oracle. [CI 46472901343](https://github.com/jfcarpiopuntocom/friendly123lab/actions/runs/46472901343). Raw results in L01-L23-RESULTS.json.

A = replace repeated concatenation with push; B = memoized iterative restoration; AB = both; integrated also includes tuple-safe allocations. A dominates in sparse groups: 16384 singleton mixed-format facts 108.43→39.00ms A only; integrated 38.94ms, peak RSS 114904→99724 KiB. B dominates long restorations: 4096 facts +1500 restoration chain, density4, 168.90→11.39ms B only, integrated 10.66ms, peak RSS 87864→71328 KiB. Dense groups 256 without chain: 19.97→20.96ms integrated; one-run small slowdown, not proof of a systematic regression. Gains do not multiply indiscriminately; benchmark not a live UI, PWA, or physical Safari measurement. Historical allocator change is not independently stressed by this corpus.

## Further candidate — reject promotion

Candidate 9605a0cfc7d71888a368d98fbb0e330311906bbc (+51 source characters): singleton bypass, one partition pass. [CI 46473232889](https://github.com/jfcarpiopuntocom/friendly123lab/actions/runs/46473232889) 2/2 PASS, 4000 seeded histories plus 289 exhaustive (nested,flat) count pairs. Direct execution 2000 histories. Proof: for stable ordinary JSON groups, every record enters exactly the same partition as in the original two filters, preserving each subsequence and group order. Singleton is the same sole record. Selection of greater multiplicity and nested tie winner unchanged. Not a claim of correctness of the original legacy dedupe policy.

| Mixed | Density | Before ms | After ms |
|---|---:|---:|---:|
| false | 1 | 50.940 | 49.412 |
| false | 4 | 43.876 | 44.137 |
| false | 32 | 41.202 | 41.275 |
| false | 256 | 41.419 | 39.762 |
| true | 1 | 52.167 | 50.864 |
| true | 4 | 33.794 | 35.153 |
| true | 32 | 30.091 | 30.983 |
| true | 256 | 29.718 | 31.216 |

Nine alternating samples per variant after warmup, explicit GC outside measurement. Mixed dense groups 256 slowed 29.72→31.22ms, sparse gain ~2.5–3%; cost +51 characters. Insufficient benefit, do not integrate. Preserve branch and test as evidence. No runtime writes in shared research, product/workshop or live services. Raw second experiment samples follow.

```json
[
  {
    "mixed": false,
    "density": 1,
    "before": 50.94025900000008,
    "after": 49.412123000000065,
    "x": [
      50.697614999999985,
      53.82853899999992,
      50.94025900000008,
      51.30259699999999,
      49.75418300000001,
      49.762948999999935,
      49.54751599999997,
      51.986158999999816,
      51.509524000000056
    ],
    "y": [
      50.10167999999999,
      52.205444,
      50.23170300000004,
      47.277451999999926,
      46.88534000000004,
      46.69887099999994,
      50.66866099999993,
      49.412123000000065,
      48.982078999999885
    ]
  },
  {
    "mixed": false,
    "density": 4,
    "before": 43.87590900000009,
    "after": 44.136702000000014,
    "x": [
      42.24231099999997,
      43.52293500000019,
      42.96122500000001,
      43.87590900000009,
      44.18023399999993,
      44.982573,
      44.907342999999855,
      43.13882700000022,
      44.898907000000236
    ],
    "y": [
      44.66725399999996,
      43.90923500000008,
      46.09308800000008,
      46.02947999999992,
      44.136702000000014,
      44.107156999999916,
      43.20370700000012,
      44.73724500000026,
      41.20286800000031
    ]
  },
  {
    "mixed": false,
    "density": 32,
    "before": 41.20153600000003,
    "after": 41.27530300000035,
    "x": [
      36.71328600000015,
      40.06036300000005,
      41.66007200000013,
      41.04565399999956,
      42.76962700000013,
      45.66759400000001,
      45.381558999999925,
      40.81619499999988,
      41.20153600000003
    ],
    "y": [
      40.760401,
      40.87688799999978,
      41.27530300000035,
      40.78016800000023,
      44.15556699999979,
      43.171487999999954,
      44.629353000000265,
      42.46718099999998,
      40.88128700000016
    ]
  },
  {
    "mixed": false,
    "density": 256,
    "before": 41.41905399999996,
    "after": 39.76197599999978,
    "x": [
      40.89895200000001,
      42.428861000000325,
      41.41905399999996,
      41.1865499999999,
      40.22577300000012,
      43.85355500000014,
      41.46968899999956,
      41.70203300000048,
      41.17485800000031
    ],
    "y": [
      38.209135999999944,
      39.20869300000004,
      42.294410999999855,
      39.76197599999978,
      39.29882800000041,
      41.849928999999975,
      41.97626500000024,
      39.57191199999943,
      40.34034800000063
    ]
  },
  {
    "mixed": true,
    "density": 1,
    "before": 52.16723599999932,
    "after": 50.86359900000025,
    "x": [
      48.766959999999926,
      52.284364000000096,
      49.87043200000062,
      52.16723599999932,
      52.27898399999958,
      51.21495499999946,
      48.9250549999997,
      54.26399500000025,
      53.60644600000069
    ],
    "y": [
      50.57677200000035,
      51.639399000000594,
      50.94592299999931,
      50.49133200000051,
      50.86359900000025,
      51.3329760000006,
      51.383701000000656,
      48.523173999999926,
      48.35385700000006
    ]
  },
  {
    "mixed": true,
    "density": 4,
    "before": 33.7940209999997,
    "after": 35.15348200000062,
    "x": [
      29.654482000000826,
      33.272845999999845,
      33.4766980000004,
      35.79589299999952,
      34.711365000000114,
      34.811823000000004,
      36.44153000000006,
      33.58412799999951,
      33.7940209999997
    ],
    "y": [
      35.504689000000326,
      35.15348200000062,
      34.18457099999978,
      34.874942000000374,
      36.60855099999935,
      35.25592300000062,
      36.594616000000315,
      34.307810999999674,
      32.603745999999774
    ]
  },
  {
    "mixed": true,
    "density": 32,
    "before": 30.090919000000213,
    "after": 30.98309699999936,
    "x": [
      31.75158300000021,
      29.870816999999988,
      31.91472799999974,
      30.090919000000213,
      29.707461999999396,
      29.862120999999206,
      28.28777799999989,
      31.225910000000113,
      31.25530500000059
    ],
    "y": [
      30.159185999999863,
      30.98309699999936,
      29.314006000000518,
      31.692863000000216,
      30.51420000000053,
      29.306171999999606,
      31.745952000000216,
      31.9088670000001,
      33.36189299999933
    ]
  },
  {
    "mixed": true,
    "density": 256,
    "before": 29.71816199999921,
    "after": 31.215941000000385,
    "x": [
      28.567309999999452,
      31.737597000000278,
      28.164037000000462,
      29.766521999999895,
      30.122808000000077,
      29.71816199999921,
      29.513308999999936,
      30.233815999999933,
      29.53063100000054
    ],
    "y": [
      32.17293100000006,
      31.809691000000385,
      30.42388099999971,
      31.83006000000023,
      31.215941000000385,
      29.333983999999873,
      29.58387000000039,
      31.625646999999844,
      30.41985300000033
    ]
  }
]
```
