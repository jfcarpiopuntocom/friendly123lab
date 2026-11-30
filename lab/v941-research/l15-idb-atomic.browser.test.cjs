'use strict';
const {test}=require("node:test"),assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),{chromium,webkit}=require("playwright"),C=require("./l15-segment-codec.cjs");
const code=fs.readFileSync(require.resolve("./l15-idb-atomic.js"),"utf8");
const records=[{id:"s",money:100},{id:"s:rev",money:-100},{id:"s",money:100},{id:0,money:2},{id:"é",money:8},{id:"e\u0301",money:9}];
const x=C.encode(records,2),m=JSON.parse(x.manifest),frames=[];let off=0;
for(const e of m.entries){frames.push([...x.body.subarray(off,off+e.wire)]);off+=e.wire;}
const fixture={manifest:[...x.manifest],digest:x.digest,frames};
const other=C.encode([{id:"other"}],2);
const alternative={manifest:[...other.manifest],digest:other.digest};
const anchor='const w=segments.add({start:e.start,count:e.count,raw},index);';
assert.equal(code.split(anchor).length,2);
const mutant=code.replace(anchor,'const w=segments.get(index); /* no persistence mutant */');
const ackAnchor="v=>{result=v;}";
assert.equal(code.split(ackAnchor).length,2);
const earlyAck=code.replace(ackAnchor,"v=>{result=v;resolve(v);}");

for(const [engine,launcher] of Object.entries({chromium,webkit}))test(engine+" native IndexedDB segment gate", {timeout:180000},async t=>{
 let server,browser,context;try{
  server=http.createServer((req,res)=>{
   if(["/codec.js","/mutant.js","/early-ack.js"].includes(req.url)){res.setHeader("Content-Type","application/javascript");res.end(req.url==="/codec.js"?code:req.url==="/mutant.js"?mutant:earlyAck);}
   else if(["/","/mutant","/early-ack"].includes(req.url)){res.setHeader("Content-Type","text/html; charset=utf-8");res.end('<!doctype html><meta charset=utf-8><script src="'+(req.url==="/"?"/codec.js":req.url+".js")+'"></script>');}
   else{res.statusCode=404;res.end();}
  });
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
  const origin="http://127.0.0.1:"+server.address().port;
  browser=await launcher.launch({headless:true});context=await browser.newContext();
  await context.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const page=await context.newPage();await page.goto(origin);
  async function setup(p,name,scope="lab-synthetic-cut"){
   await p.evaluate(async ({name,scope,f})=>{
    window.f=f;window.nameDB=name;window.scope=scope;
    window.a=await L15IDB.open(name,scope,new Uint8Array(f.manifest),f.digest);
   },{name,scope,f:fixture});
  }
  const apply=(p,index,fault="")=>p.evaluate(({index,fault})=>a.apply(index,new Uint8Array(f.frames[index]),fault),{index,fault});
  async function check(p,cursor){
   const state=await p.evaluate(()=>a.snapshot());
   assert.deepEqual(state,{cursor,total:3,complete:cursor===3,records:records.slice(0,cursor*2)});
  }
  async function reopen(p,name){await p.evaluate(()=>a.close());await p.reload();await setup(p,name);}
  await t.test("gap, tampered bytes, wrong scope/cut, exact replay and complete",async()=>{
   await setup(page,"integrity");
   await assert.rejects(apply(page,1),/cursor gap/);
   await assert.rejects(page.evaluate(()=>a.apply(0,new Uint8Array(f.frames[0].slice(0,-1)))),/segment boundary/);
   await assert.rejects(page.evaluate(()=>{const b=new Uint8Array(f.frames[0]);b[Math.floor(b.length/2)]^=128;return a.apply(0,b);}));
   await assert.rejects(page.evaluate(()=>L15IDB.open(nameDB,"other",new Uint8Array(f.manifest),f.digest)),/scope\/cut mismatch/);
   await assert.rejects(page.evaluate(q=>L15IDB.open(nameDB,scope,new Uint8Array(q.manifest),q.digest),alternative),/scope\/cut mismatch/);
   await assert.rejects(page.evaluate(()=>L15IDB.open("forged",scope,new Uint8Array(f.manifest),"0".repeat(64))),/manifest digest/);
   await check(page,0);
   const ack=await apply(page,0);assert.equal(ack.replay,false);assert.equal(ack.cursor,1);
   console.log("IDB-DURABILITY",JSON.stringify({engine,value:ack.durability}));
   assert.equal((await apply(page,0)).replay,true);
   await apply(page,1);await apply(page,2);await check(page,3);
   await reopen(page,"integrity");await check(page,3);await page.evaluate(()=>a.close());
  });
  await t.test("native abort after segment success and cursor success; reopen",async()=>{
   for(const fault of ["after-segment","after-cursor"]){
    await setup(page,"abort-"+fault);await apply(page,0);
    await assert.rejects(apply(page,1,fault),/synthetic abort/);
    await reopen(page,"abort-"+fault);await check(page,1);
    assert.equal((await apply(page,1)).replay,false);await apply(page,2);await check(page,3);
    await page.evaluate(()=>a.close());
   }
  });
  await t.test("lost response after complete and fresh tab reopen",async()=>{
   await setup(page,"lost");await apply(page,0);
   await assert.rejects(apply(page,1,"after-complete"),/synthetic lost ACK/);
   await page.evaluate(()=>a.close());const p=await context.newPage();await p.goto(origin);await setup(p,"lost");
   await check(p,2);assert.equal((await apply(p,1)).replay,true);await apply(p,2);await check(p,3);
   await p.evaluate(()=>a.close());await p.close();
  });
  await t.test("two pages race same verified segment; exactly one insertion",async()=>{
   await setup(page,"race");const p=await context.newPage();await p.goto(origin);await setup(p,"race");
   const result=await Promise.all([apply(page,0),apply(p,0)]);
   assert.deepEqual(result.map(a=>a.replay).sort(),[false,true]);assert.ok(result.every(a=>a.cursor===1));
   await check(page,1);await check(p,1);await apply(page,1);await apply(p,2);await check(page,3);
   await p.evaluate(()=>a.close());await p.close();await page.evaluate(()=>a.close());
  });
  await t.test("100 seeded schedules of native transactions with independent prefix oracle",async()=>{
   const result=await page.evaluate(async ({f,records})=>{
    let seed=151307;const r=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return(seed>>>8)%n;};
    let steps=0;
    for(let i=0;i<100;i++){
     const name="schedule-"+i;let a=await L15IDB.open(name,"lab",new Uint8Array(f.manifest),f.digest),cursor=0;
     try{
      for(let j=0;j<20;j++){
       const index=r(3),fault=["","after-segment","after-cursor","after-complete",""][r(5)];let err,ack;
       try{ack=await a.apply(index,new Uint8Array(f.frames[index]),fault);}catch(e){err=e;}
       const gap=index>cursor,abort=index===cursor&&(fault==="after-segment"||fault==="after-cursor"),lost=!gap&&!abort&&fault==="after-complete";
       if(!!err!==(gap||abort||lost))throw Error("unexpected transaction outcome "+i+"/"+j+" "+err);
       if(!gap&&!abort&&index===cursor)cursor++;
       if(!err&&ack.cursor!==cursor)throw Error("ACK cursor");
       if(j%5===0){a.close();a=await L15IDB.open(name,"lab",new Uint8Array(f.manifest),f.digest);}
       const s=await a.snapshot();
       if(s.cursor!==cursor||s.complete!==(cursor===3)||JSON.stringify(s.records)!==JSON.stringify(records.slice(0,cursor*2)))throw Error("prefix "+i+"/"+j);
       steps++;
      }
     }finally{a.close();}
    }
    return steps;
   },{f:fixture,records});
   assert.equal(result,2000);console.log("IDB-STEPS",JSON.stringify({engine,result}));
  });
  await t.test("negative control: cursor without stored segment is detected",async()=>{
   const p=await context.newPage();await p.goto(origin+"/mutant");await setup(p,"mutation");
   const ack=await apply(p,0);assert.equal(ack.cursor,1);
   await assert.rejects(p.evaluate(()=>a.snapshot()),/coverage mismatch/);
   await p.evaluate(()=>a.close());await p.close();
  });
  await t.test("negative control: request-success ACK before abort is demonstrably false",async()=>{
   const p=await context.newPage();await p.goto(origin+"/early-ack");await setup(p,"early-ack");
   const ack=await apply(p,0,"after-cursor");assert.equal(ack.cursor,1);
   await check(p,0);await p.evaluate(()=>a.close());await p.close();
   console.log("IDB-EARLY-ACK",JSON.stringify({engine,claimed:1,actual:0}));
  });
  await t.test("persistent browser profile survives complete browser shutdown and restart",async()=>{
   const os=require("node:os"),path=require("node:path");
   const dir=fs.mkdtempSync(path.join(os.tmpdir(),"l15-browser-profile-"));
   let pc;try{
    pc=await launcher.launchPersistentContext(dir,{headless:true});
    await pc.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    let p=pc.pages()[0]||await pc.newPage();await p.goto(origin);await setup(p,"cold");
    await apply(p,0);await assert.rejects(apply(p,1,"after-complete"),/synthetic lost ACK/);
    await p.evaluate(()=>a.close());await pc.close();pc=null;
    pc=await launcher.launchPersistentContext(dir,{headless:true});
    await pc.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    p=pc.pages()[0]||await pc.newPage();await p.goto(origin);await setup(p,"cold");
    await check(p,2);assert.equal((await apply(p,1)).replay,true);
    await apply(p,2);await check(p,3);await p.evaluate(()=>a.close());
    console.log("IDB-COLD-REOPEN",JSON.stringify({engine,cursor:3,replay:true}));
   }finally{if(pc)await pc.close();fs.rmSync(dir,{recursive:true,force:true});}
  });
 }finally{if(context)await context.close();if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
});
