'use strict';
const fs=require('node:fs');const {execFileSync}=require('node:child_process');
const prior=execFileSync('git',['show','1c58e788f03e9f3e242dddca40669f550d20fab6:docs/idb-fotos.js'],{encoding:'utf8'});const candidate=fs.readFileSync('docs/idb-fotos.js','utf8');

async function run(prior,candidate){
 let checks=0,scenarios=0;
 const eq=(a,b,l)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(l+': '+JSON.stringify(a)+' != '+JSON.stringify(b));};
 const digest=bytes=>{const x=new Uint8Array(32);for(let i=0;i<bytes.length;i++)x[i%32]=(x[i%32]*31+bytes[i])%256;return x.buffer;};
 const atob=s=>{if(s==='%%%')throw Error('invalid base64');return s;};
 const hash=bytes=>Array.from(new Uint8Array(digest(Uint8Array.from(bytes.split(',')[1],c=>c.charCodeAt(0)))),b=>b.toString(16).padStart(2,'0')).join('');
 const bytes=i=>'data:image/jpeg;base64,content-'+i;
 async function fixture(src,n,seed,mode){
  const perchas=Object.fromEntries(Array.from({length:n},(_,i)=>['rack-'+i,bytes(i%(1+seed%20))]));
  if(mode==='invalid'&&n>2)perchas['rack-2']='data:image/jpeg;base64,%%%';
  const maps={perchas:new Map(),blobs:new Map()},ls=new Map();const hashes=new Set();
  for(const [i,[id,b]] of Object.entries(Object.entries(perchas))){
   if(Number(i)%7===0)maps.perchas.set(id,Number(i)%14?'':undefined);
   if(!b.endsWith('%%%')){const h=hash(b);hashes.add(h);if(Number(i)%11===0)maps.blobs.set(h,mode==='conflict'?bytes(999):b);}
  }
  let batch=0,individual=0,aborts=0,commits=0,opens=0;
  const db={close(){},transaction(names,modeTx){
   const multi=Array.isArray(names);if(multi)batch++;else individual++;
   const staged=Object.fromEntries((multi?names:[names]).map(n=>[n,new Map(maps[n])]));
   let pending=0,scheduled=false,aborted=false,done=false;
   const tx={error:null,abort(){if(aborted||done)return;aborted=true;tx.error=Error('abort');Promise.resolve().then(()=>{if(!done){done=true;aborts++;tx.onabort?.();}});}};
   const finish=()=>{if(pending||scheduled||aborted||done)return;scheduled=true;Promise.resolve().then(()=>{scheduled=false;if(pending||aborted||done)return;for(const [n,stage]of Object.entries(staged)){maps[n].clear();for(const pair of stage)maps[n].set(...pair);}done=true;commits++;tx.oncomplete?.();});};
   const req=(name,type,key,value)=>{const r={};pending++;Promise.resolve().then(()=>{if(aborted||done)return;const stage=staged[name];if(type==='get')r.result=stage.get(key);else if(type==='getKey')r.result=stage.has(key)?key:undefined;else if(type==='add'){if(stage.has(key)){tx.abort();return;}stage.set(key,value);}else if(type==='put')stage.set(key,value);
     if(multi&&mode==='abort'&&batch===1&&name==='perchas'&&type==='add'){tx.abort();return;}
     r.onsuccess?.();pending--;finish();});return r;};
   tx.objectStore=n=>({get:k=>req(n,'get',k),getKey:k=>req(n,'getKey',k),add:(v,k)=>req(n,'add',k,v),put:(v,k)=>req(n,'put',k,v)});
   return tx;
  }};
  const idb={open(){opens++;const req={result:db};Promise.resolve().then(()=>req.onsuccess());return req;}};
  const window={indexedDB:idb,addEventListener(){},AMG:{Aislamiento:{leerFotosDbPreAislamiento:async()=>({perchas,blobs:{}})}}};
  const localStorage={get length(){return ls.size},key:i=>[...ls.keys()][i]??null,getItem:k=>ls.get(k)??null,setItem:(k,v)=>ls.set(k,v)};
  new Function('window','indexedDB','localStorage','crypto','atob','setTimeout','clearTimeout','console',src)(window,idb,localStorage,{subtle:{digest:async(_,b)=>digest(b)}},atob,()=>0,()=>{},{warn(){},error(){}});
  const api=window.OCFotos;const report=await api.rescatarDbPreAislamiento();
  const norm=m=>[...m].sort((a,b)=>a[0].localeCompare(b[0]));
  const proof=[...hashes].sort().map(h=>[h,api.tieneFotoHashConfirmadoEnIdb(h,maps.blobs.get(h))]);
  return{report,perchas:norm(maps.perchas),blobs:norm(maps.blobs),proof,batch,individual,aborts,commits,opens};
 }
 for(let i=0;i<500;i++){
  const n=i%57,mode=['normal','conflict','invalid','abort'][Math.floor(i/57)%4];
  const a=await fixture(prior,n,i,mode),b=await fixture(candidate,n,i,mode);
  eq(b.report,a.report,'same report '+mode);eq(b.perchas,a.perchas,'same shelf slots');eq(b.blobs,a.blobs,'same blobs');eq(b.proof,a.proof,'same exact proof');
  if(mode==='normal'||mode==='conflict'){eq(b.batch,Math.ceil(n/16),'batch count');eq(b.individual,0,'no individual tx');}
  if(mode==='invalid'&&n>2){eq(b.batch,Math.ceil(n/16)-1,'skip invalid batch');eq(b.individual,2*Math.min(n,16)-1,'retry only invalid batch');}
  if(mode==='abort'&&n>1){eq(b.aborts,1,'abort observed');eq(b.individual,2*Math.min(n,16),'retry only aborted batch');}
  scenarios++;
 }
 return{checks,scenarios,scope:'simulated serial multi-store transaction scheduler; native gate separate'};
}

run(prior,candidate).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
