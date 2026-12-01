// Lab only. Actual source snippets, synthetic dependencies; not an HTTP or IDB test.
const fs=require("node:fs"),crypto=require("node:crypto"),assert=require("node:assert/strict");
function pinned(path,sha){const s=fs.readFileSync(path,"utf8");assert.equal(crypto.createHash("sha1").update("blob "+Buffer.byteLength(s)+"\0").update(s).digest("hex"),sha);return s;}
function run(coreSource,backendSource,check) {
 function load(s){const m={exports:{}};new Function("module","globalThis",s)(m,{});return m.exports;}
 function section(s,start,end){const i=s.indexOf(start),j=s.indexOf(end,i+start.length);check(i>=0&&j>i,"section drift");return s.slice(i,j);}
 const core=load(coreSource),oldKey='const k = String(pid || "__unassigned__");';
 check(coreSource.split(oldKey).length===2,"key drift");
 const candidate=load(coreSource.replace(oldKey,"const k = pid;"));
 const sale=(id,p,m)=>({id,promotoraId:p,ubicacionId:"r",fecha:"2026-11-01",split:{montoComisionSocio:m}});
 const base={locations:[{id:"r"}],month:"2026-11",locationId:"r",payeeId:null,id:"new",opId:"new-op",amountCents:200};
 const collision={...base,sales:[sale("a",null,1),sale("b","__unassigned__",2)]};
 const oldRows=core.balancesByPayee(collision),oldPlan=core.planPayout(collision);
 check(oldRows.length===1&&oldRows[0].dueCents===300,"RED identity collapse");
 check(oldPlan.payout.items.some(x=>x.payeeId!==oldPlan.payout.payeeId),"RED mixed beneficiaries");
 check(core.validatePayoutRecord(oldPlan.payout)==="Invalid covered payment item.","RED writer plan rejected by validator");
 check(candidate.balancesByPayee(collision).length===2,"GREEN two identities");
 check(candidate.planPayout(collision).status===409,"GREEN no cross-payee allocation");
 let generated=0,ordinary=0;
 const people=[null,"p","__unassigned__","constructor","toString","p|q","é","e\u0301","0"];
 for(let seed=1;seed<=1000;seed++){
   let st=seed;const rnd=n=>((st=(Math.imul(st,1664525)+1013904223)>>>0)%n);
   const sales=Array.from({length:1+rnd(20)},(_,i)=>sale("s"+i,people[rnd(people.length)],1+rnd(50)));
   const f={...base,sales};const before=JSON.stringify(f);
   const rows=candidate.balancesByPayee(f),expected=new Map();
   for(const v of sales) expected.set(v.promotoraId,(expected.get(v.promotoraId)||0)+v.split.montoComisionSocio*100);
   check(rows.length===expected.size,"row cardinality");
   for(const r of rows){check(r.dueCents===expected.get(r.payeeId),"independent money oracle");check(r.obligations.every(o=>o.payeeId===r.payeeId),"payee purity");
     const p=candidate.planPayout({...f,payeeId:r.payeeId,amountCents:r.dueCents});
     check(p.payout&&candidate.validatePayoutRecord(p.payout)===null,"writer/reader contract");
   }
   if(!(expected.has(null)&&expected.has("__unassigned__"))){check(JSON.stringify(core.balancesByPayee(f))===JSON.stringify(rows),"ordinary parity");ordinary++;}
   check(JSON.stringify(f)===before,"input unchanged");generated++;
 }
 const legacy=section(backendSource,"  function _registrarPayoutLegacyRack(","  // Financial changes have one durable boundary");
 const merge=section(backendSource,"  function _mergePayoutEvidence(","  function _serializarMergeCanonico(");
 const guardAnchor="    body = body || {};";
 check(legacy.split(guardAnchor).length===2,"guard drift");
 const guard=guardAnchor+"\n    const role = _rolLocal();\n    if (role && !['dueno','admin','demo'].includes(role)) return {error:'forbidden',status:403};\n    if (payoutConflicts.some(c=>c.records.some(p=>String(p.locationId)===String(ubicacionId)))) return {error:'conflicting receipts',status:409};";
 const guarded=legacy.replace(guardAnchor,guard);
 function harness(legacySrc,role,conflicts,input,remote){
   return new Function("core","role","conflicts","input","remote",[
    "const payouts=[],payoutConflicts=conflicts,payoutQuarantine=[],ubicaciones=input.locations,ajustesComision=input.adjustments;",
    "const _payoutCore=()=>core,mesValido=x=>x,_payoutInput=()=>({...input,payouts,payoutConflicts}),_rolLocal=()=>role,uuid=()=> 'pay-new',_revNueva=()=>({c:1,d:'test'}),_payeeName=()=>'',_payeeType=()=> 'associate',mov=()=>{},clonar=x=>JSON.parse(JSON.stringify(x)),_observarRev=()=>{};",
    "function _registrarPayout(){throw Error('unexpected positive branch')}",
    legacySrc,merge,
    "const before=JSON.stringify(ajustesComision);const result=remote?_mergePayoutEvidence(remote,'dueno'):_registrarPayoutLegacyRack('r',{opId:'credit'},'2026-11');",
    "return {result,payouts,payoutQuarantine,before,after:JSON.stringify(ajustesComision),due:core.balancesByPayee(_payoutInput()).map(x=>x.dueCents)};"
   ].join("\n"))(core,role,conflicts,input,remote);
 }
 const fixture=()=>({sales:[],adjustments:[{id:"adj",ubicacionId:"r",fecha:"2026-11-01",montoComisionSocio:-10}],locations:[{id:"r",nombre:"Rack"}],month:"2026-11",locationId:"r"});
 const owner=harness(legacy,"dueno",[],fixture(),null);
 check(owner.result.ok&&owner.payouts.length===1&&owner.due[0]===0,"owner local credit consumed");
 check(core.validatePayoutRecord(owner.payouts[0])==="Payment items do not reconcile to cash paid.","RED locally generated credit rejected by validator");
 const peer=harness(legacy,"dueno",[],fixture(),{payouts:owner.payouts});
 check(peer.payouts.length===0&&peer.payoutQuarantine.length===1&&peer.due[0]===-1000,"RED peer quarantines local credit");
 const clerk=harness(legacy,"empleado",[],fixture(),null);
 check(clerk.result.ok&&clerk.payouts.length===1&&clerk.before!==clerk.after,"RED inner helper role bypass");
 const clerkFixed=harness(guarded,"empleado",[],fixture(),null);
 check(clerkFixed.result.status===403&&clerkFixed.payouts.length===0&&clerkFixed.before===clerkFixed.after,"GREEN no mutation");
 const p={...owner.payouts[0],id:"c",opId:"o",amountCents:100,amount:1,items:[{kind:"sale",sourceId:"unrelated",payeeId:null,amountCents:100}]};
 const conflicts=[{key:"o",records:[p,{...p,note:"different"}]}];
 const oldConflict=harness(legacy,"dueno",conflicts,fixture(),null),newConflict=harness(guarded,"dueno",conflicts,fixture(),null);
 check(oldConflict.result.ok&&oldConflict.payouts.length===1,"RED negative-only helper ignores conflict");
 check(newConflict.result.status===409&&newConflict.payouts.length===0&&newConflict.before===newConflict.after,"GREEN conflict no mutation");
 const ownerFixed=harness(guarded,"dueno",[],fixture(),null);
 check(ownerFixed.result.ok&&ownerFixed.due[0]===0,"control guard preserves local credit behavior (sync defect remains)");
 return {generated,ordinary,oldMergedCents:oldRows[0].dueCents,oldPlanMixed:true,localDue:owner.due[0],peerDue:peer.due[0],quarantined:peer.payoutQuarantine.length,innerGuardWitnesses:2};
}
console.log(JSON.stringify(run(pinned("docs/core/payout-ledger.js","4d81fe67773cbb624f832349b6135faaf5d6c024"),pinned("docs/mock-backend.js","1f28f0bd0bcd987ef9eb6d85d3f37dd2a7b55ab6"),(v,m)=>assert.ok(v,m)),null,2));
