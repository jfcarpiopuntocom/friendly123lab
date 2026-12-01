'use strict';
const { chromium, webkit }=require('playwright');
const {createServer}=require('node:http');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const input=fs.readFileSync('lab/v941-research/photo-rescue-proof-tristate.experiment.cjs','utf8');
const a=input.indexOf('async function insertEvidence('),b=input.indexOf('\nasync function run()',a);
assert.ok(a>=0&&b>a);
const source=input.slice(a,b);
async function main(){
 const server=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>isolated photo IDB gate</title>');});
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});
 const url='http://127.0.0.1:'+server.address().port;
 try {
 for(const [name,engine] of Object.entries({chromium,webkit})){
  const browser=await engine.launch({headless:true});
  try{
   const ctx=await browser.newContext(),pages=await Promise.all([ctx.newPage(),ctx.newPage()]);
   await Promise.all(pages.map(p=>p.goto(url)));
   await Promise.all(pages.map(p=>p.evaluate(async source=>{
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('lab-photo-'+location.port,1);r.onupgradeneeded=()=>{r.result.createObjectStore('perchas');r.result.createObjectStore('blobs');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    window.db=db;window.proof=new Map();window.insertEvidence=new Function('return ('+source+')')();
    window.insert=(store,key,value)=>insertEvidence(db,store,key,value,()=>db,proof);
    window.read=(store,key)=>new Promise((resolve,reject)=>{const tx=db.transaction(store,'readonly');const s=tx.objectStore(store),r=s.get(key),k=s.getKey(key);tx.oncomplete=()=>resolve({present:k.result!==undefined,value:r.result});tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('abort'));});
    window.write=(store,key,value)=>new Promise((resolve,reject)=>{const tx=db.transaction(store,'readwrite');tx.objectStore(store).put(value,key);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('abort'));tx.onerror=()=>reject(tx.error);});
   },source)));
   let checks=0;
   const eq=(a,b,l)=>{assert.deepEqual(a,b,l);checks++;};
   for(let i=0;i<80;i++){
    const key='race-'+i,store=i%2?'blobs':'perchas';
    const results=await Promise.all(pages.map((p,j)=>p.evaluate(({store,key,value})=>insert(store,key,value),{store,key,value:'bytes-'+j})));
    const inserted=results.indexOf('inserted');eq(results.filter(x=>x==='inserted').length,1,'exactly one insert');eq(results[1-inserted],store==='blobs'?'conflict':'exists','loser status');
    const actual=await pages[0].evaluate(({store,key})=>read(store,key),{store,key});eq(actual,{present:true,value:'bytes-'+inserted},'committed winner');
   }
   for(const store of ['perchas','blobs']){
    for(const [i,value] of [undefined,'','old'].entries()){
     const key=store+'-present-'+i;
     await pages[0].evaluate(({store,key,value})=>write(store,key,value),{store,key,value});
     eq(await pages[1].evaluate(({store,key})=>insert(store,key,'new'),{store,key}),store==='blobs'?'conflict':'exists','existing slot retained');
     eq(await pages[0].evaluate(({store,key})=>read(store,key),{store,key}),{present:true,value},'existing bytes unchanged');
    }
    const result=await pages[0].evaluate(async store=>{
     const key=store+'-abort';const proxy={transaction(...args){const tx=db.transaction(...args);return new Proxy(tx,{get(t,p){if(p==='objectStore')return name=>{const s=t.objectStore(name);return new Proxy(s,{get(o,k){if(k==='add')return(...args)=>{const r=o.add(...args);t.abort();return r;};const v=Reflect.get(o,k,o);return typeof v==='function'?v.bind(o):v;}});};const v=Reflect.get(t,p,t);return typeof v==='function'?v.bind(t):v;},set(t,p,v){return Reflect.set(t,p,v,t);}});}};
     const r=await insertEvidence(proxy,store,key,'new',()=>proxy,proof);return {r,record:await read(store,key),proof:proof.has(key)};
    },store);
    eq(result,{r:'failed',record:{present:false,value:undefined},proof:false},'native abort no ACK');
   }
   await pages[0].reload();
   const after=await pages[0].evaluate(async()=>{
     const d=await new Promise((resolve,reject)=>{const r=indexedDB.open('lab-photo-'+location.port,1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
     const x=await new Promise((resolve,reject)=>{const tx=d.transaction('perchas','readonly'),r=tx.objectStore('perchas').get('race-0');tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);});d.close();return x;
   });
   eq(['bytes-0','bytes-1'].includes(after),true,'reload retains committed bytes');
   console.log(JSON.stringify({engine:name,checks,races:80}));
   await ctx.close();
  }finally{await browser.close();}
 }
 }finally{await new Promise(r=>server.close(r));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
