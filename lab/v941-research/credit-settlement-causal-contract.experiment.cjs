const assert=require("node:assert/strict"),fs=require("node:fs"),crypto=require("node:crypto");
const source=fs.readFileSync("docs/core/payout-ledger.js","utf8");
assert.equal(crypto.createHash("sha1").update("blob "+Buffer.byteLength(source)+"\0").update(source).digest("hex"),"4d81fe67773cbb624f832349b6135faaf5d6c024");
const core=require("../../docs/core/payout-ledger.js");
// Experimental contract for standalone zero-cash credit acknowledgement.
// Not wired into runtime: requires causal evidence and explicit acceptance policy.
function classify(core, receipts, input) {
  const block=reason=>({state:"blocked",reason,rows:null});
  const pending=reason=>({state:"pending",reason,rows:null});
  const canon=p=>JSON.stringify([p.id,p.opId,p.status,p.type,p.reversalOf??null,p.locationId,p.period,p.payeeId??null,p.amountCents,p.amount??null,p.method??null,p.authorRole,p.items]);
  const byId=new Map(),byOp=new Map();
  if(!Array.isArray(receipts))return block("envelope");
  for(const p of receipts){
    if(!p||typeof p.id!=="string"||!p.id||typeof p.opId!=="string"||!p.opId||p.status!=="paid"||
       !["dueno","admin","demo"].includes(p.authorRole)||p.amountCents!==0||p.amount!==0||p.method!==null||
       !["credit-settlement","reversal"].includes(p.type)||typeof p.locationId!=="string"||!p.locationId||
       typeof p.period!=="string"||!p.period||!Array.isArray(p.items)||!p.items.length||
       (p.payeeId!==null&&typeof p.payeeId!=="string"))return block("shape");
    const keys=new Set();
    for(const it of p.items){
      if(!it||!["adjustment","void"].includes(it.kind)||typeof it.sourceId!=="string"||!it.sourceId||
         it.payeeId!==p.payeeId||it.offset!==true||!Number.isSafeInteger(it.amountCents)||it.amountCents<=0)return block("item");
      const k=core.key(it.kind,it.sourceId,it.payeeId);
      if(keys.has(k))return block("duplicate-item");
      keys.add(k);
    }
    if((byId.has(p.id)&&canon(byId.get(p.id))!==canon(p))||(byOp.has(p.opId)&&canon(byOp.get(p.opId))!==canon(p)))return block("identity-conflict");
    byId.set(p.id,p);byOp.set(p.opId,p);
  }
  const originals=[...byId.values()].filter(p=>p.type==="credit-settlement");
  const reversals=[...byId.values()].filter(p=>p.type==="reversal");
  const reversed=new Set();
  for(const p of originals)if(p.reversalOf!=null)return block("original-link");
  for(const r of reversals){
    const p=byId.get(r.reversalOf);
    if(!p)return pending("missing-original");
    if(p.type!=="credit-settlement"||reversed.has(p.id)||
       JSON.stringify([p.locationId,p.period,p.payeeId,p.items])!==JSON.stringify([r.locationId,r.period,r.payeeId,r.items]))return block("reversal-mismatch");
    reversed.add(p.id);
  }
  // Must have a trustworthy pre-credit snapshot, not the mutable legacy paid flags.
  // This intentionally does not infer causality from current state.
  if(input.complete!==true)return pending("missing-context");
  if((input.payoutConflicts||[]).length||(input.payoutQuarantine||[]).length)return block("unresolved-evidence");
  const pre=input.payouts||[];
  if(!Array.isArray(pre)||pre.some(p=>!p||byId.has(p.id)||byOp.has(p.opId)))return block("context-overlap");
  const base=core.buildObligations(input);
  const capacity=new Map();
  for(const o of base){
    if(o.dueCents>=0||!["adjustment","void"].includes(o.kind))continue;
    const k=JSON.stringify([o.locationId,o.kind,o.sourceId,o.payeeId]);
    if(capacity.has(k))return block("ambiguous-obligation");
    capacity.set(k,-BigInt(o.dueCents));
  }
  const used=new Map();
  // Only one original per obligation in this conservative model, even after reversal.
  // Subsequent settlement needs causally ordered evidence, beyond this prototype.
  const ever=new Set();
  for(const p of originals)for(const it of p.items){
    const k=JSON.stringify([p.locationId,it.kind,it.sourceId,it.payeeId]);
    if(!capacity.has(k))return pending("missing-negative-obligation");
    if(ever.has(k))return block("multiple-credit-origins");
    ever.add(k);
    if(BigInt(it.amountCents)>capacity.get(k))return block("credit-exceeds-obligation");
    if(!reversed.has(p.id))used.set(k,BigInt(it.amountCents));
  }
  const expected=base.map(o=>{
    const k=JSON.stringify([o.locationId,o.kind,o.sourceId,o.payeeId]);
    return o.dueCents+Number(used.get(k)||0n);
  });
  // The actual projector remains the source of every field, not a hybrid row.
  const rows=core.buildObligations({...input,payouts:pre.concat([...byId.values()])});
  if(rows.length!==base.length||rows.some((o,i)=>o.kind!==base[i].kind||o.sourceId!==base[i].sourceId||
     o.payeeId!==base[i].payeeId||o.locationId!==base[i].locationId||o.dueCents!==expected[i]))return block("projection-mismatch");
  return {state:"ready",reason:null,rows};
}
function run(core,check) {
 const fixture=n=>({complete:true,sales:[],adjustments:[{id:"a",ubicacionId:"r",fecha:"2026-11-01",montoComisionSocio:-n}],locations:[{id:"r"}],month:"2026-11"});
 const p=n=>({id:"p",opId:"op",status:"paid",type:"credit-settlement",locationId:"r",period:"2026-11",payeeId:null,amountCents:0,amount:0,method:null,authorRole:"dueno",items:[{kind:"adjustment",sourceId:"a",payeeId:null,amountCents:n*100,offset:true}]});
 const rev=x=>({...x,id:"rev",opId:"rev-op",type:"reversal",reversalOf:x.id});
 let histories=0,invalid=0;
 for(let n=1;n<=300;n++){
   const f=fixture(n),x=p(n),r=rev(x),before=JSON.stringify([f,x,r]);
   check(core.validatePayoutRecord(x)!==null&&core.validatePayoutRecord(r)!==null,"RED original/reversal rejected");
   for(const [records,expected] of [[[], -n*100],[[x],0],[[x,x],0],[[x,r],-n*100],[[r,x],-n*100],[[r,x,r,x],-n*100]]){
     const actual=classify(core,records,f);
     check(actual.state==="ready"&&actual.rows[0].dueCents===expected,"credit/reversal oracle");
     check(JSON.stringify(core.buildObligations({...f,payouts:records}))===JSON.stringify(actual.rows),"all-field parity with real projection");
     histories++;
   }
   check(classify(core,[r],f).state==="pending","reverse before original");
   for(const bad of [
     {...x,amountCents:1},{...x,authorRole:"empleado"},{...x,method:"efectivo"},
     {...x,items:[{...x.items[0],offset:false}]},{...x,items:[{...x.items[0],amountCents:n*100+1}]},
     {...x,items:[...x.items,...x.items]},{...x,items:[{...x.items[0],kind:"sale"}]},
     {...x,items:[{...x.items[0],payeeId:"other"}]}]){
     check(classify(core,[bad],f).state==="blocked","reject invalid credit");invalid++;
   }
   check(classify(core,[x,{...r,items:[{...r.items[0],amountCents:1}]}],f).state==="blocked","exact reversal");
   check(classify(core,[x,r,{...r,id:"rev2",opId:"rev2"}],f).state==="blocked","one reversal");
   check(classify(core,[x,{...x,id:"p2",opId:"op2"}],f).state==="blocked","two origins");
   check(classify(core,[x],{...f,complete:false}).state==="pending","unknown context");
   check(JSON.stringify([f,x,r])===before,"immutable facts");
 }
 const f=fixture(10),x=p(10);
 check(classify(core,[x],{...f,adjustments:[]}).state==="pending","missing source");
 check(classify(core,[x],{...f,payoutQuarantine:[{record:x}]}).state==="blocked","quarantine");
 check(classify(core,[x],{...f,payouts:[x]}).state==="blocked","overlapping causal baseline");
 check(classify(core,[x],{...f,adjustments:[{...f.adjustments[0],liquidada:true}]}).state==="pending","already settled legacy flag is not causal evidence");
 return {histories,invalid,amountCases:300,redReversal:true,scope:"single known negative obligation; no runtime change"};
}
console.log(JSON.stringify(run(core,(v,m)=>assert.ok(v,m)),null,2));
