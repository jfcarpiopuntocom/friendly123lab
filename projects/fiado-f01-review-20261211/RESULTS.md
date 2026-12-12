# F01 independent review — v975, 2026-12-11

Product PR 1169, exact head 5d2e199bd5134aaa015aacf3bcab5415273ac629.
Source blobs: core 611813e60d8fbc8bdfe1b80ee2bc63e89c216894, UI d06bc1cacbb56fdaf95bfbeb5d198894bef5acb3.

Executed extracted actual resumir() with synthetic fields and complete actual estadoDelPlan() in V8: 100 amounts (1–100 cents), 19 installment counts (2–20), 1900 cases. Baseline 1653/1900, candidate 1900/1900, underlying nonnegative installment and sum invariants 1900/1900. Example 2 cents / 4: actual [1,1,0,0], baseline summary regular 1 cent + final zero implies 3 cents. Experimental summary reports total and variable rounding rather than falsely claiming identical regular installments. $100/3 unchanged: 33.33,33.33,33.34. No financial data changed. No decision on zero-installment policy; current behavior characterized, not approved as product specification. The Node harness includes mutation assertion; this exact Node wrapper not executed in this session, equivalent V8 base/candidate ran. No browser claim. Reproduce: node projects/fiado-f01-review-20261211/verify.cjs /path/to/product-at-5d2e199.

Disposition: notify integrator; do not promote experimental copy independently or replace full product module.
