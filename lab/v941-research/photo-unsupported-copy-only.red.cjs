'use strict';
const fs=require('node:fs');
const source=fs.readFileSync('docs/idb-fotos.js','utf8');

async function run(source){
 const eq=(a,b,l)=>{if(a!==b)throw Error(l+': '+String(a)+' != '+String(b));};
 const old='data:image/jpeg;base64,b2xk',fresh='data:image/jpeg;base64,bmV3',id='rack';
 async function fixture(route){
  const ls=new Map([['f123_foto_percha_'+id,fresh]]),writes=[];
  const localStorage={get length(){return ls.size},key:i=>[...ls.keys()][i]??null,getItem:k=>ls.get(k)??null,setItem:(k,v)=>{writes.push([k,v]);ls.set(k,v);}};
  const window={addEventListener(){},AMG:{Aislamiento:{leerFotosDbPreAislamiento:async()=>({perchas:{[id]:old},blobs:{}}),leerFotosLocalStoragePreAislamiento:()=>({perchas:{[id]:old},blobs:{}})}}};
  // Hashing is stubbed because the counterexample concerns the by-ID slot.
  const crypto={subtle:{digest:async()=>new Uint8Array(32).buffer}};
  const atob=s=>s==='b2xk'?'old':s==='bmV3'?'new':(()=>{throw Error('unexpected base64')})();
  new Function('window','localStorage','crypto','atob','console',source)(window,localStorage,crypto,atob,{error(){},warn(){}});
  eq(window.OCFotos.soportado(),false,'no IndexedDB');
  const result=await (route==='db'?window.OCFotos.rescatarDbPreAislamiento():window.OCFotos.rescatarLocalStoragePreAislamiento());
  eq(ls.get('f123_foto_percha_'+id),old,'RED existing newer overwritten');
  eq(result.perchas,1,'reports copy');
  eq(writes.filter(x=>x[0]==='f123_foto_percha_'+id).length,1,'one overwrite');
  return {route,result,byId:ls.get('f123_foto_percha_'+id)};
 }
 return {witnesses:await Promise.all(['db','raw'].map(fixture)),checks:8};
}

run(source).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
