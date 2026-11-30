# v939 lab — executable invariant evidence and bounded proof register

Baseline source d303b687f783d66cc432650239a31360de8ff41c; snapshot 9d45dd77b9530982e54fa27cb7ed85cabcc57cc3 (221 upstream workflows omitted; all other 1,556 file blobs and modes identical). No release or production data.

## I-001 — repair equivalence (proved by induction for stated abstraction; tested against actual JS)

Domain: finite arrays of ordinary mutable sale records with stable ID values, no accessors/proxies or concurrent mutation; repair records have stable fields. Location follows JavaScript truthiness; ID matching uses strict equality, so NaN is excluded. Sale monetary fields are not modified. Repeated references and duplicate IDs are preserved, not deleted. Valid generated repair has nonempty target location.

Let S_k denote the sale state after the first k repairs, with count C_k. Let P_k(id) be the indexed group of initial empty-location records with matching ID, unless that group has already been filled with a truthy location. Induction hypothesis: both algorithms have identical S_k and C_k, and every currently empty matching sale is present in its group (possibly along with filled entries).

Base k=0: state identical; index groups only initially empty records; NaN matches nothing in either algorithm.

Step: wrong repair type or NaN ID has no effect. Otherwise, the original scans all records and writes exactly the currently empty records matching the repair ID. The candidate scans the corresponding group, filters filled entries and writes the same location to the same records in original order. Therefore identical state and count. If new location is truthy, none of that group can subsequently become empty (repair never overwrites a filled location), so deleting the group is safe; otherwise keep it. Thus the hypothesis holds for k+1. Induction gives equivalence for arbitrary finite repair sequences in this abstraction. For valid nonempty repairs each group is consumed at most once; O(n+m) time and O(n) auxiliary space, excluding arbitrary falsy repair sequences.

Corollaries: a valid repair batch is idempotent; nonempty location, monetary fields, sale IDs and history length remain unchanged. Proof is not a mechanized proof of browser JS or persistence; ID semantics between numeric and string identifiers remain as before.

Actual JS evidence: lab gate https://github.com/jfcarpiopuntocom/friendly123lab/actions/runs/46356979035, 11/11 checks, 5,000 generated sequences and 3,888 bounded combinations (two records, one repair); benchmark 5,024.05 ms vs 5.11282 ms median of 3 on Node 24.22.3; 982.64x for 12,000 repairs. Not whole-app speed. Change 5b58057eda3e18595849eae9c556a255068a5937. Browser/persistence integration UNKNOWN.

## I-002 — inherited dictionary keys (counterexample fixed in lab)

A single sale ID constructor/toString/__proto__ must not be a duplicate; absent product with those IDs must not appear present. RED on original source; null-prototype dictionaries preserve old property-key coercion without inherited keys; generated test covers all own Object.prototype names. Numeric/string key equivalence is a separate identity contract, not changed.

## I-003 — daily projection permutation invariance (REFUTED, open)

Source docs/core/business-read-model.js, blob da9ce70613868cd4605f6c728536809971274abc. Two records with ID same and different dates (29 Nov vs 28 Nov) produce daily count 1 when today's record appears first, 0 if reversed; monetary output null in both; businessResult warns conflicting-sale. Same multiset, different observable output. RED witness daily-permutation.red.cjs, run explicitly, not a passing gate.

Affected consumers: src/dashboard/dashboard-main.js L1605 coerces unknown count to zero and L1873 already distinguishes null; src/app/app-inline-01.js L2755–2765 uses count in subtitle, counter and ticket mean; L8408–8409 formats WhatsApp report. Need consistent contract for unresolved count and ES/EN, not just changing daily to zero or null and hiding uncertainty. No production mutation.

## Further obligations (UNKNOWN until evidence)

- Exactly-once commercial effect by durable opId under retries, lost ACK and duplicated delivery.
- 403/session change is not ACK; preserve outbox across reload and process abort; identity isolation across account/licence/epoch.
- Commutativity, associativity and idempotence of merge when event sets are compatible; explicitly quarantine contradictory ID/payload pairs.
- Stock conservation over sales, partial payment, refund, undo, transfers; preserve historical price, date and per-location split.
- Financial conservation in integer cents; no missing information as zero, no historical money repair, no double charge/payout.
- Service-worker document/shell/manifest affinity through takeover, old client and offline restore; no mixed artifacts.
- Per-device eventual convergence under fair delivery and at least one available durable route; safety under permanent partition, not impossible liveness guarantees.
- Dashboard/primary app parity and 31 authorized capabilities across generated and served files.

Historical regression coverage must map each unique incident to source evidence + RED + generator + GREEN/counterexample; the existing test count is not a bug census. No deployment, no credential or live data use.
