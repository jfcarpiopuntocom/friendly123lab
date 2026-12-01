# Incremental photo DOM index — LAB
Base 9c2adbdefe89806a38dff5107b51a6debb17b73f; candidate eeec4c9bd4bcbd7c60eb50c7444d8774fc34d423.
Original pintarFotosPerchas queries static NodeList then rebuilds Array.from and finds first matching dataset for every shelf with cached photo. First eager Map variant 075d3ac90c0aad4a746f51bf072a1b3f49d73f8b passed CI 46687664700 5/5 but adds 1000 dataset reads for empty-photo 1000-node fixture (old 0) and for first-only photo (old 1). Rejected eager variant before integration. Incremental cursor indexes only the prefix needed. Invariant after visiting k nodes: for every ID present in prefix [0,k), Map holds first matching node in that prefix. Initially empty; each increment inserts only absent key. If queried id present, its global first match is already known; otherwise advance until found or exhausted. Cursor never retreats and every node read at most once. For a static node list and stable dataset values during synchronous render, exact selected nodes, writes, duplicate first-match behavior and stale generation guard preserved. This is not a proof for reentrant custom elements or arbitrary synchronous mutations of dataset attributes.
Direct 3000 generated traces, same writes and <=nodes reads. 1000 nodes: no photos 0 reads, first-only 1, sixth-only 6, all 1000 (old 500500). CI 46687848151: causal RED 500500 !=1000, GREEN 6/6 incl 3000 histories, sparse guards, 300 real DOM histories per Chromium/WebKit and isolated mutation benchmark. Detached fixture with synthetic 1x1 data URL, 5 alternating samples, node creation excluded; not image decoding, layout, storage, end-to-end performance or physical Safari. 2000 nodes Chromium median 580.5→2.6ms (223.27x), WebKit 299→6ms (49.83x), WebKit timer resolution coarse. No real customer data or external network. Combined gate 46688444783 for integration with checkpoint context fix; not counted as integrated until that gate and branch head verified.
Raw independent samples:
```json
[
  {
    "engine": "Chromium",
    "histories": 300,
    "measurements": [
      {
        "n": 100,
        "samples": {
          "before": [
            5.099999999976717,
            1.6000000000349246,
            1.7000000000116415,
            1.599999999976717,
            1.599999999976717
          ],
          "after": [
            0.20000000001164153,
            0.09999999997671694,
            0.09999999997671694,
            0.20000000001164153,
            0.20000000001164153
          ]
        }
      },
      {
        "n": 500,
        "samples": {
          "before": [
            36.899999999965075,
            37.29999999998836,
            37,
            37,
            37.20000000001164
          ],
          "after": [
            0.7999999999883585,
            0.5,
            0.6000000000349246,
            0.5,
            0.6000000000349246
          ]
        }
      },
      {
        "n": 2000,
        "samples": {
          "before": [
            582.5,
            580.5,
            576.7000000000116,
            582.1000000000349,
            575.0999999999767
          ],
          "after": [
            2.800000000046566,
            2.2999999999883585,
            2.599999999976717,
            2.400000000023283,
            2.6000000000349246
          ]
        }
      }
    ]
  },
  {
    "engine": "WebKit",
    "histories": 300,
    "measurements": [
      {
        "n": 100,
        "samples": {
          "before": [
            2,
            2,
            2,
            2,
            2
          ],
          "after": [
            1,
            1,
            0,
            0,
            1
          ]
        }
      },
      {
        "n": 500,
        "samples": {
          "before": [
            25,
            23,
            20,
            20,
            23
          ],
          "after": [
            2,
            1,
            2,
            1,
            2
          ]
        }
      },
      {
        "n": 2000,
        "samples": {
          "before": [
            320,
            301,
            297,
            299,
            297
          ],
          "after": [
            6,
            7,
            6,
            6,
            7
          ]
        }
      }
    ]
  }
]
```
