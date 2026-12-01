// Node reproducible, exact Git blob; no runtime change.
const fs=require("node:fs"),assert=require("node:assert/strict"),crypto=require("node:crypto");
const source=fs.readFileSync("docs/core/payout-ledger.js","utf8");
assert.equal(crypto.createHash("sha1").update("blob "+Buffer.byteLength(source)+"\0").update(source).digest("hex"),"4d81fe67773cbb624f832349b6135faaf5d6c024");
function buildCandidate(source) {
  const anchor = '    const month = String(input && input.month || "");';
  const injection = [
    '    let evidenceKeys;',
    '    function hasEvidence(o) {',
    '      if (evidenceKeys === undefined) {',
    '        evidenceKeys = new Set();',
    '        for (const p of evidence) {',
    '          if (!p || p.status !== "paid" || !Array.isArray(p.items)) continue;',
    '          for (const it of p.items) {',
    '            if (!it || typeof it !== "object" || [it.kind,it.sourceId,it.payeeId].some(x => x != null && !["string","number","boolean"].includes(typeof x))) { evidenceKeys = null; break; }',
    '            evidenceKeys.add(key(it.kind, it.sourceId, it.payeeId));',
    '          }',
    '          if (evidenceKeys === null) break;',
    '        }',
    '      }',
    '      return evidenceKeys === null ? hasLedgerFact(evidence, o) : evidenceKeys.has(key(o.kind, o.sourceId, o.payeeId));',
    '    }',
  ].join("\n");
  if (source.split(anchor).length !== 2 || (source.match(/hasLedgerFact\(evidence, /g)||[]).length !== 4) throw Error("source drift");
  return source.replace(/hasLedgerFact\(evidence, ([os])\)/g, "hasEvidence($1)").replace(anchor, injection+"\n"+anchor);
}
function load(source) { const m={exports:{}}; new Function("module","globalThis",source)(m,{}); return m.exports; }
function adversarial(source, check) {
 const a=load(source), b=load(buildCandidate(source));
 let state=0x12345678;
 function rnd(n){state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)%n;}
 const choice=x=>x[rnd(x.length)];
 const ids=["s0","s1","s|2","constructor","toString","é","e\u0301","0"];
 const people=["p","p|q","constructor","é",null];
 const statuses=["paid","voided","reversed"];
 const item=(kind,sourceId,payeeId,amountCents)=>({kind,sourceId,payeeId,amountCents,offset:choice([true,false,null])});
 const obs=(m,f)=>{try{return JSON.stringify({ok:m.buildObligations(f)})}catch(e){return JSON.stringify({error:e.name,message:e.message})}};
 let conflicts=0,reversals=0,noLegacy=0,mixed=0;
 for(let i=0;i<4000;i++){
   const sales=ids.slice(0,1+rnd(ids.length)).map((id,j)=>({id,fecha:choice(["2026-11-01","2026-10-31","2026-11-20"]),ubicacionId:choice(["r","r2"]),promotoraId:choice(people),liquidada:i%5===0?false:!!rnd(2),anulada:!!rnd(4)&&rnd(4)===0,split:rnd(3)===0?{reparto:[{promotoraId:choice(people),monto:1+rnd(30)},{promotoraId:choice(people),monto:1+rnd(20)}]}:{montoComisionSocio:1+rnd(30)}}));
   const adjustments=sales.filter(()=>rnd(2)).map(v=>({id:"aj-dev-"+v.id,ventaId:v.id,ubicacionId:v.ubicacionId,tipo:"devolucion",fecha:"2026-11-20",liquidada:!!rnd(2),montoComisionSocio:-1-rnd(9)}));
   const payouts=Array.from({length:rnd(9)},(_,j)=>({id:"receipt"+j,opId:"op"+j,status:choice(statuses),amountCents:100,locationId:"r",reversalOf:rnd(4)===0?"receipt0":null,items:Array.from({length:1+rnd(5)},()=>{const k=choice(["sale","adjustment","void"]);return item(k,k==="adjustment"?"aj-dev-"+choice(ids):choice(ids),choice(people),1+rnd(200));})}));
   const payoutConflicts=payouts.length&&rnd(2)?[{key:payouts[0].opId,records:[{...payouts[0],id:"alias",note:"conflicting",items:[item("sale",sales[0].id,sales[0].promotoraId,100)]}]}]:[];
   if(payoutConflicts.length)conflicts++;
   if(payouts.some(p=>p.reversalOf))reversals++;
   if(!sales.some(v=>v.liquidada)&&!adjustments.some(v=>v.liquidada))noLegacy++;
   if(new Set(payouts.map(p=>p.status)).size>1)mixed++;
   const f={sales,adjustments,payouts,payoutConflicts,locations:[{id:"r",promotoraId:"p"},{id:"r2",promotoraId:"p|q"}],month:choice(["","2026-11","2026-10"]),locationId:choice([null,"r","r2"]),holdDays:choice([0,7,14]),asOf:"2026-11-21"};
   const before=JSON.stringify(f);
   check(obs(a,f)===obs(b,f),"adversarial "+i);
   check(JSON.stringify(f)===before,"input mutation "+i);
 }
 const v={id:"s",fecha:"2026-11-01",ubicacionId:"r",promotoraId:"p",liquidada:true,split:{montoComisionSocio:10}};
 const p={id:"a",opId:"x",status:"paid",amountCents:100,items:[item("sale","other","p",100)]};
 const f={sales:[v],payouts:[p],payoutConflicts:[{key:"x",records:[{...p,id:"b",items:[item("sale","s","p",100)]}]}],month:"2026-11"};
 const mutant=load(buildCandidate(source).replace("for (const p of evidence)","for (const p of (input.payouts || []))"));
 check(b.buildObligations(f)[0].paidCents===0,"conflict evidence suppresses legacy");
 check(mutant.buildObligations(f)[0].paidCents===1000,"mutant loses evidence and fabricates legacy paid");
 return {histories:4000,conflicts,reversals,noLegacy,mixedStatuses:mixed,mutantsDetected:1};
}
console.log(JSON.stringify(adversarial(source,(v,m)=>assert.ok(v,m))));
