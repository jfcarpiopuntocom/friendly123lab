const test=require("node:test"),assert=require("node:assert/strict"),path=require("node:path");
const base=require(path.resolve(process.env.F123_BASE_PAYOUT)),next=require("../../docs/core/payout-ledger.js");
const sale=(id,payee,monto)=>({id,fecha:"2026-11-30",ubicacionId:"u",split:{reparto:[{promotoraId:payee,monto}]}});
const fixture=sales=>({sales,locations:[{id:"u"}],payouts:[]});
const plan=(L,x,payeeId,extra={})=>L.planPayout({...x,payeeId,id:"p",opId:"op",locationId:"u",method:"efectivo",...extra});
const expected=[[null,100],["__unassigned__",200]];
const projection=(L,x)=>L.balancesByPayee(x).map(r=>[r.payeeId,r.dueCents]);
test("RED witness: two identities must not collapse",()=>{
 const x=fixture([sale("a",null,1),sale("b","__unassigned__",2)]);
 assert.notDeepEqual(projection(base,x),expected);
 assert.deepEqual(projection(next,x),expected);
 const bad=plan(base,x,null);
 assert.equal(base.validatePayoutRecord(bad.payout),"Invalid covered payment item.");
 assert.equal(plan(base,x,"__unassigned__").status,409);
 for(const [pid,cents] of expected){
   const result=plan(next,x,pid);
   assert.equal(result.payout.amountCents,cents);
   assert.equal(next.validatePayoutRecord(result.payout),null);
   assert.ok(result.payout.items.every(it=>it.payeeId===pid));
 }
});
let state=792361;
function r(n){state=(Math.imul(state,1664525)+1013904223)>>>0;return (state>>>8)%n;}
test("3000 histories: independent nullable partition, integer conservation, valid partial receipts and replay",()=>{
 const ids=[null,"__unassigned__","__proto__","constructor","toString","0","s:rev","a|b","é","e\u0301","\0"];
 for(let i=0;i<3000;i++){
   const totals=new Map(),sales=[];
   for(let j=0,n=2+r(20);j<n;j++){
     const pid=ids[r(ids.length)],c=1+r(3000);
     sales.push(sale("s"+j,pid,c/100));
     totals.set(pid,(totals.get(pid)||0n)+BigInt(c));
   }
   const x=fixture(sales);
   const before=JSON.stringify(x),rows=next.balancesByPayee(x);
   assert.equal(rows.length,totals.size);
   for(const row of rows){
     assert.equal(BigInt(row.dueCents),totals.get(row.payeeId));
     assert.equal(row.paidCents,0);
     assert.ok(row.obligations.every(o=>o.payeeId===row.payeeId));
   }
   const pid=ids[r(ids.length)],due=totals.get(pid);
   if(due){
     const amount=1+r(Number(due)),p=plan(next,x,pid,{amountCents:amount}).payout;
     assert.ok(p);
     assert.equal(next.validatePayoutRecord(p),null);
     const paid={...x,payouts:[p,{...p}]};
     const after=next.balancesByPayee(paid);
     for(const row of after)assert.equal(BigInt(row.dueCents),totals.get(row.payeeId)-(row.payeeId===pid?BigInt(amount):0n));
     const replay=plan(next,paid,pid,{amountCents:amount});
     assert.equal(replay.existing,true);
     assert.deepEqual(replay.payout,p);
   }
   assert.equal(JSON.stringify(x),before);
 }
});
test("2000 ordinary histories retain exact output and plans",()=>{
 const ids=[null,"x","__proto__","constructor","0","a|b","é","e\u0301"];
 for(let i=0;i<2000;i++){
   const x=fixture(Array.from({length:r(20)},(_,j)=>sale("s"+j,ids[r(ids.length)],(1+r(1000))/100)));
   assert.deepEqual(next.balancesByPayee(x),base.balancesByPayee(x));
   const pid=ids[r(ids.length)];
   assert.deepEqual(plan(next,x,pid),plan(base,x,pid));
 }
});
test("held and legacy obligations remain in their own partitions",()=>{
 const x=fixture([sale("a",null,1),{...sale("b","__unassigned__",2),liquidada:true}]);
 const y=next.balancesByPayee({...x,holdDays:7,asOf:"2026-12-01"});
 assert.deepEqual(y.map(r=>[r.payeeId,r.dueCents,r.heldCents,r.paidCents]),[[null,0,100,0],["__unassigned__",0,0,200]]);
});
