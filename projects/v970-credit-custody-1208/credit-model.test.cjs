'use strict';
// Abstract bounded model: two tabs, two generations, one notebook/client.
// Backend idempotence, atomic CAS, exact readback and verified ACK are assumptions.
// Not a proof of browser/runtime implementation or liveness. Native tests refine selected traces.
const {test}=require('node:test');const assert=require('node:assert/strict');
function checkModel(mutant='none',maxDepth=12) {
 const initial={g:0,pending:null,created:[],effects:[],released:[],plans:[],tabs:[null,null]};
 const clone=x=>JSON.parse(JSON.stringify(x));
 const valid=(s)=>{
  for(const c of s.created)if(c.opened!==c.g)return 'stale modal created a new reference';
  for(const op of s.effects)if(!s.created.some(c=>c.op===op))return 'dispatch lacked durable reservation';
  for(const op of s.released)if(!s.effects.includes(op))return 'reference released without committed effect';
  for(const c of s.created)if(s.created.filter(d=>d.g===c.g).length>1)return 'multiple references for one generation';
  for(const op of s.plans)if(!s.released.includes(op)||s.plans.filter(x=>x===op).length>1)return 'plan without unique acknowledged release';
  return null;
 };
 const transitions=(s,i)=>{
  const t=s.tabs[i],out=[];
  const add=(label,fn)=>{const n=clone(s);fn(n,n.tabs[i]);out.push([`${i}:${label}`,n]);};
  if(!t){add('open',n=>n.tabs[i]={g:n.g,seen:n.pending,op:null,phase:'open',valid:true});return out;}
  add('crash',n=>n.tabs[i]=null);
  if(t.valid)add('switch',(_,u)=>u.valid=false);
  if(t.phase==='open'&&t.valid&&(t.g===s.g||mutant==='skip-generation')){
   if(s.pending===null&&t.seen===null&&s.g<2)add('reserve', (n,u)=>{const op=`${n.g}:${i}`;n.pending=op;n.created.push({g:n.g,opened:u.g,op});u.op=op;u.phase='reserved';});
   else if(s.pending!==null&&s.pending===t.seen)add('resume',(_,u)=>{u.op=u.seen;u.phase='reserved';});
  }
  if(t.phase==='reserved'&&t.valid&&t.g===s.g&&t.op===s.pending)add('readback',(_,u)=>u.phase='ready');
  if(t.phase==='ready'&&t.valid)add('dispatch',(n,u)=>{if(!n.effects.includes(u.op))n.effects.push(u.op);u.phase='sent';});
  if(mutant==='skip-durable'&&t.phase==='open'&&t.valid)add('dispatch without write',(n,u)=>{u.op=`unsafe:${i}`;n.effects.push(u.op);u.phase='sent';});
  if(t.phase==='sent')add('verified ACK',(_,u)=>u.phase='ack');
  if((t.phase==='ack'||(mutant==='skip-ack'&&t.phase==='reserved'))&&t.valid&&t.op===s.pending)add('release and plan',(n,u)=>{n.released.push(u.op);n.plans.push(u.op);n.pending=null;n.g++;n.tabs[i]=null;});
  return out;
 };
 const queue=[[initial,[]]],seen=new Set([JSON.stringify(initial)]);let edges=0;
 for(let k=0;k<queue.length;k++){const [s,trace]=queue[k];const violation=valid(s);if(violation)return {mutant,states:seen.size,edges,violation,trace};if(trace.length>=maxDepth)continue;
  for(let i=0;i<2;i++)for(const [label,n] of transitions(s,i)){edges++;const key=JSON.stringify(n);if(!seen.has(key)){seen.add(key);queue.push([n,[...trace,label]]);}}
 }
 return {mutant,states:seen.size,edges,violation:null,trace:null};
}
for(const mutant of ['none','skip-generation','skip-durable','skip-ack'])test('credit protocol model '+mutant,()=>{const result=checkModel(mutant);console.log(JSON.stringify(result));if(mutant==='none')assert.equal(result.violation,null);else assert.ok(result.violation,'model mutant survived');});
