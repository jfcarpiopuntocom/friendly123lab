# Photo history Set and exact identity — LAB
Base ba17d77fc30b2bc88f2207ecb309c0cdc37429c0; integrated 8cd9af90c6de11c5b5d083e8049ce5232e1a5fd0.
The real adapter in docs/vista-perchas.js accumulated unique normalized strings using out.indexOf(h). Replace with Set insertion order and spread. For stable arrays of normalized strings, SameValueZero agrees with strict string equality; insertion order gives precisely the first occurrence after reversing Yjs history and appending checkpoints. No reads, writes, priorities, or CAS preconditions removed. Ordinary 4000 generated histories direct and CI, including sparse arrays, duplicates, coercions, cross-shelf isolation, actual adapter use-case input.
Checkpoint recovery used a plain object with inherited keys. A valid checkpoint containing ordinary shelf + constructor caused TypeError inside accumulation and the caught rejection discarded the whole history. Absent constructor in adapter history also failed on inherited function .slice. Use null-prototype checkpoint map and own-property checks with the original falsy fallback for both histories. Under stable JSON snapshots, each accepted exact shelf ID indexes only its own values, in newest-to-oldest order; foreign notebook/namespace and unconfirmed/corrupt snapshots still excluded by original guards. 1500 generated histories against independent Map oracle, 300 ordinary historical parity histories in CI. Synthetic edge IDs only; no claim of UI/API admission or full recovery for all special keys, because other maps and caches remain to audit.
CI 46593372243: two causal REDs on unchanged base (499500 aggregate array lengths scanned vs 0, and valid unrelated shelf evidence lost), 44/44 GREEN including Chromium/WebKit historical recovery, migration, CAS, isolated notebook, product-vs-shelf evidence, minified build and served bundle manifest. Initial workflow omitted browser binaries and expected source hash although only minified file is manifested; corrected gate includes browsers and checks deterministic source build plus served hash. Exact five-file diff reviewed, fast-forward lease/readback confirmed 8cd9af90c6de11c5b5d083e8049ce5232e1a5fd0. Source 90447→90564 (+117 bytes); served bundle 60608→60719 (+111, not double-counted). Set alone -11 chars; net fix prioritized correctness. Frozen 126-source budget 4798344→4716575 (-81769 bytes, 1.7041%); excluding 79915 relocated comments -1854. No whole-app speed, half-codebase, physical Safari or customer-data proof.
Benchmark five alternating samples using performance.now, 100/1000/10000 unique 64-character hashes +20% duplicate references, full ordered output parity. Medians 0.092286→0.015853 ms (5.82x), 6.494872→0.068170 ms (95.27x), 526.064276→1.508511 ms (348.73x). Only history dedup adapter, not total photo recovery. Node synthetic.
Prefix recovery experiment remains separate: [evidence](https://github.com/jfcarpiopuntocom/friendly123lab/blob/d11ee7931ee10bd43e4fb444ffaa373e8ccd2feb/lab/v941-research/PHOTO-RECOVERY-PREFIX-EVIDENCE.md). Actual read ports mutate confirmed IDB cache and can consult photoSha.get, so no proof of omitted suffix effects. No promotion.
Raw benchmark samples:
```json
[
  {
    "n": 100,
    "times": {
      "before": [
        0.12527500000000202,
        0.08610699999999838,
        0.09228600000000142,
        0.08600700000000217,
        0.09702300000000008
      ],
      "after": [
        0.018458000000002528,
        0.014471000000000345,
        0.015852999999999895,
        0.08425400000000138,
        0.015622999999997944
      ]
    }
  },
  {
    "n": 1000,
    "times": {
      "before": [
        6.971905,
        6.659113999999995,
        6.450587000000006,
        6.494872000000001,
        6.449465000000004
      ],
      "after": [
        0.10538600000000287,
        0.06817000000000206,
        0.05685300000000382,
        0.05553200000001368,
        0.07052400000000603
      ]
    }
  },
  {
    "n": 10000,
    "times": {
      "before": [
        762.9571279999998,
        526.0642760000001,
        524.5559780000003,
        537.8201819999999,
        525.7672000000002
      ],
      "after": [
        1.659472999999707,
        1.5085109999999986,
        1.1455970000001798,
        1.003476999999748,
        1.6517009999997754
      ]
    }
  }
]
```
