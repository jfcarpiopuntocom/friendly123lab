'use strict';
const {test}=require("node:test"),assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),{chromium,webkit}=require("playwright"),C=require("./l15-segment-codec.cjs");
const source=fs.readFileSync(require.resolve("./l15-idb-lossless.js"),"utf8"),scrub=fs.readFileSync(require.resolve("./l15-storage-scrub.js"),"utf8");
function fixture(records){const x=C.encode(records,2),m=JSON.parse(x.manifest);let off=0;return {digest:x.digest,manifest:[...x.manifest],frames:m.entries.map(e=>{const f=[...x.body.subarray(off,off+e.wire)];off+=e.wire;return f;}),entries:m.entries};}
const facts=Array.from({length:6},(_,i)=>({opId:"f"+i,amount:i*17}));
const A=fixture(facts.slice(0,4)),B=fixture(facts),local={opId:"local-1",amount:35};
for(const [engine,launcher] of Object.entries({chromium,webkit}))test(engine+" cross-store scrub",{timeout:180000},async t=>{
 let server,browser,context;
 try{
  server=http.createServer((req,res)=>{if(req.url==="/source.js"||req.url==="/scrub.js"){res.setHeader("Content-Type","application/javascript");res.end(req.url==="/source.js"?source:scrub);}else{res.setHeader("Content-Type","text/html");res.end('<!doctype html><script src="/source.js"></script><script src="/scrub.js"></script>');}});
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});const origin="http://127.0.0.1:"+server.address().port;
  browser=await launcher.launch();context=await browser.newContext();await context.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());const p=await context.newPage();await p.goto(origin);
  await p.evaluate(()=>{window.connectRaw=name=>new Promise((resolve,reject)=>{const r=indexedDB.open(name);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});window.mutate=(db,store,op,key,value)=>new Promise((resolve,reject)=>{const tx=db.transaction(store,"readwrite");tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);const s=tx.objectStore(store);if(op==="delete")s.delete(key);else s.put(value,key);});window.dump=db=>new Promise((resolve,reject)=>{const names=["cut","segments","facts","local","blobs"],tx=db.transaction(names,"readonly"),out={};tx.oncomplete=()=>resolve(JSON.stringify(out));tx.onabort=()=>reject(tx.error);for(const n of names){const a=[];out[n]=a;const q=tx.objectStore(n).openCursor();q.onsuccess=()=>{const c=q.result;if(c){a.push([c.key,c.value]);c.continue();}};}});});
  async function setup(name,partial=false){await p.evaluate(async ({name,A,B,local,partial})=>{
   const s=await L15Lossless.open(name,"lab");for(const [f,limit] of [[A,A.frames.length],[B,partial?1:B.frames.length]]){const c=await s.stage(new Uint8Array(f.manifest),f.digest);for(let i=0;i<limit;i++)await c.apply(i,new Uint8Array(f.frames[i]));if(f===A)await c.activate(await s.pointer());}
   await s.appendLocal(JSON.stringify(local));s.close();window.raw=await connectRaw(name);window.expected=[[A.digest,new Uint8Array(A.manifest)],[B.digest,new Uint8Array(B.manifest)]];
  },{name,A,B,local,partial});}
  async function inspect(){return p.evaluate(async()=>{const before=await dump(raw),result=await L15Scrub.inspect(raw,"lab",expected),after=await dump(raw);if(before!==after)throw Error("scrub mutated database");return result;});}
  async function close(){await p.evaluate(()=>raw.close());}
  await t.test("healthy complete and partial cuts, read-only",async()=>{for(const partial of [false,true]){await setup("healthy-"+partial,partial);try{const r=await inspect();assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.counts.blobs,partial?2:3);}finally{await close();}}});
  const faults=[
   ["missing shared blob","blobs","delete",A.entries[0].hash,null,"MISSING_BLOB"],
   ["corrupted payload","blobs","put",A.entries[0].hash,[1,2,3],"BLOB_CORRUPT"],
   ["orphan payload","blobs","put","a".repeat(64),[1,2],"ORPHAN_BLOB"],
   ["missing reference","segments","delete",[A.digest,0],null,"COVERAGE"],
   ["wrong reference hash","segments","put",[A.digest,0],{start:0,count:2,hash:B.entries[2].hash},"REFERENCE_MISMATCH"],
   ["missing index","facts","delete",[A.digest,"f0"],null,"FACT_INDEX_MISSING"],
   ["changed index","facts","put",[A.digest,"f0"],'{"amount":999,"opId":"f0"}',"FACT_INDEX_MISMATCH"],
   ["extra index","facts","put",[A.digest,"invented"],'{"amount":1,"opId":"invented"}',"FACT_INDEX_MISMATCH"],
   ["invalid local identity","local","put","local-1",'{"amount":35,"opId":"other"}',"LOCAL_INVALID"],
   ["local conflict","local","put","f0",'{"amount":1,"opId":"f0"}',"LOCAL_ACTIVE_CONFLICT"],
   ["cursor beyond total","cut","put",A.digest,{cursor:3,total:2},"CUT_STATE"],
   ["active missing cut","cut","put","active",{scope:"lab",digest:"f".repeat(64),generation:1},"ACTIVE_INCOMPLETE"]
  ];
  for(let i=0;i<faults.length;i++){const [label,store,op,key,value,code]=faults[i];await t.test(label,async()=>{await setup("fault-"+i);try{await p.evaluate(({store,op,key,value})=>mutate(raw,store,op,key,store==="blobs"&&op==="put"?new Uint8Array(value):value),{store,op,key,value});const r=await inspect();assert.equal(r.ok,false);assert.ok(r.errors.some(e=>e.code===code),JSON.stringify(r));}finally{await close();}});}
  await t.test("missing trusted manifest and wrong scope are rejected",async()=>{await setup("trust");try{const r=await p.evaluate(()=>L15Scrub.inspect(raw,"wrong",expected.slice(1)));assert.equal(r.ok,false);assert.ok(r.errors.some(e=>e.code==="ACTIVE_POINTER"));assert.ok(r.errors.some(e=>e.code==="MISSING_TRUSTED_MANIFEST"));}finally{await close();}});
 }finally{if(context)await context.close();if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
});
