// Lab-only guard model, not wired into production or served bundles.
const assert=require("node:assert/strict"),fs=require("node:fs"),crypto=require("node:crypto");
const source=fs.readFileSync("docs/core/payout-ledger.js","utf8");
assert.equal(crypto.createHash("sha1").update("blob "+Buffer.byteLength(source)+"\0").update(source).digest("hex"),"4d81fe67773cbb624f832349b6135faaf5d6c024");
const core=require("../../docs/core/payout-ledger.js");
// Experimental read/write boundary. Never delete or rewrite evidence.
function guardedLedger(core,input) {
  const raw=input.payouts??[], previous=input.payoutConflicts??[];
  const reasons=new Set();
  function blocked(reason){return {state:"blocked",reason,rows:null,plan:null};}
  if(!Array.isArray(raw)||!Array.isArray(previous)||previous.some(c=>!c||!Array.isArray(c.records)))return blocked("malformed-envelope");
  const all=raw.concat(previous.flatMap(c=>c.records));
  // A malformed record cannot be silently dropped: its economic effect may be unknown.
  if(all.some(p=>!p||typeof p.id!=="string"||!p.id||typeof p.opId!=="string"||!p.opId||
    !["paid","voided","reversed"].includes(p.status)||!Array.isArray(p.items)||
    p.items.some(it=>!it||typeof it!=="object"||Array.isArray(it)||
      !["sale","adjustment","void"].includes(it.kind)||typeof it.sourceId!=="string"||!it.sourceId||
      !Number.isSafeInteger(it.amountCents)||it.amountCents<=0)))return blocked("malformed-receipt");
  const byId=new Map(),byOp=new Map();
  for(const p of all){
    if((byId.has(p.id)&&byId.get(p.id)!==p.status)||(byOp.has(p.opId)&&byOp.get(p.opId)!==p.status)) reasons.add("contradictory-status");
    byId.set(p.id,p.status);byOp.set(p.opId,p.status);
  }
  if(reasons.size)return blocked("contradictory-status");
  // A conflict is not a new unpaid obligation. Do not authorize a payment while it is unresolved.
  try {
    if(core.mergePaymentEvidence(raw,previous).conflicts.length)return blocked("conflicting-receipts");
    return {state:"ready",reason:null,rows:core.buildObligations(input),plan:core.planPayout(input)};
  } catch(e) {
    return blocked("projection-error");
  }
}
function testGuard(core,check) {
 const sale={id:"s",fecha:"2026-11-01",ubicacionId:"r",promotoraId:"p",split:{montoComisionSocio:10}};
 const base={sales:[sale],month:"2026-11",locationId:"r",payeeId:"p",id:"new",opId:"new-op",amountCents:100,locations:[{id:"r",promotoraId:"p"}],payouts:[],payoutConflicts:[]};
 const p={id:"old",opId:"old-op",status:"paid",amountCents:100,locationId:"r",payeeId:"p",items:[{kind:"sale",sourceId:"s",payeeId:"p",amountCents:100}]};
 const q={...p,amountCents:200,items:[{...p.items[0],amountCents:200}]};
 const conflict={...base,payouts:[p,q]};
 const original=core.planPayout(conflict);
 check(!!original.payout&&!original.existing,"RED: conflicting receipts still authorize new payment in original");
 check(core.mergePaymentEvidence([p,{...p,status:"voided"}],[]).conflicts.length===0,"RED: status omitted from signature");
 const malformed={...base,payouts:[{...p,status:"voided",items:[null]}]};
 let threw=false;try{core.buildObligations(malformed)}catch(e){threw=e.name==="TypeError"}
 check(threw,"RED: null item crashes original");
 const control=guardedLedger(core,{...base,payouts:[p]});
 check(control.state==="ready"&&JSON.stringify(control.rows)===JSON.stringify(core.buildObligations({...base,payouts:[p]}))&&JSON.stringify(control.plan)===JSON.stringify(core.planPayout({...base,payouts:[p]})),"valid control");
 let checked=0;
 for(const status of ["paid","voided","reversed"]) for(const status2 of ["paid","voided","reversed"]) {
   for(const relation of ["same-id","same-op","both","different"]) {
     const a={...p,status}, b={...p,status:status2,id:relation==="same-id"||relation==="both"?p.id:"other",opId:relation==="same-op"||relation==="both"?p.opId:"other-op"};
     for(const order of [[a,b],[b,a]])for(const split of [false,true]){
       const input={...base,payouts:split?[order[0]]:order,payoutConflicts:split?[{key:"legacy",records:[order[1]]}]:[]};
       const before=JSON.stringify(input),actual=guardedLedger(core,input);
       if(status!==status2&&relation!=="different")check(actual.state==="blocked"&&actual.reason==="contradictory-status"&&actual.rows===null&&actual.plan===null,"status disagreement");
       else check(actual.state==="ready","noncontradictory control");
       check(JSON.stringify(input)===before,"evidence untouched");checked++;
     }
   }
 }
 const invalid=[null,{}, {...p,items:[null]}, {...p,items:{}}, {...p,items:[{...p.items[0],amountCents:0}]}, {...p,status:"unknown"}, {...p,id:""}];
 for(const bad of invalid) for(const prior of [false,true]) {
   const input={...base,payouts:prior?[p]:[p,bad],payoutConflicts:prior?[{key:"old",records:[bad]}]:[]};
   const before=JSON.stringify(input),r=guardedLedger(core,input);
   check(r.state==="blocked"&&r.rows===null&&r.plan===null,"malformed fail closed");
   check(JSON.stringify(input)===before,"no evidence deletion");
 }
 for(const input of [conflict,{...base,payouts:[q,p]},{...base,payouts:[p],payoutConflicts:[{key:p.opId,records:[q]}]},{...conflict,opId:p.opId}]){
   const result=guardedLedger(core,input);
   check(result.state==="blocked"&&result.reason==="conflicting-receipts"&&result.plan===null,"conflict blocks even replay");
 }
 return {statusHistories:checked,malformedHistories:invalid.length*2,financialConflictHistories:4,redWitnesses:3,validControl:1,originalConflictNewPaymentCents:original.payout.amountCents};
}
console.log(JSON.stringify(testGuard(core,(x,s)=>assert.ok(x,s)),null,2));
