'use strict';
const { chromium, webkit }=require('playwright');
const { createServer }=require('node:http');
const { execFileSync }=require('node:child_process');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const baseline=execFileSync('git',['show','b7f595c0fbfca358fbefd1ecc619b27b0cbe35a4:docs/idb-fotos.js'],{encoding:'utf8'});
const candidate=fs.readFileSync(process.env.LAB_PHOTO_CANDIDATE||'docs/idb-fotos.js','utf8');
const html='<!doctype html><title>LAB photo rescue</title>';
async function main(){
 const server=createServer((_,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end(html);});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const url='http://127.0.0.1:'+server.address().port;
 try{
 for(const [engine,driver] of Object.entries({chromium,webkit})){
  const browser=await driver.launch();
  let checks=0;
  const eq=(a,b,l)=>{assert.deepEqual(a,b,engine+': '+l);checks++;};
  try{
   for(const [label,src] of [['RED',baseline],['GREEN',candidate]]){
    for(const route of ['db','raw','legacy','blob-db','blob-raw']){
     const context=await browser.newContext();
     try{
      const page=await context.newPage();await page.goto(url);await page.addScriptTag({content:src});
      const result=await page.evaluate(async ({route})=>{
       const old='data:image/jpeg;base64,b2xk',fresh='data:image/jpeg;base64,bmV3',hash=await OCFotos.hashDeDataUrl(old);
       const store=route.startsWith('blob')?'blobs':'perchas',key=store==='blobs'?hash:'rack';
       const packet=store==='blobs'?{perchas:{},blobs:{[key]:old}}:{perchas:{[key]:old},blobs:{}};
       const empty={perchas:{},blobs:{}};
       window.AMG={Aislamiento:{leerFotosDbPreAislamiento:async()=>['db','blob-db'].includes(route)?packet:empty,leerFotosLocalStoragePreAislamiento:()=>['raw','blob-raw'].includes(route)?packet:empty}};
       if(route==='legacy')localStorage.setItem('f123_foto_percha_rack',old);
       // Open both real IDB connections before interposing transaction order.
       await OCFotos.guardarFoto('warm','warm');
       const peer=await new Promise((resolve,reject)=>{const req=indexedDB.open('f123_fotos',2);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
       const proto=IDBDatabase.prototype,native=proto.transaction;
       let interposed=0,pending=null;
       proto.transaction=function(name,mode,...args){
        const tx=native.call(this,name,mode,...args);
        if(this!==peer&&(name===store||(Array.isArray(name)&&name.includes(store)))&&!interposed){
         interposed++;
         const other=native.call(peer,store,'readwrite');
         other.objectStore(store).put(fresh,key);
         pending=new Promise((resolve,reject)=>{other.oncomplete=resolve;other.onerror=()=>reject(other.error);other.onabort=()=>reject(other.error||Error('abort'));});
        }
        return tx;
       };
       let report;
       try{
        if(route==='legacy')await OCFotos.migrarSiHaceFalta();
        else report=await (['db','blob-db'].includes(route)?OCFotos.rescatarDbPreAislamiento():OCFotos.rescatarLocalStoragePreAislamiento());
        if(pending)await pending;
       }finally{proto.transaction=native;}
       const actual=await new Promise((resolve,reject)=>{const tx=peer.transaction(store,'readonly'),req=tx.objectStore(store).get(key);tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);});
       const historical=await OCFotos.leerPorHash(hash);
       peer.close();
       return {old,fresh,actual,historical,interposed,report,source:localStorage.getItem('f123_foto_percha_rack')};
      },{route});
      eq(result.interposed,1,route+' interposed');
      eq(result.actual,label==='RED'?result.old:result.fresh,route+' deterministic race '+label);
      if(route==='legacy')eq(result.source,result.old,'legacy retained');
      if(!route.startsWith('blob'))eq(result.historical,result.old,'historical bytes still accessible');
     }finally{await context.close();}
    }
    const context=await browser.newContext();
    try{
     const page=await context.newPage();await page.goto(url);await page.addScriptTag({content:src});
     const proof=await page.evaluate(async ()=>{
      const b='data:image/jpeg;base64,b2xk',h=await OCFotos.hashDeDataUrl(b);
      const ack=await OCFotos.guardarPorHash(h,b),before=OCFotos.tieneFotoHashConfirmadoEnIdb(h,b);
      dispatchEvent(new PageTransitionEvent('pageshow',{persisted:false}));
      const ordinary=OCFotos.tieneFotoHashConfirmadoEnIdb(h,b);
      dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
      const after=OCFotos.tieneFotoHashConfirmadoEnIdb(h,b);
      const read=await OCFotos.leerPorHash(h),revalidated=OCFotos.tieneFotoHashConfirmadoEnIdb(h,b);
      return {ack,before,ordinary,after,read:read===b,revalidated};
     });
     eq(proof,{ack:true,before:true,ordinary:true,after:label==='RED',read:true,revalidated:true},'synthetic persisted pageshow lifecycle');
    }finally{await context.close();}
   }
   // Candidate: actual full module conflict, absent, undefined and no overwrite.
   const context=await browser.newContext();
   try{
    const page=await context.newPage();await page.goto(url);await page.addScriptTag({content:candidate});
    const r=await page.evaluate(async()=>{
     const old='data:image/jpeg;base64,b2xk',fresh='data:image/jpeg;base64,bmV3',h=await OCFotos.hashDeDataUrl(old);
     await OCFotos.guardarPorHash(h,fresh);
     await OCFotos.guardarFoto('empty','');
     const peer=await new Promise((resolve,reject)=>{const q=indexedDB.open('f123_fotos',2);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
     await new Promise((resolve,reject)=>{const tx=peer.transaction('perchas','readwrite');tx.objectStore('perchas').put(undefined,'undef');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
     window.AMG={Aislamiento:{leerFotosDbPreAislamiento:async()=>({perchas:{empty:old,undef:old,absent:old},blobs:{[h]:old}})}};
     const report=await OCFotos.rescatarDbPreAislamiento();
     const slots=await new Promise((resolve,reject)=>{const tx=peer.transaction('perchas','readonly'),s=tx.objectStore('perchas'),a=s.get('empty'),b=s.getKey('undef'),c=s.get('absent');tx.oncomplete=()=>resolve([a.result,b.result,c.result]);tx.onerror=()=>reject(tx.error);});
     const stored=await OCFotos.leerPorHash(h);
     peer.close();
     return {report,slots,stored,old,fresh};
    });
    eq(r.slots,['','undef',r.old],'presence incl empty and undefined');
    eq(r.report.perchas,1,'only absent slot filled');
    eq(r.stored,r.fresh,'conflicting content retained');
    eq(r.report.blobsPendientes,4,'three blocked blindages plus raw blob conflict');
   }finally{await context.close();}
   // Public guardarPorHash still permits a mutable key across tabs. The
   // rescue-only candidate deliberately does not rewrite the public contract.
   const shared=await browser.newContext();
   try{
    const p=await shared.newPage(),q=await shared.newPage();
    await Promise.all([p.goto(url),q.goto(url)]);
    await Promise.all([p.addScriptTag({content:candidate}),q.addScriptTag({content:candidate})]);
    const pair=await p.evaluate(async()=>{const a='data:image/jpeg;base64,b2xk',h=await OCFotos.hashDeDataUrl(a);return {a,h,ok:await OCFotos.guardarPorHash(h,a)};});
    eq(pair.ok,true,'initial commit');
    eq(await q.evaluate(async h=>OCFotos.guardarPorHash(h,'data:image/jpeg;base64,bmV3'),pair.h),true,'second public put');
    const observation=await p.evaluate(async({h,a})=>{const stale=OCFotos.tieneFotoHashConfirmadoEnIdb(h,a),bytes=await OCFotos.leerPorHash(h);return {stale,changed:bytes!==a,revoked:!OCFotos.tieneFotoHashConfirmadoEnIdb(h,a)};},pair);
    eq(observation,{stale:true,changed:true,revoked:true},'remaining cross-tab stale proof counterexample');
   }finally{await shared.close();}
   console.log(JSON.stringify({engine,checks,nativeRaceFamilies:5,rescueContentConflictPreserved:true,publicPutWitness:true}));
  }finally{await browser.close();}
 }
 }finally{await new Promise(r=>server.close(r));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
