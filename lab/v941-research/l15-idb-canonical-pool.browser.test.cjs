'use strict';
const {test}=require("node:test"),assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),{chromium,webkit}=require("playwright"),C=require("./l15-segment-codec.cjs");
const code=fs.readFileSync(require.resolve("./l15-idb-canonical-pool.js"),"utf8"),base=fs.readFileSync(require.resolve("./l15-idb-lossless.js"),"utf8");
const anchor='if(v.result!==undefined&&v.result!==value)throw Error("pool collision or corruption");';
const hashAnchor='await hash(enc.encode(value))';
assert.equal(code.split(anchor).length,2);assert.equal(code.split(hashAnchor).length,2);
const collision=code.replace(hashAnchor,'"0".repeat(64)');
const mutant=collision.replace(anchor,"/* deliberate collision guard removal */");
function fixture(records,size=256){const x=C.encode(records,size),m=JSON.parse(x.manifest);let offset=0;return {records,manifest:[...x.manifest],digest:x.digest,frames:m.entries.map(e=>{const b=[...x.body.subarray(offset,offset+e.wire)];offset+=e.wire;return b;})};}
const rec=(i,note="synthetic")=>({opId:"op-"+i,cents:i*7,note});
const A=fixture([rec(1),rec(2)],1),B=fixture([rec(1),rec(2),rec(3)],1),D=fixture([rec(1,"other"),rec(2)],1);
const canonical=v=>JSON.stringify(v,Object.keys(v).sort());
for(const [engine,launcher] of Object.entries({chromium,webkit}))test(engine+" canonical pool",{timeout:240000},async t=>{
 let server,browser,context;
 try{
 const scripts={"/code.js":code,"/base.js":base,"/collision.js":collision,"/mutant.js":mutant};
 server=http.createServer((req,res)=>{if(Object.hasOwn(scripts,req.url)){res.setHeader("Content-Type","application/javascript");res.end(scripts[req.url]);}else{res.setHeader("Content-Type","text/html");res.end('<!doctype html><script src="'+(req.url==="/"?"/code.js":req.url+".js")+'"></script>');}});
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});const origin="http://127.0.0.1:"+server.address().port;
 browser=await launcher.launch();context=await browser.newContext();await context.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await context.newPage();await p.goto(origin);
 async function setup(p,name){await p.evaluate(async name=>{window.nameDB=name;window.db=await (window.L15Pool||window.L15Lossless).open(name,"synthetic");window.cuts={};window.fixtures={};},name);}
 async function stage(p,k,f){await p.evaluate(async ({k,f})=>{fixtures[k]=f;cuts[k]=await db.stage(new Uint8Array(f.manifest),f.digest);},{k,f});}
 const apply=(p,k,i,fault="")=>p.evaluate(({k,i,fault})=>cuts[k].apply(i,new Uint8Array(fixtures[k].frames[i]),fault),{k,i,fault});
 async function fill(p,k,f){await stage(p,k,f);for(let i=0;i<f.frames.length;i++)await apply(p,k,i);}
 const activate=(p,k)=>p.evaluate(async k=>cuts[k].activate(await db.pointer()),k);
 async function stats(p){return p.evaluate(()=>new Promise((resolve,reject)=>{
  const r=indexedDB.open(nameDB);r.onerror=()=>reject(r.error);r.onsuccess=()=>{
   const d=r.result,names=["facts",...(d.objectStoreNames.contains("pool")?["pool"]:[])],tx=d.transaction(names,"readonly"),out={};
   tx.onabort=()=>{d.close();reject(tx.error);};tx.oncomplete=()=>{d.close();resolve(out);};
   const enc=new TextEncoder();
   for(const name of names){let count=0,keyBytes=0,valueBytes=0;const q=tx.objectStore(name).openCursor();q.onsuccess=()=>{
    const c=q.result;if(!c){out[name]={count,keyBytes,valueBytes};return;}
    count++;keyBytes+=enc.encode(JSON.stringify(c.key)).length;valueBytes+=enc.encode(c.value).length;c.continue();
   };}
  };
 }));}
 const snap=p=>p.evaluate(()=>db.snapshot());
 async function audit(p,f){const x=await p.evaluate(f=>db.audit(new Uint8Array(f.manifest),f.digest),f);assert.equal(x.cursor,f.frames.length);assert.deepEqual(x.raw.flatMap(b=>JSON.parse(Buffer.from(b).toString("utf8"))),f.records);}
 await t.test("share identical canonical records; preserve conflicting variants, raw history and local facts",async()=>{
  await setup(p,"share");await fill(p,"a",A);await activate(p,"a");await fill(p,"b",B);await fill(p,"d",D);
  const s=await stats(p);assert.equal(s.facts.count,7);assert.equal(s.pool.count,4);
  assert.equal(s.pool.valueBytes,[rec(1),rec(2),rec(3),rec(1,"other")].reduce((n,v)=>n+Buffer.byteLength(canonical(v)),0));
  await p.evaluate(()=>db.appendLocal(JSON.stringify({opId:"op-1",cents:7,note:"synthetic"})));
  await activate(p,"b");assert.equal((await snap(p)).facts.length,3);
  await assert.rejects(activate(p,"d"),/local\/cut conflict/);
  for(const f of [A,B,D])await audit(p,f);
  await p.evaluate(()=>db.close());await p.reload();await setup(p,"share");assert.equal((await snap(p)).facts.length,3);assert.deepEqual(await stats(p),s);await p.evaluate(()=>db.close());
 });
 await t.test("pool, segment and cursor rollback; identical inserts race",async()=>{
  for(const fault of ["after-pool","after-blob","after-segment","after-cursor"]){
   await setup(p,"abort-"+fault);await stage(p,"a",A);await assert.rejects(apply(p,"a",0,fault),/abort/);const s=await stats(p);assert.equal(s.pool.count,0);assert.equal(s.facts.count,0);await p.evaluate(()=>db.close());
  }
  await setup(p,"race");await stage(p,"a",A);const q=await context.newPage();await q.goto(origin);await setup(q,"race");await stage(q,"b",B);
  const res=await Promise.all([apply(p,"a",0),apply(q,"b",0)]);assert.ok(res.every(x=>x.cursor===1));const s=await stats(p);assert.equal(s.pool.count,1);assert.equal(s.facts.count,2);await q.close();await p.evaluate(()=>db.close());
 });
 await t.test("forced hash collision rejects distinct content; negative control visibly loses a fact",async()=>{
  for(const route of ["collision","mutant"]){
   const q=await context.newPage();await q.goto(origin+"/"+route);await setup(q,route);await stage(q,"a",A);await apply(q,"a",0);
   if(route==="collision"){await assert.rejects(apply(q,"a",1),/pool collision/);assert.equal((await stats(q)).facts.count,1);await assert.rejects(activate(q,"a"),/incomplete cut/);}
   else{await apply(q,"a",1);await activate(q,"a");assert.notDeepEqual((await snap(q)).facts,A.records);assert.equal((await snap(q)).facts.length,1);}
   await q.close();
  }
 });
 await t.test("native paired corpus: exact logical bytes and elapsed time",async()=>{
  for(const n of [1000,10000]){
   const corpus=Array.from({length:n},(_,i)=>rec(i,"Synthetic product "+(i%127)+" "+("note "+(i%17)+" ").repeat(12)));
   const cuts=[fixture(corpus.slice(0,n/2)),fixture(corpus)];
   const out=[];
   for(const mode of ["base","pool"]){
    const q=await context.newPage();await q.goto(origin+(mode==="base"?"/base":"/"));await setup(q,mode+"-"+n);
    const start=performance.now();for(let k=0;k<cuts.length;k++)await fill(q,"c"+k,cuts[k]);const insertMs=performance.now()-start;
    const activateStart=performance.now();await activate(q,"c1");const activationMs=performance.now()-activateStart;
    const readStart=performance.now(),s=await snap(q),readMs=performance.now()-readStart;
    assert.equal(s.facts.length,n);const byId=new Map(s.facts.map(v=>[v.opId,v]));for(const r of corpus)assert.deepEqual(byId.get(r.opId),r);
    const counts=await stats(q);assert.equal(counts.facts.count,n*1.5);if(mode==="pool")assert.equal(counts.pool.count,n);
    const bytes=Object.values(counts).reduce((a,v)=>a+v.keyBytes+v.valueBytes,0);
    out.push({mode,n,counts,bytes,insertMs,activationMs,readMs});await q.close();
   }
   console.log("L15-POOL-SCALE",JSON.stringify({engine,n,out}));
  }
 });
 }finally{if(context)await context.close();if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
});
