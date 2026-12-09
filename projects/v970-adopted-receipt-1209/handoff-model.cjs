'use strict';
// Finite abstraction of the exact-ID handoff, not a browser/runtime proof.
// At most two actors, two distinct payment identities, one adopted allocation.
// Assumptions: serializable IDB writes; immutable receipt for each opId;
// successful ACK represents a committed receipt; durable readback; no other writers.
// An aborted transaction is a stutter. No fairness or unbounded liveness claim.
const assert=require('node:assert/strict');
const initial={g:0,p:null,a:null,posted:[],alloc:[],opened:[null,null],adopted:false,retired:false,finished:false};
const clone=s=>JSON.parse(JSON.stringify(s));
function edges(s,mutant){
 const out=[],add=(label,edit)=>{const t=clone(s);edit(t);out.push([label,t])};
 for(let i=0;i<2;i++)if(s.opened[i]===null)add("observe "+i,t=>{t.opened[i]=s.g});
 if(s.p===null&&s.g<2)for(let i=0;i<2;i++)if(s.opened[i]!==null&&(mutant==="stale"||s.opened[i]===s.g)){
   const id="p"+(i+1);if(!s.posted.includes(id))add("create "+id,t=>{t.p=id;t.opened[i]=null});
 }
 if(s.p&&!s.posted.includes(s.p))add("commit "+s.p,t=>t.posted.push(s.p));
 if(s.p&&!s.a&&!s.finished)add("adopt "+s.p,t=>{t.a={id:s.p,receipt:null};t.adopted=true});
 if(s.p&&s.posted.includes(s.p)){
  add("ACK "+s.p,t=>{if(t.a?.id===s.p&&mutant!=="handoff")t.a.receipt="r:"+s.p;t.p=null;t.g++;if(t.a?.id===s.p)t.retired=true});
  add("ACK abort",()=>{});
 }
 if(s.a&&!s.a.receipt&&!s.p)add("cancel",t=>{t.a=null;t.finished=true});
 if(s.a?.receipt)add("apply",t=>{t.alloc.push(t.a.id);t.a=null;t.finished=true});
 if(s.a&&s.p===s.a.id&&s.posted.includes(s.p)&&!s.a.receipt)add("replay verified",t=>{t.a.receipt="r:"+s.p});
 return out;
}
function bad(prev,label,s){
 if(label.startsWith("create")&&prev.g!==prev.opened[label.endsWith("p1")?0:1])return "stale new payment admitted";
 if(s.a?.receipt&&s.a.receipt!=="r:"+s.a.id)return "wrong receipt";
 if(s.a?.receipt&&!s.posted.includes(s.a.id))return "uncommitted receipt";
 if(s.retired&&s.a&&!s.finished&&!s.a.receipt)return "adopted confirmed payment stranded";
 if(new Set(s.posted).size!==s.posted.length)return "duplicate effect";
 if(s.alloc.some(id=>!s.posted.includes(id)))return "allocation without payment";
 return null;
}
function explore(mutant){
 let q=[[initial,[]]],seen=new Set([JSON.stringify(initial)]),n=0,transitions=0,max=0;
 while(q.length){const [s,trace]=q.shift();n++;max=Math.max(max,trace.length);for(const [label,t] of edges(s,mutant)){transitions++;const err=bad(s,label,t);if(err)return {mutant,err,trace:[...trace,label],states:n,transitions};const k=JSON.stringify(t);if(!seen.has(k)){seen.add(k);q.push([t,[...trace,label]])}}}
 return {mutant,states:n,transitions,max,pass:true};
}
const out=[explore('none'),explore('handoff'),explore('stale')];
assert.deepEqual(out[0],{mutant:'none',states:436,transitions:824,max:13,pass:true});
assert.equal(out[1].err,'adopted confirmed payment stranded');
assert.equal(out[2].err,'stale new payment admitted');
console.log(JSON.stringify(out,null,2));
