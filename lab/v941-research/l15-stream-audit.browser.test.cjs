'use strict';
const {test}=require("node:test"),assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),{chromium,webkit}=require("playwright"),C=require("./l15-segment-codec.cjs");
const code=fs.readFileSync(require.resolve("./l15-idb-lossless.js"),"utf8");
function fixture(n,size){const records=Array.from({length:n},(_,i)=>({opId:"fact-"+i,cents:i,description:"synthetic record "+i})),x=C.encode(records,size),m=JSON.parse(x.manifest);let off=0;const frames=m.entries.map(e=>{const b=[...x.body.subarray(off,off+e.wire)];off+=e.wire;return b;});return {manifest:[...x.manifest],digest:x.digest,frames};}
const f=fixture(257,64),big=fixture(4096,256),empty=fixture(0,64);
for(const [engine,launcher] of Object.entries({chromium,webkit}))test(engine+" incremental audit",{timeout:120000},async t=>{
 let server,browser,context;
 try{
  server=http.createServer((req,res)=>{if(req.url==="/code.js"){res.setHeader("Content-Type","application/javascript");res.end(code);}else{res.setHeader("Content-Type","text/html");res.end('<!doctype html><script src="/code.js"></script>');}});
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});const origin="http://127.0.0.1:"+server.address().port;
  browser=await launcher.launch();context=await browser.newContext();await context.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());const p=await context.newPage();await p.goto(origin);
  async function setup(name,f,n){await p.evaluate(async ({name,f,n})=>{window.dbName=name;window.f=f;window.db=await L15Lossless.open(name,"synthetic");window.cut=await db.stage(new Uint8Array(f.manifest),f.digest);for(let i=0;i<n;i++)await cut.apply(i,new Uint8Array(f.frames[i]));},{name,f,n});}
  await t.test("complete, empty and partial stream equals original audit",async()=>{
   for(const [name,fixture,n] of [["full",f,5],["empty",empty,0],["partial",f,2]]){
    await setup(name,fixture,n);
    const r=await p.evaluate(async()=>{
     const old=await db.audit(new Uint8Array(f.manifest),f.digest),it=db.auditStream(new Uint8Array(f.manifest),f.digest),raw=[];let q;
     while(!(q=await it.next()).done){if(q.value.index!==raw.length)throw Error("order");raw.push(Array.from(q.value.raw));}
     db.close();return {old,raw,end:q.value};
    });
    assert.deepEqual(r.raw,r.old.raw);assert.deepEqual(r.end,{cursor:n,total:fixture.frames.length,complete:n===fixture.frames.length});
   }
  });
  await t.test("concurrent append and activation do not expand captured audit prefix",async()=>{
   await setup("race",f,2);
   const r=await p.evaluate(async()=>{
    const it=db.auditStream(new Uint8Array(f.manifest),f.digest),first=await it.next();
    const other=await L15Lossless.open(dbName,"synthetic"),next=await other.stage(new Uint8Array(f.manifest),f.digest);
    for(let i=2;i<f.frames.length;i++)await next.apply(i,new Uint8Array(f.frames[i]));
    await next.activate(await other.pointer());
    const second=await it.next(),end=await it.next(),fresh=await db.audit(new Uint8Array(f.manifest),f.digest);
    other.close();db.close();return {first:first.value.index,second:second.value.index,end:end.value,done:end.done,fresh:fresh.cursor};
   });assert.deepEqual(r,{first:0,second:1,end:{cursor:2,total:5,complete:false},done:true,fresh:5});
  });
  await t.test("consumer stops early, no transaction held across yield",async()=>{
   await setup("stop",f,2);
   const r=await p.evaluate(async()=>{const it=db.auditStream(new Uint8Array(f.manifest),f.digest);await it.next();await it.return();const a=await cut.apply(2,new Uint8Array(f.frames[2]));db.close();return a.cursor;});assert.equal(r,3);
  });
  await t.test("corrupt later blob is not emitted, valid prefix survives",async()=>{
   await setup("corrupt",f,5);
   const r=await p.evaluate(async()=>{
    const m=JSON.parse(new TextDecoder().decode(new Uint8Array(f.manifest)));
    const native=await new Promise((resolve,reject)=>{const q=indexedDB.open(dbName);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
    await new Promise((resolve,reject)=>{const tx=native.transaction("blobs","readwrite");const store=tx.objectStore("blobs"),q=store.get(m.entries[1].hash);q.onsuccess=()=>{const b=q.result;b[0]^=1;store.put(b,m.entries[1].hash);};tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});native.close();
    const it=db.auditStream(new Uint8Array(f.manifest),f.digest);const first=await it.next();let error;
    try{await it.next();}catch(e){error=e.message;}db.close();return {first:first.value.index,error};
   });assert.deepEqual(r,{first:0,error:"audit digest"});
  });
  await t.test("measure time and retained consumer bytes, exact incremental digest",async()=>{
   await setup("bench",big,big.frames.length);
   const r=await p.evaluate(async()=>{
    const bytes=new Uint8Array(f.manifest),oldStart=performance.now(),old=await db.audit(bytes,f.digest),oldMs=performance.now()-oldStart;
    const expected=await Promise.all(old.raw.map(a=>crypto.subtle.digest("SHA-256",new Uint8Array(a)).then(b=>Array.from(new Uint8Array(b)).join(","))));
    const start=performance.now(),it=db.auditStream(bytes,f.digest);let firstMs=null,peak=0,total=0,i=0,q;
    while(!(q=await it.next()).done){if(firstMs===null)firstMs=performance.now()-start;const raw=q.value.raw;peak=Math.max(peak,raw.length);total+=raw.length;const got=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",raw))).join(",");if(got!==expected[i++])throw Error("digest mismatch");}
    db.close();return {oldMs,streamMs:performance.now()-start,firstMs,peak,total,segments:i,end:q.value};
   });assert.equal(r.segments,16);assert.equal(r.end.complete,true);assert.ok(r.peak<r.total);console.log("L15-AUDIT",JSON.stringify({engine,...r}));
  });
 }finally{if(context)await context.close();if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
});
