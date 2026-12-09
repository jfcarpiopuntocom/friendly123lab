'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const ledger=require('../docs/core/ledger.js');
test('review2 timestamp ordering with offset, date-only and invalid controls',()=>{
 const sale={id:'s',precioUnit:50,cantidad:1,fiado:true,fecha:'2026-12-04'},pay={id:'p',opId:'p-op',clienteId:'c',tipo:'abono',monto:20,fecha:'2026-12-06T00:30:00Z'},rev={id:'r',opId:'r-op',clienteId:'c',tipo:'reverso_abono',abonoId:'p',monto:20};
 const red=process.env.REVIEW2_RED==='1';
 for(const [fecha,valid,old] of [
  ['2026-12-05T20:00:00-05:00',true,false],['2026-12-05T19:30:00-05:00',true,false],
  ['2026-12-05T19:29:59-05:00',false,false],['2026-12-06T00:00:00+01:00',false,false],
  ['2026-12-06',true,true],['2026-12-05',false,false],['2026-02-30T10:00:00Z',false,false]
 ]){
  const ok=red?old:valid, rows=[pay,{...rev,fecha}],before=JSON.stringify(rows),r=ledger.buildLedger({ventas:[sale],cartera:rows});
  assert.equal(JSON.stringify(rows),before);assert.equal(r.balances.accounts['1000'].balanceCents,ok?0:2000,fecha);assert.equal(r.balances.accounts['1100'].balanceCents,ok?5000:3000,fecha);assert.equal(r.errors.length,ok?0:1,fecha);
 }
});
