// Lab-only experiment; source pinned by Git blob. No served bundle changes.
const fs=require("node:fs");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const source=fs.readFileSync("docs/core/payout-ledger.js","utf8");
const blob=crypto.createHash("sha1").update("blob "+Buffer.byteLength(source)+"\0").update(source).digest("hex");
assert.equal(blob,"4d81fe67773cbb624f832349b6135faaf5d6c024","pinned source");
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
function fixture(n,seed) {
  let state=seed>>>0; const rnd=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)%1000);
  const sales=Array.from({length:n},(_,i)=>({id:"s"+i,fecha:"2026-11-01",ubicacionId:"r",promotoraId:"p",liquidada:rnd()%3!==0,anulada:rnd()%7===0,split:{montoComisionSocio:1+rnd()%30}}));
  const items=sales.filter(()=>rnd()%2===0).map(v=>({kind:"sale",sourceId:v.id,payeeId:"p",amountCents:50}));
  const payouts=items.length?[{id:"p1",opId:"o1",status:"paid",amountCents:items.length*50,items}]:[];
  const adjustments=sales.filter(()=>rnd()%5===0).map(v=>({id:"aj-dev-"+v.id,ventaId:v.id,ubicacionId:"r",fecha:"2026-11-02",tipo:"devolucion",liquidada:rnd()%2===0,montoComisionSocio:-1}));
  const payoutConflicts=payouts.length&&rnd()%3===0?[{key:"o1",records:[{...payouts[0],note:"conflicting"}]}]:[];
  return {sales,adjustments,payouts,payoutConflicts,locations:[{id:"r",promotoraId:"p"}],month:"2026-11"};
}
function run(source, assert) {
  const a=load(source), b=load(buildCandidate(source));
  for(let i=1;i<=1200;i++) {
    const f=fixture(i%40,i);
    const frozen=JSON.stringify(f);
    assert(JSON.stringify(a.buildObligations(f))===JSON.stringify(b.buildObligations(f)),"differential "+i);
    assert(JSON.stringify(f)===frozen,"input mutation "+i);
  }
  const f=fixture(6000,42);
  // Explicitly retain evidence in a conflict even if payment is not verified.
  const conflict={sales:[{id:"s",fecha:"2026-11-01",ubicacionId:"r",promotoraId:"p",liquidada:true,split:{montoComisionSocio:10}}],payouts:[{id:"a",opId:"x",status:"paid",amountCents:100,items:[{kind:"sale",sourceId:"other",payeeId:"p",amountCents:100}]}],payoutConflicts:[{key:"x",records:[{id:"b",opId:"x",status:"paid",amountCents:100,items:[{kind:"sale",sourceId:"s",payeeId:"p",amountCents:100}]}]}],month:"2026-11"};
  assert(a.buildObligations(conflict)[0].paidCents===0,"conflict legacy must not be counted");
  assert(JSON.stringify(a.buildObligations(conflict))===JSON.stringify(b.buildObligations(conflict)),"conflict differential");
  const variants=[
    {...conflict,payoutConflicts:[],payouts:[]},
    {...conflict,payoutConflicts:[],payouts:[{...conflict.payouts[0],status:"voided",items:[null]}]},
    {...conflict,payoutConflicts:[],payouts:[{...conflict.payouts[0],items:[{kind:"sale",sourceId:"s",payeeId:"different",amountCents:100}]}]},
    {...conflict,payoutConflicts:[],sales:[{...conflict.sales[0],id:"s|x",promotoraId:"p|q"}]},
    {...conflict,payoutConflicts:[],sales:[{...conflict.sales[0],anulada:true,anuladaEn:"2026-11-03"}],payouts:[{...conflict.payouts[0],items:[{kind:"adjustment",sourceId:"void-recovery:s",voidSourceId:"s",payeeId:"p",amountCents:100}]}]},
    {...conflict,payoutConflicts:[],sales:[{...conflict.sales[0],liquidada:false}]},
    {...conflict,payoutConflicts:[],payouts:[{...conflict.payouts[0],items:[{kind:"sale",sourceId:"s",payeeId:"p",amountCents:100},{kind:"sale",sourceId:{bad:1},payeeId:"p",amountCents:100}]}]}
  ];
  function outcome(m,v) { try {return {ok:m.buildObligations(v)}} catch(e){return {error:e.name,message:e.message}} }
  for(const [i,v] of variants.entries()) assert(JSON.stringify(outcome(a,v))===JSON.stringify(outcome(b,v)),"fixed witness "+i);
  assert(outcome(a,variants[1]).error==="TypeError","historical malformed record witness");
  function measured(s,f) {
    const counter={count:0},m={exports:{}},marker="function key(kind, id, payeeId) {";
    if(s.split(marker).length!==2) throw Error("key source drift");
    new Function("module","globalThis","counter",s.replace(marker,marker+" counter.count++;"))(m,{},counter);
    return {output:m.exports.buildObligations(f),count:counter.count};
  }
  const countFixture=fixture(1000,42),oldCount=measured(source,countFixture),newCount=measured(buildCandidate(source),countFixture);
  assert(JSON.stringify(oldCount.output)===JSON.stringify(newCount.output),"count parity");
  assert(oldCount.count>20*newCount.count,"causal reduction");
  const samples={baseline:[],candidate:[]};
  const expected=JSON.stringify(a.buildObligations(f));
  for(let i=0;i<3;i++) for(const [name,m] of (i%2?[["candidate",b],["baseline",a]]:[["baseline",a],["candidate",b]])) {
    const t=Date.now(), result=m.buildObligations(f); samples[name].push(Date.now()-t);
    assert(JSON.stringify(result)===expected,"benchmark parity");
  }
  return {histories:1200,fixedWitnesses:variants.length,keyCalls:[oldCount.count,newCount.count],sales:f.sales.length,adjustments:f.adjustments.length,items:f.payouts[0]?.items.length,samples};
}
console.log(JSON.stringify(run(source,(ok,m)=>assert.ok(ok,m)),null,2));
