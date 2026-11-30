'use strict';
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),{spawnSync}=require("node:child_process");
const C=require("./l15-segment-codec.cjs"),A=require("./l15-atomic-segments.cjs");
const records=[{id:"s",money:100},{id:"s:rev",money:-100},{id:"s",money:100},{id:0,money:2},{id:"é",money:8},{id:"e\u0301",money:9}];
const x=C.encode(records,2),m=JSON.parse(x.manifest);
const frames=[];let off=0;for(const e of m.entries){frames.push(x.body.subarray(off,off+e.wire));off+=e.wire;}
function open(file){return A.open(file,"lab-synthetic-cut",x.manifest,x.digest);}
function fixture(fn){const dir=fs.mkdtempSync(path.join(os.tmpdir(),"l15-atomic-"));try{return fn(path.join(dir,"history.sqlite"));}finally{fs.rmSync(dir,{recursive:true,force:true});}}
function check(file,cursor){const a=open(file);try{assert.deepEqual(a.state(),{cursor,total:3,complete:cursor===3});assert.deepEqual([...a.readCommitted()],records.slice(0,cursor*2));}finally{a.close();}}
test("gaps, malformed frames, wrong scope/cut and replay cannot advance cursor",()=>fixture(file=>{
 const a=open(file);try{
  assert.throws(()=>a.apply(1,frames[1]),/cursor gap/);
  assert.throws(()=>a.apply(0,frames[0].subarray(0,frames[0].length-1)),/segment boundary/);
  assert.throws(()=>a.apply(0,frames[1]));
  assert.throws(()=>A.open(file,"other-scope",x.manifest,x.digest),/scope\/cut mismatch/);
  const different=C.encode([{id:"other"}],2);
  assert.throws(()=>A.open(file,"lab-synthetic-cut",different.manifest,different.digest),/scope\/cut mismatch/);
  assert.deepEqual(a.state(),{cursor:0,total:3,complete:false});
  const ack=a.apply(0,frames[0]);assert.equal(ack.ack,0);assert.equal(ack.cursor,1);assert.equal(ack.replay,false);
  const replay=a.apply(0,frames[0]);assert.equal(replay.replay,true);assert.equal(replay.cursor,1);
  a.apply(1,frames[1]);a.apply(2,frames[2]);assert.equal(a.state().complete,true);
  assert.equal(a.apply(0,frames[0]).cursor,3);
  assert.deepEqual([...a.readCommitted()],records);
 }finally{a.close();}
 check(file,3);
}));
test("fault injection: rollback on failures before commit, lost ACK replay after commit",()=>{
 for(const point of ["after-segment","after-cursor","before-commit","after-commit"])fixture(file=>{
  const a=open(file);try{assert.throws(()=>a.apply(0,frames[0],p=>{if(p===point)throw Error("synthetic quota/response loss");}),/synthetic/);}finally{a.close();}
  const committed=point==="after-commit";check(file,committed?1:0);
  const b=open(file);try{assert.equal(b.apply(0,frames[0]).replay,committed);b.apply(1,frames[1]);b.apply(2,frames[2]);}finally{b.close();}
  check(file,3);
 });
});
test("real process SIGKILL at all four transaction/ACK boundaries",()=>{
 const source=String.raw`
 const A=require(process.env.CODEC);
 const a=A.open(process.env.DB,"lab-synthetic-cut",Buffer.from(process.env.MANIFEST,"base64"),process.env.DIGEST);
 a.apply(Number(process.env.INDEX),Buffer.from(process.env.WIRE,"base64"),p=>{if(p===process.env.POINT)process.kill(process.pid,"SIGKILL");});
 process.exit(91);
 `;
 for(const point of ["after-segment","after-cursor","before-commit","after-commit"])fixture(file=>{
  const a=open(file);a.apply(0,frames[0]);a.close();
  const r=spawnSync(process.execPath,["-e",source],{env:{...process.env,CODEC:require.resolve("./l15-atomic-segments.cjs"),DB:file,MANIFEST:x.manifest.toString("base64"),DIGEST:x.digest,INDEX:"1",WIRE:frames[1].toString("base64"),POINT:point},encoding:"utf8",timeout:10000});
  assert.equal(r.signal,"SIGKILL",r.stderr);const committed=point==="after-commit";check(file,committed?2:1);
  const b=open(file);try{assert.equal(b.apply(1,frames[1]).replay,committed);b.apply(2,frames[2]);}finally{b.close();}
  check(file,3);console.log("L15-KILL",JSON.stringify({point,cursorAfterRestart:committed?2:1,replayed:committed,final:3}));
 });
});
test("two sequential connections observe committed cursor and replay",()=>fixture(file=>{
 const a=open(file),b=open(file);try{
  const x=a.apply(0,frames[0]);const y=b.apply(0,frames[0]);assert.equal(x.replay,false);assert.equal(y.replay,true);assert.equal(b.state().cursor,1);
  assert.throws(()=>b.apply(2,frames[2]),/cursor gap/);a.apply(1,frames[1]);b.apply(2,frames[2]);
  assert.deepEqual([...a.readCommitted()],records);
 }finally{a.close();b.close();}
 check(file,3);
}));
test("200 seeded schedules with replay, gaps, rollback and reopen",()=>{
 let seed=151307;function r(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return(seed>>>8)%n;}
 for(let i=0;i<200;i++)fixture(file=>{
  let cursor=0;
  for(let j=0;j<20;j++){
   const index=r(3),fault=r(5),a=open(file);
   try{
    if(index>cursor)assert.throws(()=>a.apply(index,frames[index]),/cursor gap/);
    else if(fault===0||fault===1){const point=fault===0?"before-commit":"after-commit";assert.throws(()=>a.apply(index,frames[index],p=>{if(p===point)throw Error("fault");}),/fault/);if(fault===1&&index===cursor)cursor++;}
    else{const ack=a.apply(index,frames[index]);assert.equal(ack.replay,index<cursor);if(index===cursor)cursor++;}
   }finally{a.close();}
   check(file,cursor);
  }
  const a=open(file);try{while(cursor<3){a.apply(cursor,frames[cursor]);cursor++;}}finally{a.close();}check(file,3);
 });
});

test("mutation control: removing segment persistence must break the independent prefix oracle",()=>fixture(file=>{
 const source=fs.readFileSync(require.resolve("./l15-atomic-segments.cjs"),"utf8");
 const anchor='db.prepare("INSERT INTO segment VALUES(?,?,?,?)").run(index,e.start,e.count,raw);';
 assert.equal(source.split(anchor).length,2);
 const mutated={exports:{}};
 new Function("module","require",source.replace(anchor,"/* deliberate mutant: missing durable segment */"))(mutated,require);
 const a=mutated.exports.open(file,"lab-synthetic-cut",x.manifest,x.digest);
 try{assert.equal(a.apply(0,frames[0]).cursor,1);}finally{a.close();}
 assert.throws(()=>check(file,1),{code:"ERR_ASSERTION"});
}));
test("two real processes concurrently submit the same frame; one commit and one replay",async()=>{
 const {spawn}=require("node:child_process");
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"l15-race-")),file=path.join(dir,"history.sqlite");
 try{
  const a=open(file);a.close();
  const source='const A=require(process.env.CODEC);const a=A.open(process.env.DB,"lab-synthetic-cut",Buffer.from(process.env.MANIFEST,"base64"),process.env.DIGEST);const r=a.apply(0,Buffer.from(process.env.WIRE,"base64"),p=>{if(p==="after-segment")Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,150);});console.log(JSON.stringify(r));a.close();';
  function child(){return new Promise((resolve,reject)=>{
   const p=spawn(process.execPath,["-e",source],{env:{...process.env,CODEC:require.resolve("./l15-atomic-segments.cjs"),DB:file,MANIFEST:x.manifest.toString("base64"),DIGEST:x.digest,WIRE:frames[0].toString("base64")},stdio:["ignore","pipe","pipe"]});
   let out="",err="";p.stdout.setEncoding("utf8");p.stderr.setEncoding("utf8");p.stdout.on("data",s=>out+=s);p.stderr.on("data",s=>err+=s);p.on("error",reject);
   p.on("close",code=>{try{assert.equal(code,0,err);resolve(JSON.parse(out));}catch(e){reject(e);}});
  });}
  const results=await Promise.all([child(),child()]);
  assert.deepEqual(results.map(r=>r.replay).sort(),[false,true]);
  assert.ok(results.every(r=>r.ack===0&&r.cursor===1));check(file,1);
  console.log("L15-RACE",JSON.stringify(results.map(r=>({replay:r.replay,cursor:r.cursor}))));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
