# Payout evidence convergence — bounded verification and proof

## Refuted invariant in v939

The function mergePaymentEvidence returns a financial view, not a lossless replicated state. Three individually valid receipts A=(id a, opId x, 100 cents), B=(id b, opId x, 100 cents), C=(id b, opId y, 200 cents) are one connected component, with a conflict. Compacting A+B to A and discarding B loses edge B–C; subsequent C appears independent. One-shot verified receipts=0; incremental verified receipts=2 (300 cents). This is a counterexample to associativity of the **persisted** representation, not evidence of actual client loss.

## Candidate abstraction

Let R be finite valid JSON receipts, C(r) their canonical serialization (sorted object keys; preserved array order; finite numbers). Each replica's state S is a finite set of canonical receipt bytes. The join is S ∪ T. The view V(S) is the existing v939 projection over canonical-ordered records. The state never drops economic-equivalent receipt aliases. Views are not state.

## Proof

For every receipt key k, membership in (S ∪ T) ∪ U is exactly k∈S or k∈T or k∈U, which is also membership in S ∪ (T ∪ U). OR is commutative and idempotent. Thus set union is associative, commutative and idempotent. Canonical sort and decode are deterministic for finite JSON values, so equal sets have equal serialized state. With the same projection implementation and collation environment, V of equal states is equal. Because a later receipt can connect to any preserved identity edge, the A/B/C conflict remains visible. Under fair delivery of the same finite evidence and no state truncation, replicas converge. This proves the abstraction, not the app's transport or persistence.

Executable check: 4096 triples of subsets of four valid receipts, plus 2000 deterministic random batching/replay histories. See payout-evidence-join.test.cjs.

## Limits and promotion blockers

- Existing runtime persists only payouts and payoutConflicts. This prototype requires separate durable evidence or an equivalent non-lossy representation and migration. It is NOT wired into runtime.
- Must map export/import, sync, ACK, backups, quota, reversals, ledger views, dashboard and old clients before rollout. Lossy old-client forwarding is not a sufficient guarantee.
- Existing evidence lost in past versions cannot be inferred. Do not invent aliases or claim reconciliation of real histories.
- Canonical projection still uses the existing localeCompare implementation; cross-locale total ordering is not proved. Identity delimiter collisions are a separate witnessed issue.
- Bounded exhaustive checks are not a mechanical proof of arbitrary browser execution; formal argument above concerns set union, not the app's complete behavior.
- No real business data or production writes.
