# Photo export reduction and copy-only rescue (2026-12-01)

Base 6d94f1f6c73134c5d287565bd9c662aa16bad0d0; source blob 04472fc9e546a84eb29629d2399dbdf99609eca0. Isolated research only.

| Experiment | Scenarios | Assertions | Result |
|---|---:|---:|---|
| photo-export-reduction.experiment.cjs | 2400 | 7200 | exact observable trace in four storage modes; -1009 JS code units |
| photo-rescue-copy-only-race.experiment.cjs | 900 | 3304 | old rescue overwrites concurrent photo in simulated port; candidate retains it |
| photo-rescue-atomic-insert.experiment.cjs | 1200 | 3202 | one committed insertion, no overwrite, abort/error false |

All three scripts executed directly in V8, then again from GitHub readback. Storage APIs and scheduling simulated; not independent native CI. No runtime or served bundle modified.

## Local proof obligations

**Export equivalence:** for native Storage keys (string or null) the prefix predicates indexOf(prefix) === 0 and startsWith(prefix) agree. The shared scan visits the same sequence of keys, calls getItem in the same order, ignores the same falsy values, stops on the same exception and mutates the same output object. The preserve mode retains the prior truthiness rule when merging IDB and legacy. Induction on scanned key count proves equivalence of the scan under identical external responses. This deliberately preserves the old prototype-key and cross-store conflict behavior; it does not fix evidence loss in those cases. Tests compare output keys, values, prototype, trace, writes and source storage, not just counts.

**Copy-only race:** original G10 checks empty shelf slot in one read transaction and subsequently unconditionally puts old bytes in another write transaction. A concurrent writer between them can be overwritten. Existing historical content-addressed preservation does not protect the current shelf association.

**Candidate invariant:** assuming native readwrite transactions over the same object store serialize, the add-only candidate never replaces an existing key. For each successful commit, the map is either unchanged or grows by exactly one key; add rejects an existing key and the default transaction abort preserves old state. Induct on committed transactions. No success ACK before oncomplete. This is an invariant of the primitive, not of all writers: later explicit updates may replace a slot by design. Empty/undefined stored values are treated conservatively rather than overwritten. No unsafe localStorage fallback. Native IDB serializability, actual request error propagation, cross-tab and BFCache lifecycle still need independent validation. The source's other two read-then-write rescue paths remain open, and blob alias preservation must be addressed separately.

## Gate before promotion

Run all scripts in Node, then native Chromium/WebKit with two connections, explicit abort, competing fresh write, existing empty/undefined key, storage quota error, reload, and copy-only migration diagnostics. Check G10/G10b/legacy migration, backup and all consumers. Regenerate and verify served bundle and manifest only after review. No customer data, Supabase or deployment. The global 100x/50%/historical bug/formal proof mission remains open.
