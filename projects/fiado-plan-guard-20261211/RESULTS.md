# F03 — durable plan registration boundary (2026-12-11)

Executed in a V8 isolate using the full UTF-8 GitHub file contents, synthetic registrar and EventBus, no production network or business data.

| Input blob | Baseline passing | Candidate passing | Guard removed passing |
|---|---:|---:|---:|
| Product source 7a34d9609dfc79b0d551486c1430adf5d09ee571 | 4/8 | 8/8 | 4/8 |
| Product minified 76118f9fcaf90f194472f60045eae69a4a2c8ea5 | 4/8 | 8/8 | 4/8 |
| Lab source 39a365b143591df13c8165728f3001480d4fc7e9 | 4/8 | 8/8 | 4/8 |
| Workshop source 39a365b143591df13c8165728f3001480d4fc7e9 | 4/8 | 8/8 | 4/8 |

Each source: create and cancel crossed with null, undefined, rejected promise, committed receipt. Exactly one registrar call; zero registered events on failure; one on success. Minimal candidate adds receipt-id guard before notification at both boundaries.

Reproduction: node projects/fiado-plan-guard-20261211/verify.cjs /path/to/original/plan-pagos.js /tmp/plan-pagos.candidate.js (also accepts original minified input). The persisted Node harness is not itself executed here; equivalent V8 tests ran successfully. No claim of actual IndexedDB abort/restart, build-generated minification, independent review, browser CI, or release. Lab and Workshop source is older than product; do not transplant whole file. F03 interrupted-plan recovery remains separate from this boundary fix.
