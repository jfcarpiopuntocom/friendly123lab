'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../../docs/core/business-read-model.js'),F=require('../../docs/core/finance-report.js');
test('undated relevant return cannot certify earnings',()=>{
 for(let i=1;i<=1000;i++){
 const a={id:'a',fecha:'2026-11-01',cantidad:1,precioUnit:i,costoUnit:0,noCommission:true,productoId:'a',devuelta:true,fechaDevolucion:i%2?null:'invalid'};
 const b={id:'b',fecha:'2026-11-01',cantidad:1,precioUnit:5,costoUnit:1,noCommission:true,productoId:'b'};
 for(const sales of [[a,b],[b,a]]){
 const input={sales,period:{from:'2026-11-01',to:'2026-11-30'}},rows=F.earnings(input);
 assert.equal(R.businessResult(input).netCents,null);
 assert.equal(rows[0].profitCents,null,'undated return must not certify profit');
 assert.equal(rows.find(r=>r.key==='a').netCents,null);
 assert.equal(rows.find(r=>r.key==='b').profitCents,400);
 }
 }
});
test('dated returns retain period and signed amount',()=>{
 const a={id:'a',fecha:'2026-11-01',cantidad:1,precioUnit:35,costoUnit:10,noCommission:true,productoId:'a',devuelta:true,fechaDevolucion:'2026-11-02'};
 assert.equal(F.earnings({sales:[a],period:{from:'2026-11-01',to:'2026-11-30'}})[0].profitCents,0);
 assert.equal(F.earnings({sales:[a],period:{from:'2026-11-01',to:'2026-11-01'}})[0].profitCents,2500);
});
