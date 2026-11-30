'use strict';
const {test}=require("node:test"),assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),{chromium,webkit}=require("playwright"),C=require("./l15-segment-codec.cjs");
const code=fs.readFileSync(require.resolve("./l15-idb-budget.js"),"utf8"),anchor='if(raw.length>b.budget-b.used)throw new DOMException("logical payload budget exhausted","QuotaExceededError");';
assert.equal(code.split(anchor).length,2);
const mutant=code.replace(anchor,"/* deliberate omission of admission guard */");
function fixture(records){const x=C.encode(records,1),m=JSON.parse(x.manifest);let off=0;const frames=m.entries.map(e=>{const b=[...x.body.subarray(off,off+e.wire)];off+=e.wire;return b;});return {records,manifest:[...x.manifest],digest:x.digest,frames,raw:m.entries.map(e=>e.raw),hashes:m.entries.map(e=>e.hash)};}
const a={opId:"a",cents:100,note:"same length"},b={opId:"b",cents:200,note:"same length"},c={opId:"c",cents:300,note:"same length"};
const A=fixture([a]),B=fixture([a,b]),D=fixture([c]),E=fixture([a,c]);
const size=A.raw[0];assert.ok([B.raw[0],B.raw[1],D.raw[0],E.raw[1]].every(n=>n===size));
for(const [engine,launcher] of Object.entries({chromium,webkit}))test(engine+" transactional payload admission",{timeout:180000},async t=>{
 let server,browser,context;try{
 server=http.createServer((req,res)=>{if(req.url==="/code.js"||req.url==="/mutant.js"){res.setHeader("Content-Type","application/javascript");res.end(req.url==="/code.js"?code:mutant);}else{res.setHeader("Content-Type","text/html");res.end('<!doctype html><script src="'+(req.url==="/mutant"?"/mutant.js":"/code.js")+'"></script>');}});
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});const origin="http://127.0.0.1:"+server.address().port;
 browser=await launcher.launch();context=await browser.newContext();await context.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await context.newPage();await p.goto(origin);
 async function setup(p,name,budget){await p.evaluate(async ({name,budget})=>{window.db=await L15Budget.open(name,"synthetic",budget);window.cuts={};window.fixtures={};},{name,budget});}
 async function stage(p,k,f){await p.evaluate(async ({k,f})=>{fixtures[k]=f;cuts[k]=await db.stage(new Uint8Array(f.manifest),f.digest);},{k,f});}
 const apply=(p,k,i,fault="")=>p.evaluate(({k,i,fault})=>cuts[k].apply(i,new Uint8Array(fixtures[k].frames[i]),fault),{k,i,fault});
 async function check(p,budget,unique,refs){const x=await p.evaluate(async()=>({budget:await db.budgetState(),storage:await db.storage()}));assert.deepEqual(x.budget,{budget,used:unique*size});assert.equal(x.storage.uniqueBytes,unique*size);assert.equal(x.storage.references,refs);assert.ok(x.budget.used<=budget);}
 async function audit(p,f,count){const x=await p.evaluate(f=>db.audit(new Uint8Array(f.manifest),f.digest),f);assert.equal(x.cursor,count);assert.deepEqual(x.raw.flatMap(b=>JSON.parse(Buffer.from(b).toString("utf8"))),f.records.slice(0,count));}
 const snap=p=>p.evaluate(()=>db.snapshot());
 await t.test("exact budget, shared bytes free, reject unique excess, preserve active and local",async()=>{
  await setup(p,"exact",size);await stage(p,"a",A);await apply(p,"a",0);await p.evaluate(async()=>cuts.a.activate(await db.pointer()));await p.evaluate(()=>db.appendLocal(JSON.stringify({opId:"local",cents:99})));
  await stage(p,"b",B);await apply(p,"b",0);assert.equal((await apply(p,"b",0)).replay,true);
  await assert.rejects(apply(p,"b",1),/logical payload budget exhausted/);
  await check(p,size,1,2);await audit(p,A,1);await audit(p,B,1);
  const v=await snap(p);assert.equal(v.active.digest,A.digest);assert.equal(v.localCount,1);assert.equal(v.facts.length,2);
  await p.evaluate(()=>db.close());await p.reload();await setup(p,"exact",size);await check(p,size,1,2);await audit(p,B,1);
  await assert.rejects(p.evaluate(n=>L15Budget.open("exact","synthetic",n),size+1),/budget mismatch/);await p.evaluate(()=>db.close());
 });
 await t.test("abort and lost response boundaries preserve exact charged bytes",async()=>{
  for(const fault of ["after-blob","after-budget","after-segment","after-cursor","after-complete"]){
   await setup(p,"fault-"+fault,size);await stage(p,"a",A);await assert.rejects(apply(p,"a",0,fault),/abort|lost/);
   const committed=fault==="after-complete";await check(p,size,committed?1:0,committed?1:0);await audit(p,A,committed?1:0);
   assert.equal((await apply(p,"a",0)).replay,committed);await check(p,size,1,1);await p.evaluate(()=>db.close());
  }
 });
 await t.test("two tabs compete for last unique bytes; exactly one succeeds",async()=>{
  await setup(p,"race",size);await stage(p,"a",A);const q=await context.newPage();await q.goto(origin);await setup(q,"race",size);await stage(q,"d",D);
  const r=await Promise.allSettled([apply(p,"a",0),apply(q,"d",0)]);
  assert.equal(r.filter(x=>x.status==="fulfilled").length,1);assert.match(r.find(x=>x.status==="rejected").reason.message,/logical payload budget exhausted/);
  await check(p,size,1,1);await audit(p,A,r[0].status==="fulfilled"?1:0);await audit(q,D,r[1].status==="fulfilled"?1:0);await q.close();await p.evaluate(()=>db.close());console.log("L15-BUDGET-RACE",JSON.stringify({engine,winners:1,bytes:size}));
 });
 await t.test("zero budget and negative control",async()=>{
  await setup(p,"zero",0);await stage(p,"a",A);await assert.rejects(apply(p,"a",0),/logical payload budget exhausted/);await check(p,0,0,0);await p.evaluate(()=>db.close());
  const q=await context.newPage();await q.goto(origin+"/mutant");await setup(q,"mutation",0);await stage(q,"a",A);await apply(q,"a",0);await assert.rejects(check(q,0,1,1),{code:"ERR_ASSERTION"});await q.close();
 });
 await t.test("1000 seeded operations against independent set and budget oracle",async()=>{
  let seed=151107;const r=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return(seed>>>8)%n;};
  for(let run=0;run<20;run++){
   const budget=r(4)*size,fs=[A,B,D,E],ks=["a","b","d","e"],cursors=[0,0,0,0],seen=new Set();
   await setup(p,"gen-"+run,budget);for(let k=0;k<4;k++)await stage(p,ks[k],fs[k]);
   for(let j=0;j<50;j++){
    const k=r(4),f=fs[k],i=r(f.frames.length),fault=["","after-cursor","after-complete"][r(3)],gap=i>cursors[k],fresh=i===cursors[k],unique=!seen.has(f.hashes[i]);
    const denied=fresh&&unique&&(seen.size+1)*size>budget,abort=fresh&&!denied&&fault==="after-cursor",lost=!gap&&!denied&&!abort&&fault==="after-complete";
    if(gap||denied||abort||lost)await assert.rejects(apply(p,ks[k],i,fault));else await apply(p,ks[k],i,fault);
    if(fresh&&!denied&&!abort){cursors[k]++;seen.add(f.hashes[i]);}
    await check(p,budget,seen.size,cursors.reduce((a,b)=>a+b,0));
   }
   for(let k=0;k<4;k++)await audit(p,fs[k],cursors[k]);await p.evaluate(()=>db.close());
  }console.log("L15-BUDGET-STEPS",JSON.stringify({engine,steps:1000}));
 });
 }finally{if(context)await context.close();if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
});
