'use strict';
const {test}=require("node:test"),assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),{chromium,webkit}=require("playwright"),C=require("./l15-segment-codec.cjs");
const code=fs.readFileSync(require.resolve("./l15-idb-lossless.js"),"utf8");
const anchor='const add=blobs.add(raw,e.hash);';
assert.equal(code.split(anchor).length,2);
const mutant=code.replace(anchor,'const add=blobs.get(e.hash); /* missing blob mutant */');
function fixture(records,size=2){const x=C.encode(records,size),m=JSON.parse(x.manifest);let offset=0;const frames=m.entries.map(e=>{const b=[...x.body.subarray(offset,offset+e.wire)];offset+=e.wire;return b;});return {records,size,manifest:[...x.manifest],digest:x.digest,frames,raw:m.entries.map(e=>e.raw),hashes:m.entries.map(e=>e.hash)};}
const rec=i=>({opId:"op-"+i,cents:i*7,note:"synthetic"});
const A=fixture(Array.from({length:4},(_,i)=>rec(i))),B=fixture(Array.from({length:6},(_,i)=>rec(i))),D=fixture([rec(4),rec(5),rec(6),rec(7)]);
function expectedStorage(items){const map=new Map();let referencedBytes=0,references=0;for(const [f,count] of items)for(let i=0;i<count;i++){references++;referencedBytes+=f.raw[i];map.set(f.hashes[i],f.raw[i]);}return {references,blobs:map.size,referencedBytes,uniqueBytes:[...map.values()].reduce((a,b)=>a+b,0)};}
for(const [engine,launcher] of Object.entries({chromium,webkit}))test(engine+" lossless segment sharing",{timeout:180000},async t=>{
 let server,browser,context;try{
 server=http.createServer((req,res)=>{if(req.url==="/code.js"||req.url==="/mutant.js"){res.setHeader("Content-Type","application/javascript");res.end(req.url==="/code.js"?code:mutant);}else{res.setHeader("Content-Type","text/html");res.end('<!doctype html><script src="'+(req.url==="/mutant"?"/mutant.js":"/code.js")+'"></script>');}});
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});const origin="http://127.0.0.1:"+server.address().port;
 browser=await launcher.launch();context=await browser.newContext();await context.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await context.newPage();await p.goto(origin);
 async function setup(p,name){await p.evaluate(async name=>{window.db=await L15Lossless.open(name,"synthetic");window.cuts={};window.fixtures={};},name);}
 async function stage(p,k,f){await p.evaluate(async ({k,f})=>{fixtures[k]=f;cuts[k]=await db.stage(new Uint8Array(f.manifest),f.digest);},{k,f});}
 const apply=(p,k,i,fault="")=>p.evaluate(({k,i,fault})=>cuts[k].apply(i,new Uint8Array(fixtures[k].frames[i]),fault),{k,i,fault});
 async function fill(p,k,f){await stage(p,k,f);for(let i=0;i<f.frames.length;i++)await apply(p,k,i);}
 const stats=p=>p.evaluate(()=>db.storage());
 async function audit(p,f,count=f.frames.length){const s=await p.evaluate(f=>db.audit(new Uint8Array(f.manifest),f.digest),f);assert.equal(s.cursor,count);assert.equal(s.total,f.frames.length);assert.deepEqual(s.raw.flatMap(x=>JSON.parse(Buffer.from(x).toString("utf8"))),f.records.slice(0,count*f.size));}
 const activate=(p,k)=>p.evaluate(async k=>cuts[k].activate(await db.pointer()),k);
 await t.test("retained cuts share exact bytes; old cut audit, local intent and replay preserved",async()=>{
  await setup(p,"share");await fill(p,"a",A);await activate(p,"a");await p.evaluate(()=>db.appendLocal(JSON.stringify({opId:"local",cents:99})));
  await fill(p,"b",B);await activate(p,"b");await fill(p,"d",D);
  assert.deepEqual(await stats(p),expectedStorage([[A,2],[B,3],[D,2]]));
  for(const f of [A,B,D])await audit(p,f);
  assert.equal((await apply(p,"a",0)).replay,true);
  const visible=await p.evaluate(()=>db.snapshot());assert.equal(visible.active.digest,B.digest);assert.equal(visible.localCount,1);assert.equal(visible.facts.length,7);
  await p.evaluate(()=>db.close());await p.reload();await setup(p,"share");for(const f of [A,B,D])await audit(p,f);
  assert.deepEqual(await stats(p),expectedStorage([[A,2],[B,3],[D,2]]));await p.evaluate(()=>db.close());
 });
 await t.test("abort at blob, reference and cursor boundaries leaves no orphan or lost payload",async()=>{
  for(const fault of ["after-blob","after-segment","after-cursor"]){
   await setup(p,"abort-"+fault);await stage(p,"a",A);await assert.rejects(apply(p,"a",0,fault),/abort/);
   assert.deepEqual(await stats(p),expectedStorage([[A,0]]));await audit(p,A,0);
   await apply(p,"a",0);await stage(p,"b",B);
   await assert.rejects(apply(p,"b",0,"after-segment"),/abort/);
   assert.deepEqual(await stats(p),expectedStorage([[A,1],[B,0]]));await audit(p,A,1);
   await apply(p,"b",0);assert.deepEqual(await stats(p),expectedStorage([[A,1],[B,1]]));await p.evaluate(()=>db.close());
  }
 });
 await t.test("concurrent cuts share one blob; both retain their own reference",async()=>{
  await setup(p,"race");await stage(p,"a",A);const q=await context.newPage();await q.goto(origin);await setup(q,"race");await stage(q,"b",B);
  const r=await Promise.all([apply(p,"a",0),apply(q,"b",0)]);assert.ok(r.every(x=>x.cursor===1&&!x.replay));
  assert.deepEqual(await stats(p),expectedStorage([[A,1],[B,1]]));await audit(p,A,1);await audit(q,B,1);await q.close();await p.evaluate(()=>db.close());
 });
 await t.test("missing-blob mutant is rejected by independent audit",async()=>{
  const q=await context.newPage();await q.goto(origin+"/mutant");await setup(q,"mutation");await stage(q,"a",A);await apply(q,"a",0);
  await assert.rejects(stats(q),/missing blob/);await assert.rejects(audit(q,A,1),/missing blob/);await q.close();
 });
 await t.test("1000 seeded native operations against reference-count and raw history oracle",async()=>{
  await setup(p,"generated");for(const [k,f] of [["a",A],["b",B],["d",D]])await stage(p,k,f);
  let seed=15907;const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return(seed>>>8)%n;},fixtures=[A,B,D],names=["a","b","d"],c=[0,0,0];
  for(let j=0;j<1000;j++){const k=rand(3),f=fixtures[k],i=rand(f.frames.length),fault=["","after-cursor","after-complete"][rand(3)],gap=i>c[k],abort=i===c[k]&&fault==="after-cursor",lost=!gap&&!abort&&fault==="after-complete";
   if(gap||abort||lost)await assert.rejects(apply(p,names[k],i,fault));else await apply(p,names[k],i,fault);
   if(i===c[k]&&!abort)c[k]++;
   assert.deepEqual(await stats(p),expectedStorage(fixtures.map((f,k)=>[f,c[k]])));
   if(j%50===0)for(let k=0;k<3;k++)await audit(p,fixtures[k],c[k]);
  }
  for(let k=0;k<3;k++)await audit(p,fixtures[k],c[k]);console.log("L15-LOSSLESS-STEPS",JSON.stringify({engine,steps:1000}));await p.evaluate(()=>db.close());
 });
 await t.test("10 cumulative cuts: measure exact raw payload saving, not database quota",async()=>{
  await setup(p,"scale");const all=[];const start=Date.now();
  for(let k=1;k<=10;k++){const f=fixture(Array.from({length:k*256},(_,i)=>rec(i)),256);await fill(p,"c"+k,f);all.push(f);}
  const result=await stats(p);assert.deepEqual(result,expectedStorage(all.map(f=>[f,f.frames.length])));
  await audit(p,all[0]);await audit(p,all[9]);console.log("L15-LOSSLESS-SCALE",JSON.stringify({engine,...result,ms:Date.now()-start}));await p.evaluate(()=>db.close());
 });
 }finally{if(context)await context.close();if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
});
