'use strict';
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const M=require("./l07-cursor-model.cjs");
test("L07 finite fixpoint: safety across every reachable state and action",()=>{
 const r=M.explore();assert.equal(r.reason,null);assert.equal(r.states,64);assert.equal(r.edges,1152);
 for(const s of r.reachable)assert.equal(M.recover(s).recovered,true);
 console.log("L07",JSON.stringify({states:r.states,edges:r.edges,conditionalRecovery:r.reachable.length}));
});
test("L28 guard mutations yield minimal counterexamples",()=>{
 const expected={"no-prefix":["cursor-covers-missing-fact",1],"no-monotone":["cursor-regression",6],"false-recovered":["false-recovery",5],"no-fence":["foreign-generation-effect",1]};
 for(const [mutation,[reason,length]] of Object.entries(expected)){
  const r=M.explore(mutation);assert.equal(r.reason,reason);assert.equal(r.trace.length,length);
  console.log("L28",JSON.stringify({mutation,reason,trace:r.trace}));
 }
});
const src=fs.readFileSync(path.join(__dirname,"../../docs/sync-realtime.js"),"utf8");
const start=src.indexOf("  function recibirPaginaPull(m)"),end=src.indexOf("  function pullDelRelay()",start);
assert.ok(start>=0&&end>start);
const code=src.slice(start,end);
function rig(fail=false){
 let cursor={rev:3,seq:10},recovered=0,pulls=0,timers=0;
 const receive=new Function("localStorage","clavePullRelay","pullDelRelay","setTimeout","ws","let _paginasPull=0;"+code+";return recibirPaginaPull;")(
 {setItem(k,v){if(fail)throw Object.assign(Error("synthetic quota"),{name:"QuotaExceededError"});cursor=JSON.parse(v);}},
 ()=>"synthetic-scope",()=>pulls++,()=>timers++,{markRecovered(){recovered++}});
 return {receive,state:()=>({cursor,recovered,pulls,timers})};
}
test("KNOWN RED source: quota failure marks recovered (not a product PASS)",()=>{
 const r=rig(true);r.receive({rev:4,seq:11,more:false});
 assert.deepEqual(r.state(),{cursor:{rev:3,seq:10},recovered:1,pulls:0,timers:0});
});
test("KNOWN RED source: stale cursor schedules 16 immediate pulls and one timer",()=>{
 const r=rig(true);for(let i=0;i<17;i++)r.receive({rev:4,seq:11,more:true});
 assert.deepEqual(r.state(),{cursor:{rev:3,seq:10},recovered:0,pulls:16,timers:1});
});
test("KNOWN RED source: same revision seq 20 -> 10",()=>{
 const r=rig();r.receive({rev:3,seq:20,more:true});r.receive({rev:3,seq:10,more:false});
 assert.deepEqual(r.state(),{cursor:{rev:3,seq:10},recovered:1,pulls:1,timers:0});
});
test("positive source control: cursor written before recovery callback",()=>{
 const r=rig();r.receive({rev:4,seq:11,more:false});
 assert.deepEqual(r.state(),{cursor:{rev:4,seq:11},recovered:1,pulls:0,timers:0});
});
