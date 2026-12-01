# L02 customer recency index — v941 LAB
Base 24b5dcd28f6dc18523801c9c56778d3da551474b; candidate created in separate branch lab/live-v941-l02-customer-recency-1130. Integrated d300f0fdc57f74461c0f02fbb0a29868754001a5 following independent review of source, exact branch diff and gates.
For stable JSON input, the original predicate gives priority to truthy sale.customerId, matching String(customer.id) for a truthy customer.id. Otherwise it requires exactly one matching normalized nonempty name among all customers. Count normalized names once, separate ID and legacy-name maps, and aggregate maximum valid timestamp by key (same upper bound now+300000 and historical reduction initial zero). Sentinel -1 represents matched but no valid date; absent key represents no match. The union of the two disjoint matching sets has maximum equal to max of their individual maxima, preserving pending, unknown and provided recency. No mutation of records. The proof covers the existing predicate on dense stable JSON arrays, not arbitrary accessor side effects or all customer identity policies.
CI 46561475116 and 46561550332 failed an existing extraction harness with nombreClienteNormalizado undefined, fixed by placing the helper inside the historical extracted range. Final CI 46561622421 causal RED repeated sale identity reads then 28/28 GREEN, 6000 histories plus explicit identity, ambiguous name, invalid/future date, truthy ID stringifying to empty and no-work cases. CI 46561848530 2/2 native Tabulator Chromium/WebKit verified row data and displayed recency. Five alternating samples, GC outside timing, same output and ordinary oracle. No physical device or whole-app speed claims. 545 additional source bytes (L19). No production/workshop, real data or Supabase. 
```json
[
  {
    "customers": 100,
    "n": 10000,
    "legacy": false,
    "before": 17.041532000000004,
    "after": 1.7847320000000053,
    "a": [
      17.159076999999996,
      17.041532000000004,
      16.327968,
      18.194930999999997,
      16.20148900000001
    ],
    "b": [
      2.421831999999995,
      1.7847320000000053,
      1.6940960000000018,
      1.823709000000008,
      1.6805459999999925
    ]
  },
  {
    "customers": 1000,
    "n": 10000,
    "legacy": false,
    "before": 141.93455899999998,
    "after": 2.065650000000005,
    "a": [
      141.775461,
      141.93455899999998,
      141.8508240000001,
      143.02381300000002,
      143.72502899999995
    ],
    "b": [
      2.0523699999999963,
      2.5500920000000065,
      2.065650000000005,
      2.0436079999999492,
      2.0759049999999206
    ]
  },
  {
    "customers": 100,
    "n": 1000,
    "legacy": true,
    "before": 198.48327300000005,
    "after": 0.46998999999982516,
    "a": [
      208.14616100000012,
      209.8419899999999,
      198.48327300000005,
      194.961992,
      195.77381300000025
    ],
    "b": [
      0.5032400000000052,
      0.4448930000000928,
      0.46472300000004907,
      0.46998999999982516,
      0.48210900000003676
    ]
  },
  {
    "customers": 300,
    "n": 3000,
    "legacy": true,
    "before": 5135.299596000001,
    "after": 0.9633969999995315,
    "a": [
      5153.985126999999,
      5220.298595999999,
      5111.096094,
      5106.427659000001,
      5135.299596000001
    ],
    "b": [
      0.9940820000010717,
      0.9077740000011545,
      0.9633969999995315,
      1.104036000000633,
      0.9259810000003199
    ]
  }
]
```
