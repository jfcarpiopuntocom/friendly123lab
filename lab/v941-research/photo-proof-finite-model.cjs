'use strict';
// Finite abstract model, not runtime or proof of actual browser storage.
const ABSENT=0,A=1,A_EQ=2,B=3;
const digest=x=>x===A||x===A_EQ?1:x===B?2:0;
const key=s=>JSON.stringify(s);
const exact=s=>s.proof.every(p=>p===ABSENT||p===s.value);
const binary=s=>s.proof.every(p=>p===ABSENT||(s.value!==ABSENT&&digest(p)===digest(s.value)));
function actions(config){
 const out=[];
 for(let tab=0;tab<2;tab++){
  for(const v of config.validOnly?[A,A_EQ]:[A,A_EQ,B]){
   out.push({type:'put',tab,v},{type:'rescue',tab,v});
  }
  out.push({type:'read',tab},{type:'reset',tab});
 }
 if(config.evict)out.push({type:'evict'});
 return out;
}
function step(s,a,c){
 const t={value:s.value,proof:[...s.proof]};
 if(a.type==='evict'){t.value=ABSENT;return t;}
 if(a.type==='read'){t.proof[a.tab]=t.value;return t;}
 if(a.type==='reset'){t.proof[a.tab]=ABSENT;return t;}
 if(a.type==='rescue'){
  if(t.value===ABSENT)t.value=a.v;
  t.proof[a.tab]=t.value;
  return t;
 }
 if(a.type==='put'){
  if(!c.mutable&&t.value!==ABSENT&&t.value!==a.v){t.proof[a.tab]=ABSENT;return t;}
  t.value=a.v;t.proof[a.tab]=a.v;return t;
 }
 throw Error('unknown action');
}
function check(config){
 const first={value:ABSENT,proof:[ABSENT,ABSENT]},todo=[{s:first,trace:[]}],seen=new Set([key(first)]),acts=actions(config);
 let transitions=0,rescueViolation=null,exactWitness=null,binaryWitness=null;
 for(let i=0;i<todo.length;i++){
  const {s,trace}=todo[i];
  if(!exact(s)&&!exactWitness)exactWitness={trace,state:s};
  if(!binary(s)&&!binaryWitness)binaryWitness={trace,state:s};
  for(const a of acts){
   const t=step(s,a,config);transitions++;
   if(a.type==='rescue'&&s.value!==ABSENT&&t.value!==s.value&&!rescueViolation)rescueViolation={trace:[...trace,a],state:t};
   const k=key(t);if(!seen.has(k)){seen.add(k);todo.push({s:t,trace:[...trace,a]});}
  }
 }
 return{config,states:seen.size,transitions,rescueViolation,exactWitness,binaryWitness};
}
function run(){
 const configurations=[
  {mutable:true,validOnly:false,evict:false},
  {mutable:true,validOnly:true,evict:false},
  {mutable:false,validOnly:false,evict:false},
  {mutable:false,validOnly:true,evict:true}
 ];
 const result=configurations.map(check);
 const assert=(v,label)=>{if(!v)throw Error(label);};
 assert(result.every(x=>x.rescueViolation===null),'copy-only operation never overwrites');
 assert(result[0].exactWitness&&result[0].binaryWitness,'mutable arbitrary writer refutes both');
 assert(result[1].exactWitness&&!result[1].binaryWitness,'valid hash alone does not imply exact representation');
 assert(!result[2].exactWitness&&!result[2].binaryWitness,'immutable no-eviction model sound');
 assert(result[3].exactWitness&&result[3].binaryWitness,'eviction refutes permanent proof even with immutable writes');
 return result;
}
if(typeof module!=='undefined')module.exports={run};

if(require.main===module)console.log(JSON.stringify(run(),null,2));
