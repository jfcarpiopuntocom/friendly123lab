'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const R=require('../../docs/core/payout-ledger.js');
const O=new Function('module','globalThis',execFileSync('git',['show','d0a93f228c0e0d432b57f5baff7a7acf77adedf2:docs/core/payout-ledger.js'],{encoding:'utf8'})+';return module.exports;')({exports:{}},{});
const sale=(id,payee,amount)=>({id,ubicacionId:'r',promotoraId:payee,fecha:'2026-11-01',split:{montoComisionSocio:amount}});
const input=(sales)=>({sales,locations:[{id:'r'}],payouts:[],month:'2026-11',locationId:'r',id:'p',opId:'x'});
test('F12: null payee and literal sentinel must be distinct balance rows',()=>{
 const f=input([sale('a',null,10),sale('b','__unassigned__',20)]);
 assert.deepEqual(R.balancesByPayee(f).map(x=>[x.payeeId,x.dueCents]),[[null,1000],['__unassigned__',2000]]);
 assert.equal(R.planPayout({...f,payeeId:null,amountCents:3000}).status,409);
 for(const [payeeId,amountCents] of [[null,1000],['__unassigned__',2000]]){
  const plan=R.planPayout({...f,payeeId,amountCents});
  assert.ok(plan.payout);assert.equal(R.validatePayoutRecord(plan.payout),null);
  assert.ok(plan.payout.items.every(i=>i.payeeId===payeeId));
 }
});
function rng(){let x=939;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n}}
test('F12: 1000 generated partitions isolate each beneficiary and reject overpayment',()=>{
 const r=rng(),ids=[null,'__unassigned__','constructor','__proto__','p|q','é','e\u0301'];
 for(let i=0;i<1000;i++){
  const totals=new Map(),sales=Array.from({length:1+r(30)},(_,j)=>{const p=ids[r(ids.length)],n=1+r(10000);totals.set(p,(totals.get(p)||0)+n);return sale('s'+j,p,n/100)});
  const f=input(sales),rows=R.balancesByPayee(f);
  assert.deepEqual(new Map(rows.map(x=>[x.payeeId,x.dueCents])),totals);
  for(const [payeeId,amountCents] of totals){
   const plan=R.planPayout({...f,payeeId,amountCents});
   assert.ok(plan.payout);assert.equal(R.validatePayoutRecord(plan.payout),null);
   assert.ok(plan.payout.items.every(it=>it.payeeId===payeeId));
   assert.equal(R.planPayout({...f,payeeId,amountCents:amountCents+1}).status,409);
  }
 }
});
test('2500 generated sale/adjustment/reparto histories preserve full ordinary projection',()=>{
 const r=rng(),people=[null,'p','q','a|b','é','constructor'],pick=a=>a[r(a.length)];
 const part=()=>r(2)?[null,{promotoraId:pick(people),monto:(r(200)-100)/100},{promotoraId:pick(people),monto:(r(200)-100)/100}]:[];
 for(let i=0;i<2500;i++){
  const sales=Array.from({length:r(15)},(_,j)=>({id:'s'+j,ubicacionId:'r',promotoraId:pick(people),fecha:'2026-11-01',anulada:r(5)===0,liquidada:r(3)===0,split:{montoComisionSocio:r(100)/100,reparto:part()}}));
  const adjustments=Array.from({length:r(15)},(_,j)=>({id:'a'+j,ventaId:'s'+r(15),ubicacionId:'r',fecha:'2026-11-02',tipo:r(2)?'devolucion':'ajuste',montoComisionSocio:(r(200)-100)/100,reparto:part(),liquidada:r(3)===0}));
  const f={sales,adjustments,locations:[{id:'r',promotoraId:pick(people)}],payouts:[],month:'2026-11',holdDays:r(2)?7:0,asOf:'2026-11-05'};
  const before=JSON.stringify(f);assert.deepEqual(R.buildObligations(f),O.buildObligations(f),'obligation '+i);assert.deepEqual(R.balancesByPayee(f),O.balancesByPayee(f),'balance '+i);assert.equal(JSON.stringify(f),before);
 }
});
