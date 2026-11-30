'use strict';
// Finite reference model, not implementation. 2 generations, 2 pages per
// generation; each page has one distinct immutable fact. Revision/scope change
// is an explicitly authorized action, not inferred from an incoming message.
const actions=[{kind:"switch"},{kind:"crash"}];
for(let epoch=0;epoch<2;epoch++)for(let page=1;page<=2;page++){
  actions.push({kind:"stage",epoch,page},{kind:"commit",epoch,page});
  for(const stored of [false,true])actions.push({kind:"cursor",epoch,page,stored});
}
const initial=()=>({epoch:0,staged:0,durable:0,cursor:0,recovered:false});
const prefix=page=>(1<<page)-1;
const key=s=>JSON.stringify(s);
function step(s,a,mutation="none"){
  if(a.kind==="switch")return s.epoch===0?{...initial(),epoch:1}:s;
  if(a.kind==="crash")return {...s,staged:0,recovered:false};
  if(a.epoch!==s.epoch&&mutation!=="no-fence")return s;
  const bit=1<<(a.page-1);
  if(a.kind==="stage")return {...s,staged:s.staged|bit};
  if(a.kind==="commit")return s.staged&bit?{...s,staged:s.staged&~bit,durable:s.durable|bit}:s;
  if(a.kind!=="cursor")throw Error("unknown action");
  if(mutation!=="no-prefix"&&(s.durable&prefix(a.page))!==prefix(a.page))return s;
  if(mutation!=="no-monotone"&&a.page<s.cursor)return s;
  if(!a.stored&&mutation!=="false-recovered")return s;
  return {...s,cursor:a.stored?a.page:s.cursor,recovered:a.page===2};
}
function violation(before,a,after){
  if(a.epoch!==undefined&&a.epoch!==before.epoch&&key(before)!==key(after))return "foreign-generation-effect";
  if(before.epoch===after.epoch&&after.cursor<before.cursor)return "cursor-regression";
  if((after.durable&prefix(after.cursor))!==prefix(after.cursor))return "cursor-covers-missing-fact";
  if(after.recovered&&(after.cursor!==2||(after.durable&3)!==3))return "false-recovery";
  return null;
}
function explore(mutation="none"){
  const first=initial(),seen=new Map([[key(first),first]]),queue=[{s:first,trace:[]}];
  let edges=0;
  for(let i=0;i<queue.length;i++){
    const {s,trace}=queue[i];
    for(const a of actions){
      const t=step(s,a,mutation),reason=violation(s,a,t);edges++;
      if(reason)return {reason,trace:[...trace,a],before:s,after:t,states:seen.size,edges};
      const k=key(t);if(!seen.has(k)){seen.set(k,t);queue.push({s:t,trace:[...trace,a]});}
    }
  }
  return {reason:null,states:seen.size,edges,reachable:[...seen.values()]};
}
function recover(s){
  // Conditional progress witness: no further crashes/scope changes, data
  // available and every requested write succeeds. Not a fairness theorem.
  const e=s.epoch;
  for(let page=1;page<=2;page++){
    s=step(s,{kind:"stage",epoch:e,page});
    s=step(s,{kind:"commit",epoch:e,page});
  }
  return step(s,{kind:"cursor",epoch:e,page:2,stored:true});
}
module.exports={actions,initial,step,violation,explore,recover};
