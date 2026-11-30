'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../../docs/core/business-read-model.js');
const M=Number.MAX_SAFE_INTEGER;
test('F27 control: a single valid sale at the exact boundary is representable',()=>{
 const sale={id:'a',fecha:'2026-11-01',cantidad:1,precioUnit:90071992547409.9,costoUnit:0,devuelta:true,fechaDevolucion:'2026-11-02'};
 assert.equal(R.saleAmounts(sale).revenueCents,M);
 assert.equal(R.businessResult({sales:[sale],month:'2026-11'}).netCents,0);
});
test('F27 RED: period net remains exact and independent of ordering despite intermediate overflow',()=>{
 const a={id:'a',fecha:'2026-11-01',cantidad:1,precioUnit:90071992547409.9,costoUnit:0,devuelta:true,fechaDevolucion:'2026-11-02'};
 const b={id:'b',fecha:'2026-11-01',cantidad:1,precioUnit:.02,costoUnit:0};
 const p=R.businessResult({sales:[a,b],month:'2026-11'}),q=R.businessResult({sales:[b,a],month:'2026-11'});
 assert.equal(p.salesCents,null);assert.equal(q.salesCents,null);
 assert.equal(p.netCents,2);assert.equal(q.netCents,2,'safe exact net cannot depend on intermediate overflow');
});
