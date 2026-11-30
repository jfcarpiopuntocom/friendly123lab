'use strict';
const {test}=require("node:test"),assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),{chromium,webkit}=require("playwright"),C=require("./l15-segment-codec.cjs");
const code=fs.readFileSync(require.resolve("./l15-idb-local-overlay.js"),"utf8");
const guard='if(q.result!==undefined&&q.result!==row.value)throw Error("local/cut conflict");';
assert.equal(code.split(guard).length,2);
const mutant=code.replace(guard,"/* deliberately skip local/cut conflict */");
const fact=(opId,cents)=>({opId,cents,kind:"sale"});
const fixture=(records,size=2)=>{const x=C.encode(records,size),m=JSON.parse(x.manifest);let off=0;return {records,digest:x.digest,manifest:[...x.manifest],frames:m.entries.map(e=>{const b=[...x.body.subarray(off,off+e.wire)];off+=e.wire;return b;})};};
const a=fact("a",10),b=fact("b",20),l=fact("local",30),q=fact("after",40),bad=fact("local",31);
const A=fixture([a]),B=fixture([a,b,l]),D=fixture([a,bad]),E=fixture([a,b]);
function oracle(remote,local){
 const out=new Map();for(const f of [...remote,...local]){if(out.has(f.opId))assert.deepEqual(out.get(f.opId),f);out.set(f.opId,f);}
 return [...out.values()].sort((a,b)=>a.opId<b.opId?-1:a.opId>b.opId?1:0);
}
for(const [engine,launcher] of Object.entries({chromium,webkit}))test(engine+" durable local overlay",{timeout:180000},async t=>{
 let server,browser,context;
 try{
  server=http.createServer((req,res)=>{if(req.url==="/code.js"||req.url==="/mutant.js"){res.setHeader("Content-Type","application/javascript");res.end(req.url==="/code.js"?code:mutant);}else{res.setHeader("Content-Type","text/html");res.end('<!doctype html><script src="'+(req.url==="/mutant"?"/mutant.js":"/code.js")+'"></script>');}});
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});const origin="http://127.0.0.1:"+server.address().port;
  browser=await launcher.launch();context=await browser.newContext();await context.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const p=await context.newPage();await p.goto(origin);
  const setup=(p,name)=>p.evaluate(async name=>{window.db=await L15Overlay.open(name,"synthetic");window.cuts={};window.fixtures={};},name);
  const stage=(p,k,f)=>p.evaluate(async ({k,f})=>{fixtures[k]=f;cuts[k]=await db.stage(new Uint8Array(f.manifest),f.digest);},{k,f});
  const apply=(p,k,i,fault="")=>p.evaluate(({k,i,fault})=>cuts[k].apply(i,new Uint8Array(fixtures[k].frames[i]),fault),{k,i,fault});
  const pointer=p=>p.evaluate(()=>db.pointer());
  const activate=(p,k,prior,fault="")=>p.evaluate(({k,prior,fault})=>cuts[k].activate(prior,fault),{k,prior,fault});
  const append=(p,f,fault="")=>p.evaluate(({f,fault})=>db.appendLocal(JSON.stringify(f),fault),{f,fault});
  async function fill(p,k,f){await stage(p,k,f);for(let i=0;i<f.frames.length;i++)await apply(p,k,i);}
  async function check(p,f,local,generation){const s=await p.evaluate(()=>db.snapshot());assert.equal(s.active.digest,f?f.digest:null);assert.equal(s.active.generation,generation);assert.deepEqual(s.facts,oracle(f?f.records:[],local));assert.equal(s.localCount,local.length);}
  async function initial(name){await setup(p,name);const prior=await pointer(p);await fill(p,"a",A);await activate(p,"a",prior);return pointer(p);}
  await t.test("local facts during staging survive, exact overlap deduplicates, later cut missing local retains it",async()=>{
   let prior=await initial("overlay");
   assert.equal((await append(p,a)).replay,false);
   await stage(p,"b",B);await apply(p,"b",0);await append(p,l);
   await check(p,A,[a,l],1);
   await apply(p,"b",1);
   await assert.rejects(activate(p,"b",prior,"after-pointer"),/abort activation/);await check(p,A,[a,l],1);
   await assert.rejects(activate(p,"b",prior,"after-complete"),/lost activation ACK/);await check(p,B,[a,l],2);
   await p.evaluate(()=>db.close());await p.reload();await setup(p,"overlay");await stage(p,"b",B);
   assert.equal((await activate(p,"b",prior)).replay,true);
   assert.equal((await append(p,{kind:"sale",cents:30,opId:"local"})).replay,true);
   await append(p,q);prior=await pointer(p);await fill(p,"e",E);await activate(p,"e",prior);
   await check(p,E,[a,l,q],3);await p.evaluate(()=>db.close());
  });
  await t.test("conflicting local/cut identity fails closed; failed local append and lost ACK",async()=>{
   const prior=await initial("conflicts");
   await fill(p,"d",D);await append(p,l);
   await assert.rejects(activate(p,"d",prior),/local\/cut conflict/);
   await assert.rejects(append(p,bad),/local conflict/);
   await assert.rejects(append(p,fact("a",999)),/local\/active conflict/);
   await assert.rejects(append(p,q,"after-local"),/abort local/);await check(p,A,[l],1);
   await assert.rejects(append(p,q,"after-complete"),/lost local ACK/);
   await p.evaluate(()=>db.close());await p.reload();await setup(p,"conflicts");
   assert.equal((await append(p,q)).replay,true);await check(p,A,[l,q],1);
   await assert.rejects(append(p,{opId:"unsafe",cents:9007199254740992}),/safe integer/);
   await p.evaluate(()=>db.close());
  });
  await t.test("conflicting repeated opId inside a segment or across segments never advances coverage",async()=>{
   const prior=await initial("cut-conflict");
   const same=fixture([l,bad],2);await stage(p,"same",same);
   await assert.rejects(apply(p,"same",0),/conflicting opId/);await assert.rejects(activate(p,"same",prior),/incomplete cut/);
   const split=fixture([l,b,bad,q],2);await stage(p,"split",split);await apply(p,"split",0);
   await assert.rejects(apply(p,"split",1),/conflicting opId in cut/);assert.equal((await apply(p,"split",0)).cursor,1);
   await assert.rejects(activate(p,"split",prior),/incomplete cut/);await check(p,A,[],1);
   const duplicate=fixture([l,l,l,fact("__proto__",1),fact("é",2),fact("e\u0301",3)],2);
   await fill(p,"dup",duplicate);await activate(p,"dup",prior);await check(p,duplicate,[],2);await p.evaluate(()=>db.close());
  });
  await t.test("local append races activation: conflict yields exactly one winner; independent local append survives both",async()=>{
   const prior=await initial("race");
   await fill(p,"d",D);const other=await context.newPage();await other.goto(origin);await setup(other,"race");
   const r=await Promise.allSettled([activate(p,"d",prior),append(other,l)]);
   assert.equal(r.filter(v=>v.status==="fulfilled").length,1);
   if(r[0].status==="fulfilled")await check(p,D,[],2);else await check(p,A,[l],1);
   const cur=await pointer(p);await fill(p,"e",E);
   const s=await Promise.allSettled([activate(p,"e",cur),append(other,q)]);assert.ok(s.every(v=>v.status==="fulfilled"));
   await check(p,E,r[0].status==="fulfilled"?[q]:[l,q],cur.generation+1);
   await other.close();await p.evaluate(()=>db.close());
   console.log("OVERLAY-RACE",JSON.stringify({engine,conflictingWinner:r[0].status==="fulfilled"?"activation":"local",nonconflicting:"both"}));
  });
  await t.test("negative control: removing conflict check admits incompatible active state",async()=>{
   const other=await context.newPage();await other.goto(origin+"/mutant");await setup(other,"mutant");
   const prior=await pointer(other);await append(other,l);await fill(other,"d",D);await activate(other,"d",prior);
   await assert.rejects(other.evaluate(()=>db.snapshot()),/visible conflict/);await other.close();
  });
  await t.test("50 seeded schedules with independent union oracle",async()=>{
   const steps=await p.evaluate(async ({A,B,D,E,localFacts})=>{
    let seed=61624;const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return(seed>>>8)%n;};
    const remote=[A,B,D,E];let steps=0;
    for(let i=0;i<50;i++){
     const db=await L15Overlay.open("schedule-"+i,"synthetic"),cuts=[],cursors=[0,0,0,0],local=new Map();let active=-1,generation=0;
     try{
      for(const f of remote)cuts.push(await db.stage(new Uint8Array(f.manifest),f.digest));
      for(let j=0;j<40;j++){
       const k=rand(4),f=remote[k],op=rand(3);
       if(op===0){
        const index=rand(f.frames.length),fault=["","after-cursor","after-complete"][rand(3)];let error;
        try{await cuts[k].apply(index,new Uint8Array(f.frames[index]),fault);}catch(e){error=e;}
        const gap=index>cursors[k],abort=index===cursors[k]&&fault==="after-cursor",lost=!gap&&!abort&&fault==="after-complete";
        if(!!error!==(gap||abort||lost))throw Error("segment outcome");
        if(index===cursors[k]&&!abort)cursors[k]++;
       }else if(op===1){
        const fact=localFacts[rand(localFacts.length)],fault=["","after-local","after-complete"][rand(3)];
        const prior=local.get(fact.opId),other=active<0?null:remote[active].records.find(v=>v.opId===fact.opId);
        const conflict=(prior&&prior.cents!==fact.cents)||(other&&other.cents!==fact.cents),abort=!prior&&fault==="after-local";
        let error;try{await db.appendLocal(JSON.stringify(fact),fault);}catch(e){error=e;}
        if(!!error!==!!(conflict||abort||fault==="after-complete"))throw Error("local outcome "+error);
        if(!conflict&&!abort)local.set(fact.opId,fact);
       }else{
        const prior=await db.pointer(),fault=["","after-pointer","after-complete"][rand(3)];
        const conflict=f.records.some(v=>local.has(v.opId)&&local.get(v.opId).cents!==v.cents),valid=cursors[k]===f.frames.length&&active!==k&&!conflict;
        let error;try{await cuts[k].activate(prior,fault);}catch(e){error=e;}
        if(!!error!==(!valid||fault!==""))throw Error("activation outcome "+error);
        if(valid&&fault!=="after-pointer"){active=k;generation++;}
       }
       const want=new Map();for(const x of [...(active<0?[]:remote[active].records),...local.values()])want.set(x.opId,x.cents);
       const got=await db.snapshot();
       if(got.active.generation!==generation||got.active.digest!==(active<0?null:remote[active].digest)||got.localCount!==local.size||got.facts.length!==want.size||got.facts.some(x=>want.get(x.opId)!==x.cents))throw Error("union oracle "+i+"/"+j);
       steps++;
      }
     }finally{db.close();}
    }return steps;
   },{A,B,D,E,localFacts:[a,b,l,bad,q]});
   assert.equal(steps,2000);console.log("OVERLAY-STEPS",JSON.stringify({engine,steps}));
  });
 }finally{if(context)await context.close();if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
});
