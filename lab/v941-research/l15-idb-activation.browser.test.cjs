'use strict';
const {test}=require("node:test"),assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),{chromium,webkit}=require("playwright"),C=require("./l15-segment-codec.cjs");
const code=fs.readFileSync(require.resolve("./l15-idb-activation.js"),"utf8");
const anchor='if(!current||current.scope!==scope||!c||c.cursor!==c.total||c.total!==m.entries.length)throw Error("incomplete cut");';
const keyAnchor='if(q.result.length!==c.total||q.result.some((k,i)=>k[0]!==expected||k[1]!==i))throw Error("coverage mismatch");';
assert.equal(code.split(anchor).length,2);assert.equal(code.split(keyAnchor).length,2);
const mutant=code.replace(anchor,'if(!current||!c)throw Error("missing cut");').replace(keyAnchor,'/* deliberate incomplete activation mutant */');
function fixture(label,n=6){const records=Array.from({length:n},(_,i)=>({id:label+"-"+i,money:i*13})),x=C.encode(records,2),m=JSON.parse(x.manifest);let offset=0;const frames=m.entries.map(e=>{const b=[...x.body.subarray(offset,offset+e.wire)];offset+=e.wire;return b;});return {records,manifest:[...x.manifest],digest:x.digest,frames};}
const A=fixture("A"),B=fixture("B"),D=fixture("D"),E=fixture("empty",0);
for(const [engine,launcher] of Object.entries({chromium,webkit}))test(engine+" active cut gate",{timeout:180000},async t=>{
 let server,browser,context;
 try{
  server=http.createServer((req,res)=>{if(req.url==="/code.js"||req.url==="/mutant.js"){res.setHeader("Content-Type","application/javascript");res.end(req.url==="/code.js"?code:mutant);}else{res.setHeader("Content-Type","text/html");res.end('<!doctype html><script src="'+(req.url==="/mutant"?"/mutant.js":"/code.js")+'"></script>');}});
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});const origin="http://127.0.0.1:"+server.address().port;
  browser=await launcher.launch();context=await browser.newContext();await context.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const p=await context.newPage();await p.goto(origin);
  async function setup(p,name){await p.evaluate(async name=>{window.db=await L15Activation.open(name,"synthetic");window.cuts={};window.fixtures={};},name);}
  async function stage(p,k,f){await p.evaluate(async ({k,f})=>{fixtures[k]=f;cuts[k]=await db.stage(new Uint8Array(f.manifest),f.digest);},{k,f});}
  const apply=(p,k,i,fault="")=>p.evaluate(({k,i,fault})=>cuts[k].apply(i,new Uint8Array(fixtures[k].frames[i]),fault),{k,i,fault});
  async function fill(p,k,f){await stage(p,k,f);for(let i=0;i<f.frames.length;i++)await apply(p,k,i);}
  const pointer=p=>p.evaluate(()=>db.pointer());
  const activate=(p,k,prior,fault="")=>p.evaluate(({k,prior,fault})=>cuts[k].activate(prior,fault),{k,prior,fault});
  async function check(p,f,generation){const s=await p.evaluate(()=>db.snapshot());assert.equal(s.active.digest,f?f.digest:null);assert.equal(s.active.generation,generation);assert.deepEqual(s.records,f?f.records:[]);}
  async function initial(name){await setup(p,name);const q=await pointer(p);await fill(p,"a",A);await activate(p,"a",q);await check(p,A,1);return pointer(p);}
  await t.test("partial staging invisible; activation abort and lost response preserve old/new exactly",async()=>{
   const prior=await initial("switch");await stage(p,"b",B);await apply(p,"b",0);
   await assert.rejects(activate(p,"b",prior),/incomplete cut/);await check(p,A,1);
   await assert.rejects(apply(p,"b",1,"after-cursor"),/abort cursor/);await check(p,A,1);
   await apply(p,"b",1);await apply(p,"b",2);await check(p,A,1);
   await assert.rejects(activate(p,"b",prior,"after-pointer"),/abort activation/);await check(p,A,1);
   await assert.rejects(activate(p,"b",prior,"after-complete"),/lost activation ACK/);await check(p,B,2);
   await p.evaluate(()=>db.close());await p.reload();await setup(p,"switch");await stage(p,"b",B);
   assert.equal((await activate(p,"b",prior)).replay,true);await check(p,B,2);
   await fill(p,"a",A);await assert.rejects(activate(p,"a",prior),/stale activation/);await check(p,B,2);
   await p.evaluate(()=>db.close());
  });
  await t.test("competing authorized cuts CAS: one winner, stale loser, coherent reader",async()=>{
   const prior=await initial("race");await fill(p,"b",B);
   const q=await context.newPage();await q.goto(origin);await setup(q,"race");await fill(q,"d",D);
   const reader=await context.newPage();await reader.goto(origin);await setup(reader,"race");
   const [r,observations]=await Promise.all([Promise.allSettled([activate(p,"b",prior),activate(q,"d",prior)]),reader.evaluate(async()=>{const out=[];for(let i=0;i<20;i++)out.push(await db.snapshot());return out;})]);
   assert.equal(r.filter(v=>v.status==="fulfilled").length,1);assert.match(r.find(v=>v.status==="rejected").reason.message,/stale activation/);
   const winner=r[0].status==="fulfilled"?B:D;
   for(const s of observations){assert.ok(s.active.generation===1||s.active.generation===2);assert.deepEqual(s.records,(s.active.generation===1?A:winner).records);}
   await check(p,winner,2);await check(q,winner,2);await p.evaluate(()=>db.close());await q.close();await reader.close();
   console.log("L15-ACT-RACE",JSON.stringify({engine,winner:winner.digest,observations:observations.length}));
  });
  await t.test("empty authorized cut is not the same as uninitialized",async()=>{
   const prior=await initial("empty");await fill(p,"e",E);await activate(p,"e",prior);await check(p,E,2);await p.evaluate(()=>db.close());
  });
  await t.test("negative control detects incomplete activation",async()=>{
   const q=await context.newPage();await q.goto(origin+"/mutant");await setup(q,"mutant");const prior=await pointer(q);await stage(q,"b",B);await apply(q,"b",0);
   const ack=await activate(q,"b",prior);assert.equal(ack.generation,1);await assert.rejects(q.evaluate(()=>db.snapshot()),/active coverage/);await q.close();
  });
  await t.test("50 seeded schedules, monotonic generation and complete cut oracle",async()=>{
   const result=await p.evaluate(async ({A,B,D})=>{
    let seed=51507;const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return(seed>>>8)%n;};let steps=0;
    const fixtures=[A,B,D];
    for(let i=0;i<50;i++){
     const db=await L15Activation.open("gen-"+i,"synthetic"),cuts=[],cursors=[0,0,0];let active=null,generation=0;
     try{
      for(const f of fixtures)cuts.push(await db.stage(new Uint8Array(f.manifest),f.digest));
      for(let j=0;j<30;j++){
       const k=rand(3),f=fixtures[k],op=rand(3);
       if(op!==0){
        const index=rand(3),fault=["","after-cursor","after-complete"][rand(3)];let error;
        try{await cuts[k].apply(index,new Uint8Array(f.frames[index]),fault);}catch(e){error=e;}
        const gap=index>cursors[k],abort=index===cursors[k]&&fault==="after-cursor",lost=!gap&&!abort&&fault==="after-complete";
        if(!!error!==(gap||abort||lost))throw Error("apply mismatch");
        if(index===cursors[k]&&!abort)cursors[k]++;
       }else{
        const prior=await db.pointer(),fault=["","after-pointer","after-complete"][rand(3)];let error;
        try{await cuts[k].activate(prior,fault);}catch(e){error=e;}
        const valid=cursors[k]===3&&active!==k;
        if(!!error!==(!valid||fault!==""))throw Error("activate mismatch "+error);
        if(valid&&fault!=="after-pointer"){active=k;generation++;}
       }
       const s=await db.snapshot();
       if(s.active.generation!==generation||s.active.digest!==(active===null?null:fixtures[active].digest)||JSON.stringify(s.records)!==JSON.stringify(active===null?[]:fixtures[active].records))throw Error("snapshot oracle");
       steps++;
      }
     }finally{db.close();}
    }return steps;
   },{A,B,D});assert.equal(result,1500);console.log("L15-ACT-STEPS",JSON.stringify({engine,result}));
  });
 }finally{if(context)await context.close();if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
});
