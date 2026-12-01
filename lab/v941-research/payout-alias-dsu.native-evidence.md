# Payout alias DSU · adversarial native follow-up

Source blob 4d81fe67773cbb624f832349b6135faaf5d6c024 verified in BOTH uploaded v0.9.46 base and Belén candidate checkouts. Independent native Node v22.16.0 harness, source mutation in memory only, source-exact grouping candidate from d2b4d22849cb5ce69b840d63a1dcfcfff1aef5d6. 1500 generated histories (1394 with conflicts) agree with original full output AND independent transitive-reachability oracle. All input histories unchanged. Witness: receipts (a,x,1000), (a,y,1000), (b,y,2000). Full original merge has conflict; staged original loses alias (a,y), no conflict, and due 7000 rather than 10000 for a 10000-cent obligation. Retained-evidence experiment returns due 10000; conflict remains pending. This is a core witness, not evidence of a customer incident or complete sync closure.

## Native performance

Five interleaved runs, performance.now(), no aliases, no browser, no network. Raw ms:

| n | original | indexed |
|---|---|---|
|100|1.470659,0.788901,0.767378,0.767049,0.906919|0.977565,1.234743,0.846797,0.690401,3.678090|
|1000|25.808752,16.105272,26.120683,14.156280,12.995399|9.005919,15.327187,8.557903,8.613016,7.882235|
|5000|183.354061,188.534517,179.155075,170.750905,181.597860|44.533691,43.377853,43.884497,44.379463,46.892972|

Median ratios 0.8070, 1.8699, 4.0919. Native data supersedes any inference of universal 20.25x speed from first V8 benchmark. Small-set regression/noise, memory and GC unmeasured. Native harness SHA256 b2b7287056f5fbcdca56a8d5e417f63738912970fd55b4c08c2a0412e4668c49, result SHA256 b22af9cff6849d7be88011a11f25d2b191d64c571721aefa128a68e0e3158abd; harness/result available as local experiment attachments, not yet in this repo. Reproducible original V8 experiment committed separately.

## Invariants and gates

For valid JSON records with string ids/opIds, groups are connected components in an undirected graph joining equal id or opId. Original incremental implementation inserts current record before joined groups in their last-insertion order. Indexed version finds at most two roots using separate id/opId maps, unions by size with path compression, and preserves that exact member and group ordering using linked indices. Induction: both maintain the same ordered partition after each prefix, so subsequent stable sorts and projection see the same inputs, including locale-comparison ties. Group lookup avoids quadratic rescans; canonical JSON and sorting costs remain. No universal claim for non-JSON values, accessors or mutable inputs.

Lossless evidence model uses set union over canonical JSON, deterministic code-unit ordering, then projection. Union is associative, commutative, idempotent on that domain; projection is deterministic for a fixed locale. Dropping equivalent aliases breaks this proof; retaining them fixes the witness but not previously lost evidence, cross-locale sorting, authorization or other F11 surfaces. This is a reference model, not a storage design. Memory may grow with distinct evidence; no pruning justified yet. The DSU candidate adds 703 chars, not a code-size win. Do not integrate either until footprint, small-input crossover, durable schema migration, conflict resolution and browser sync gates. No runtime, Workshop or production changes.
