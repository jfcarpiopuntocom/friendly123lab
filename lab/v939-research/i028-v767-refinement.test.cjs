// Keep the historical v767 fixture and hash intact in the base worktree.
// The corrected implementation is compared against the old implementation
// on an independently normalized fixture, rather than blessing a new hash.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {createRequire}=require("node:module");
const {performance}=require("node:perf_hooks");
const base=process.env.F123_I028_BASE;
if(!base)throw Error("F123_I028_BASE is required");
const old=require(path.join(base,"docs/core/payout-ledger.js"));
const next=require("../../docs/core/payout-ledger.js");
const fixture=path.join(base,"test/p0-v767-payout-devoluciones-agrupadas.test.js");
const requireFixture=createRequire(fixture),ctx={module:{exports:{}},require:n=>n==="node:test"?{test:()=>{}}:requireFixture(n)};
vm.runInNewContext(fs.readFileSync(fixture,"utf8")+"\nmodule.exports={bigCase};",ctx,{filename:fixture});
const clone=x=>JSON.parse(JSON.stringify(x));
function normalized(input){
 const out=clone(input);let duplicates=0;
 for(const fact of out.sales.concat(out.adjustments)){
  const owner=fact.split||fact;
  const parts=owner.reparto;
  if(!Array.isArray(parts)||parts.length!==2||parts[0].promotoraId!==parts[1].promotoraId)continue;
  const cents=x=>{const m=String(x).match(/^(-?)(\d+)(?:\.(\d{1,2}))?$/);assert.ok(m);return (m[1]?-1n:1n)*(BigInt(m[2])*100n+BigInt((m[3]||"").padEnd(2,"0")));};
  const a=cents(parts[0].monto),b=cents(parts[1].monto);
  assert.ok(a*b>0n);
  owner.reparto=[{...parts[0],monto:Number(a+b)/100}];duplicates++;
 }
 return {out,duplicates};
}
test("v767 historical witness: independently normalized oracle, full and filtered scopes",()=>{
 const input=clone(ctx.module.exports.bigCase(Array)),{out,duplicates}=normalized(input);
 assert.ok(duplicates>0);
 let affected=0;
 for(const scope of [{},{month:"2026-06"},{locationId:"r2"}]){
  const historical=old.buildObligations({...input,...scope});
  const expected=old.buildObligations({...out,...scope});
  const actual=next.buildObligations({...input,...scope});
  assert.deepEqual(actual,expected);
  if(JSON.stringify(historical)!==JSON.stringify(expected))affected++;
  console.log("I028-V767",JSON.stringify({scope,duplicates,oldRows:historical.length,expectedRows:expected.length,actualRows:actual.length,oldVoids:historical.filter(o=>o.kind==="void").length,correctedVoids:actual.filter(o=>o.kind==="void").length}));
 }
 assert.equal(affected,3);
 // The old source's exact byte-hash and positive-control test remains in the historical base suite.
});
test("v767 structural guard on the unchanged fixture",()=>{
 let scans=0;
 class Counted extends Array{forEach(fn,self){scans++;return super.forEach(fn,self);}}
 const input=ctx.module.exports.bigCase(Counted);
 next.buildObligations(input);
 assert.ok(scans<=3,"adjustments rescanned "+scans);
});
test("ordinary 10000-sale paired benchmark with exact differential",()=>{
 const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
 for(const mode of ["single","distinct","same"]){
  const sales=Array.from({length:10000},(_,i)=>({id:"s"+i,fecha:"2026-11-30",ubicacionId:"u",split:{reparto:mode==="single"?[{promotoraId:"x",monto:20}]:[{promotoraId:"x",monto:10},{promotoraId:mode==="same"?"x":"y",monto:10}]}}));
  const input={sales};
  if(mode!=="same")assert.deepEqual(next.buildObligations(input),old.buildObligations(input));
  else assert.deepEqual(next.buildObligations(input),old.buildObligations({sales:sales.map(v=>({...v,split:{reparto:[{promotoraId:"x",monto:20}]}}))}));
  let a=[],b=[];
  for(let i=0;i<9;i++)for(const [m,arr] of i%2?[[next,b],[old,a]]:[[old,a],[next,b]]){
   const start=performance.now();m.buildObligations(input);if(i>=2)arr.push(performance.now()-start);
  }
  console.log("I028-PERF",JSON.stringify({mode,base:a,candidate:b,median:[median(a),median(b)],ratio:median(b)/median(a)}));
 }
});
