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

## I-003 — daily projection permutation invariance (counterexample fixed in lab, scoped)

Source docs/core/business-read-model.js, blob da9ce70613868cd4605f6c728536809971274abc. Two records with ID same and different dates (29 Nov vs 28 Nov) produce daily count 1 when today's record appears first, 0 if reversed; monetary output null in both; businessResult warns conflicting-sale. Same multiset, different observable output. RED witness daily-permutation.red.cjs originally failed; now passes after 720eeb5c47f0209ac2a47161a63cdf02a25631d5.

Affected consumers: src/dashboard/dashboard-main.js L1605 coerces unknown count to zero and L1873 already distinguishes null; src/app/app-inline-01.js L2755–2765 uses count in subtitle, counter and ticket mean; L8408–8409 formats WhatsApp report. The integrated daily projection counts accepted original-day sales from businessResult; unresolved conflicting/undated sale counts are null. Backend uses shared count, app uses dash for unknown, dashboard keeps null. 1000 generated permutations/replays and 2500 monthly differential histories; 50 tests passed in run 46359562375. Browser actual document/UI coverage is a separate obligation; no production mutation.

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


## I-004 — payout grouping equivalence (proved for finite ordinary JSON receipt abstraction)

Source baseline 6b40b555a331af750a135deddacaf85b68c403ad; integrated e2d9534f44698a2f6c4f385b78fdb1b653e2fb41. A group is a connected component of the graph whose vertices are canonical unique records and whose edges mean equal id OR equal opId. The indexes point to an element of the component for each identity; root() returns its representative. At k=0 both algorithms contain zero groups. For incoming record k+1, only the components containing its id and opId can join it; there are zero, one or two distinct roots. The original algorithm filters all existing groups for those same identities, removes the joined groups, prepends the new record to their concatenation in current insertion order, and appends the merged group. The candidate finds the same roots through its two maps, orders them by latest insertion, links the lists with the new record at the head, and removes/re-adds their representative to its ordered Set. The union parent pointers preserve component membership; union by size and path compression do not alter the list. Therefore both group membership AND pre-sort group/record order agree by induction. Same canonical serialization and locale comparator yield identical representatives and conflicts (including comparator ties). The unique-ID/opId shortcut is valid for plain JSON records with own distinct string identities and ordinary item arrays: canonical duplicates and graph edges are impossible, so each singleton is its own representative. Assumptions: finite acyclic JSON records, stable fields, no accessors, proxies, concurrent mutation; malformed input exception equivalence is not certified. Legacy paid flag lookup indexes precisely the key tuples visited by old hasLedgerFact for paid evidence (including conflicts), preserving old key semantics.

Complexity: common case O(n log n) including final sort and O(n) space, vs O(n²) group scans; mixed groups O(n alpha(n) + canonical bytes + sorting) plus signature cost. This is proof of equivalence to existing behavior, NOT proof that existing behavior is economically correct. 3500 differential graphs + 1500 obligation histories + 1000 historical partial payment scenarios; CI 119 pass/0 fail, 46360379489. Unique 10000 records: 744.761906→2.386344 ms (312.093×); 10001 with conflict: 725.253066→69.456565 ms (10.442×). Five samples each; no whole-app speed claim.

## I-005 — receipt evidence convergence (REFUTED in integrated runtime)

For valid receipts a=(id a,op x), b=(id b,op x) with identical request signatures, c=(id b,op y) with different request signature: merge(a,b) retains a and no conflict; merging c later yields two verified receipts. One-shot merge(a,b,c) yields one conflict and zero verified receipts. This violates partition-independent projection. Cause: persistence retains only representative payouts and conflicting receipts, discards same-signature aliases. Counterexample persists after I-004; test payout-convergence.red.cjs fails intentionally. No real client incident claimed.

Independent experimental branch lab/v939-payout-convergence at 7f115c5b8fb10990fcd65f07a4c814557790d397 uses canonical complete evidence as join-semilattice. Set union is associative, commutative and idempotent; projection is derived from the complete set, not durable state. Run 46360269289 verified 4096 triples of subsets and 5/5 tests. This is a bounded executable model and elementary mathematical proof of the join, not yet refinement of backend import/export/sync/durable transaction contracts. Do not merge blindly with runtime optimized branch or claim production fix.

## I-006 — injective obligation identity (REFUTED)

key('sale','a|b','c') and key('sale','a','b|c') both equal sale|a|b|c. The ledger accepts nonempty string IDs without rejecting '|'. Tuple injectivity fails; possible conflation of obligations. Permanent RED witness payout-convergence.red.cjs. Fix requires map of all key consumers and legacy persistence format; no runtime fix here.

## Evidence classification

A test of the full historical SW fixture was restored from blob 0602cabe41e4a5bb87fc15ce41c8a52469520b2b. Run 46360269289 tested the recovered worker on Chromium and WebKit at commercial commit 720eeb5, 10 tests pass; not a full application release certification. Baseline code metrics are in canonical-runtime-baseline.json; excluded minified/generated/vendor artifacts are not counted as deletion. Scope remains experimental lab only.


## I-007 — restoration resolution and bounded stack (fixed in lab)

Source baseline docs/cartera.js blob 3ac9d3a040b594cf09915e8fc073fa3caeb94d36. The original recursive resolver revisits suffixes from seven call sites; a 12000-node chain raises RangeError. A legacy charge of 10 linked to annulled sale id constructor followed by restored active fiado of 17 yields 0 instead of -17 because a prototype property is treated as visited. Both RED reproduced in Node CI.

After the existing restoration graph construction and cycle elimination, the remaining successor relation is acyclic for finite ordinary JSON records with stable identity. Define f(v)=v when active or no successor, f(v)=f(next(v)) otherwise. Induction on suffix length: the iterative candidate follows exactly the same successor relation to an uncached terminal or a previously memoized correct terminal; storing it for each traversed record preserves f. Each outgoing link is followed at most once per financial cut, O(n) total resolver time and space, constant stack. No across-cut cache. The old inherited-key behavior is deliberately corrected, not preserved as contract. Remaining financial computations have their own complexity. This proof does not certify storage, concurrency or UI.

Run 46362100740: 51 PASS, 0 FAIL, including 2000 differential graphs, 500 restored partial payment histories, 12000-chain and all own Object.prototype names, v459 oracle fetched read-only at b8bd538dff03569a965cfabfe5faf46f81edc626. 3000 links median 841.811724→9.101008 ms (92.4965x), 5 samples each. Commit afa24b8cc00af8054646acb611a37f060acbe6c4.

## I-008 — manual charge intention identity (REFUTED in research runtime)

Two manual charges with distinct opIds, same amount/time/motive, one flat and one nested, are merged by heuristic; 35+35 yields debt 35. Two flat receipts of the same opId yield debt 70 instead of 35. Counterexample branch lab/v939-cartera-identity; candidate and RED properties are isolated. 1000 generated histories passed in direct V8 candidate projection, including replays and shuffled order, not independent CI. Need preserve manual links, allocation aliases, collision evidence, existing sale-specific deduplication, immutable facts and old readers before runtime integration. No real customer incident claimed.

## Consolidated runtime and historical inventory

Commit b7167cce1b0f2210b93a88928fcb6ce4d5c605c1 combines verified restoration optimization and duplicate rescue extraction. Run 46362295905, 59 PASS/0 FAIL, regenerated and verified manifest. Canonical source denominator 4765736 bytes baseline, 4766458 now (+722); no net reduction yet. Browser run 46360870144 validated previous research snapshot 501626d: 20 tests, receipt merge 153.78x Chromium and 119.71x WebKit; whole document readiness nearly unchanged, warm load slightly slower. No physical iPhone or full E2E certification. History census branch lab/v939-history-census, commit 1f1e84eb266240c03af7116dcb9134955958b27c: 3265 non-merge commits reachable from pinned upstream, 1014 keyword candidates, 373 touched tests, 641 did not. These are not unique bugs or proof of coverage. Production remains untouched.


## I-009 — allocation pair identity and conservation (fixed in lab)

For a payment ID and debt key represented as strings, JSON.stringify([paymentId,cargoKey]) is injective: parsing recovers the original ordered pair, including delimiter, quotes, Unicode and null characters. The old delimiter concatenation was not injective; splitting at its first delimiter lost the true payment ID. The two distinct pairs ('p|cargo:x','cargo:y') and ('p','cargo:x|cargo:y') collided, so undo could affect both. The projection now returns the running per-payment and per-debt totals already maintained for capacity checks. Induction on accepted allocation/undo: applying x increments the selected pair and its two marginals by x; undo subtracts exactly the pair's recorded amount, with other pairs unchanged. Rejected operations change none. Thus marginals equal sums over pairs at every prefix for valid safe integer amounts and deterministic replay; no extra reconstruction is needed. This does not certify unrelated amount overflow or identity conflicts in input facts.

Run 46364537437: 2 RED before correction, 55 PASS/0 FAIL after; 2000 ordinary allocation histories exact differential equivalence, 1000 delimiter/Unicode histories and undo, historical v459 oracle. Removing repeatedly copied output arrays in legacy dedup preserves order by induction on groups: push each chosen member once, same sequence as concat, amortized linear output accumulation rather than quadratic copy. 30000 charges median 1855.278080→75.064916 ms (24.71565x), five samples per version, 184 source bytes removed. Integrated 97d23f5f1ead4ac9eea9fdfcbaf41ae1777edc2d. RISK75 F12/F23/F29 partial evidence only.

## I-010 — exact net receipt validation (F27 counterexample fixed, validator only)

Let M=2^53-1. Valid positive item amounts M, 2, M (third an offset) sum to 2 by integer arithmetic. JavaScript Number rounds M+2 to 2^53, then subtracts M and obtains 1; the old validator authorizes a receipt of 1. Candidate checks each item and receipt amount as safe integer, converts each signed integer to BigInt, and compares exact sum to BigInt of receipt amount. For a finite sequence, induction on prefix proves the accumulator equals the mathematical signed sum; commutativity and associativity of integer addition imply permutation invariance. Only validation uses BigInt; no serialized schema change. Does NOT prove downstream payoutAppliedMap, balances, ledgerAnomalies or other financial aggregators safe at extremes. Run 46364830207: RED witnessed, 91/91 GREEN, 1500 generated boundary/permutation histories, both Chromium and WebKit ran the served minified validator. Integrated 02ae0db18dbb5a0eff9b1dc7a46c1d31c2ec7ab2. Other F27 routes and physical QA remain open.

RISK75 mapping for all scoped findings: https://github.com/jfcarpiopuntocom/friendly123lab/tree/lab/v939-risk75-crosswalk/lab/v939-research. No change to workshop or production; center GO criteria unchanged.


## I-011 — recorded split conservation (R97/R98, F26, bounded-domain proof)

At fixed gross .055 and percentage 10 the original repartir returns gross .06, commission .01, house .04. A separate reachable path through PUT rack minimum guarantee .055 then POST sale at $1 with 0% produces a saved fractional commission .055 and house .94. The optional PocketBase adapter has the same independently rounded residual defect. Run 46367612698 witnessed all three REDs; after correction, all five new property tests passed; two unrelated existing UI tests could not start because Playwright binaries were missing. After installing the engines, run 46367706771 witnessed three RED then 129/129 GREEN, including real backend API and PocketBase parity. Integrated only in lab research 5a86419d1d2714e0bf2af3fe0d4e5b2632ec6b6c.

The candidate preserves existing rounding convention toFixed(2) for gross and commission, including minimum guarantee, clamps recorded commission to recorded gross, and derives house as their rounded residual. In exact integer model let G be recorded gross cents, C recorded commission cents, 0<=C<=G, H=G-C. Then C+H=G and both nonnegative. Refinement for tested ordinary finite domain $0..$10000: binary64 error of encoding each rounded dollar amount and their subtraction is far below .005 (even 2^-35 dollars bounds the accumulated rounding error), so toFixed(2) returns the exact difference of their cent representations. 10000 differential cent-domain histories across margin/tier/fixed/minimum and 10000 fractional-domain histories were checked; outside bounded finite domain (notably extreme values and malformed numbers) no universal proof. Rounding of fractional minimum is now explicit in the lab, follows preexisting toFixed convention; no production policy decision implied. The user's actual data were not accessed; no rewriting historical receipts. F26/F27 still partial.

## I-012 — operation identity across sale intent and catalog (F12, REFUTED; partial candidate)

Run 46367738248 verified positive control: same sale body and stable opId returns same receipt once, stock -1. Same ID, quantity, product, date but explicit price 35→10 or payment medium cash→transfer both return 200 instead of conflict 409. Exact witnesses at fc72e520537aae16ef4923459495aef9995819aa in branch lab/v939-f12-sale-intent. The duplicate guard compares only product, quantity and historical date. This is incorrect acceptance, not observed duplicate charge in this test. An immutable original intent is required; comparing mutable current sale fields would cause false conflicts after an authorized edit. Do not infer old intentions from modified receipts or invent conflicts after the fact.

Further catalog round-trip witness: outgoing catalogoPropio explicitly enumerates fields without opId; incoming aplicarCatalogo inserts new remote receipts without opId. Two isolated backend VM instances, sale export/import and retry. Run 46368006323: one causal RED on catalog identity, then 2/2 GREEN (round trip and exact replay), 87/87 existing regression checks after adding optional opId in both projections. Candidate 4e654def6690b87df1a46e01e98d5d946ee2461a in isolated branch, NOT integrated. Other transport layers, duplicate opIds with different receipt IDs, existing remote receipts lacking identity, mutable edits, conflict evidence and durable replay across native browsers still open. Do not conflate serializer preservation with full convergence.

## R07 / source budget update

c57e77098c94a669b56813efc50b1b34ca4753b7: SW historical comment extraction reversible byte-for-byte and identical esbuild executable output, original 2/2 and candidate 47/47 (46365754065), corrected fixture's shell/manifest mismatch, not weakened validation. 119617→39702 served bytes. Canonical runtime at 5a86419: 4765736→4686656 bytes, -79080 (-1.6593%); excluding the 79915-byte comment extraction net +835 bytes. No logic reduction claim from moved comments. No full-app 100x, no half-codebase proof.


## I-013 — independence of flat split from monthly history (R12)

The effective deal resolver first applies product override, person/rack preference, margin, fixed contribution and minimum. pctDeLaVenta returns the base percentage if its tiers are empty or its monthly goal is falsy; repartir returns null for absent deal. In either case historical accumulated sales cannot affect the returned split. With active tiers, evaluate the existing exact monthly traversal once, preserving order and numeric addition, same sale date and rack. Thus for finite ordinary state and pure synchronous readers, lazy evaluation preserves the economic result. No cached authority or persistent schema changes. Old numeric callers unchanged. Actual sale API verifies zero monthly traversals on a flat sale, one on active tiers. 5000 generated effective deals plus person-tier/product-override controls; 133 PASS after exact RED. First gate 46369203827 failed because test read hook used overescaped regex, not counted as evidence; fixed with endsWith and explicit injected handle assertion. Run 46369419098, integrated f09cf9a62d66ad073db7d9ad68939743cd9700c9. Extracted calculation, 30000 history records, seven samples: flat 122.429428→0.005709ms; tier 86.643238→129.670566ms, possible regression needs paired benchmark, no full Confirm Sale SLA claim. A separate paired benchmark branch with 21 alternating samples, warmup and varying timestamps is run 46369738208; no full browser journey or physical iPhone proof.

## I-014 — monthly row identity agrees with monetary totals (F12/F26)

Original monthly() deduplicated sales on truthiness of ID, unlike businessResult; duplicate numeric zero gave two rows of 1000 cents against 1000 total. Expense rows were not deduplicated even for ordinary string IDs, so two rows of 300 cents against 300 total. Canonical receiptKey uses null/empty string as absent, other IDs as String(id). On valid equivalent replays, retaining first occurrence produces exactly one representative per identified fact; unidentified facts remain distinct by contract. Shared financial model still quarantines conflicting identities and filters affected rows; not a proof of all malformed/undated evidence, extreme arithmetic or UI behavior. Reuse existing cents conversion and return-day calculation; no mutation of historical facts. 2000 replay/return/absent-ID histories and 1000 full legacy differential histories plus conflict control. Two causal RED, 58 GREEN, 121 source bytes removed (21686→21565), run 46369647946, integrated 6b3c6e359a24f4400c9d6ef36f63b2ef0b4ffe7e. Both changes only in lab.

### I-013 — paired measurement follow-up
Run 46369738208 SUCCESS on isolated 68d4b65cbc3e57b88825a26701067e20348f999f, 30000 distinct timestamps, five warmups and 21 alternating samples per variant. Tier 60.821056→60.647913 ms (1.00285×), flat 60.390119→0.012392 ms (4873.31×). Initial tier slowdown not reproduced in the better-controlled experiment. Not a universal latency bound or full-sale benchmark; no physical iPhone measurement.
