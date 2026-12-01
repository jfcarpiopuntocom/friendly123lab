'use strict';
const fs=require('node:fs');
const code=fs.readFileSync('docs/idb-fotos.js','utf8');
async function run(code){
 let checks=0;
 const eq=(a,b,label)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(label+': '+JSON.stringify(a)+' != '+JSON.stringify(b));};
 const start=code.indexOf('  async function guardarFotoConMiniatura('),end=code.indexOf('  // Clave localStorage',start);
 if(start<0||end<start)throw Error('thumbnail source anchors');
 const orig=code.slice(start,end);
 const mini='data:image/jpeg;base64,mini', a='data:image/jpeg;base64,'+'A'.repeat(100), b='data:image/jpeg;base64,'+'B'.repeat(100),hash='a'.repeat(64);
 function thumbnail(src){
  const stored=new Map();
  const store=async(k,v)=>{stored.set(k,v);return true;};
  const api=new Function('crearMiniatura','hashDeDataUrl','guardarPorHash','guardarFotoContenido','leerPorHash','SUFIJO_COMPLETA',src+';return {guardarFotoConMiniatura,leerFotoCompletaPorHash};')(async()=>mini,async x=>x===mini?hash:x===a?'b'.repeat(64):'c'.repeat(64),store,async x=>{await store(x===a?'b'.repeat(64):'c'.repeat(64),x);return x===a?'b'.repeat(64):'c'.repeat(64);},async k=>stored.get(k)||null,'.full');
  return{api,stored};
 }
 const t=thumbnail(orig);eq(await t.api.guardarFotoConMiniatura(a),hash,'first pointer');eq(await t.api.guardarFotoConMiniatura(b),hash,'second pointer');eq(await t.api.leerFotoCompletaPorHash(hash),b,'RED previous full replaced');eq([...t.stored.values()].includes(a),false,'RED old full lost in blob store');
 const s=code.indexOf('  function hashesLegado()'),e=code.indexOf('  // Strict IDB-only read',s);
 const i=code.indexOf('  async function hashesGuardados()'),j=code.indexOf('  // v449:',i);
 if(s<0||e<s||i<0||j<i)throw Error('inventory anchors');
 const inventory=code.slice(i,j),legacy=code.slice(s,e);
 const oldCatch='return hashesLegado(); }';
 if(inventory.split(oldCatch).length!==2)throw Error('fallback anchor not unique');
 const candidate=inventory.replace(oldCatch,'return hashesLegado().filter((k) => !k.endsWith(".full")); }');
 async function get(src,keys,idbKeys,mode){
  const ls={length:keys.length,key:i=>keys[i]};let txCount=0,errors=0;
  const abrirDB=async()=>{if(mode==='openError')throw Error('open failed');return{transaction(){txCount++;const tx={objectStore(){return{getAllKeys(){const req={};Promise.resolve().then(()=>{if(mode==='readError'){req.error=Error('read failed');req.onerror();}else if(mode==='abort'){tx.error=Error('aborted');tx.onabort();}else{req.result=idbKeys;req.onsuccess();}});return req;}};}};return tx;}};};
  const out=await new Function('localStorage','SOPORTADO','abrirDB','console','STORE_BLOBS',legacy+src+';return hashesGuardados;')(ls,mode!=='unsupported',abrirDB,{error(){errors++;}},'blobs')();
  eq(txCount,['success','abort','readError'].includes(mode)?1:0,'transaction branch executed');
  eq(errors,['openError','abort','readError'].includes(mode)?1:0,'error branch executed');
  return out;
 }
 const k=['f123_fotoblob_'+hash,'f123_fotoblob_'+hash+'.full','other'];
 eq(await get(inventory,k,[],'openError'),[hash,hash+'.full'],'RED fallback exposes full inventory key');
 let scenarios=0;
 for(let n=0;n<500;n++){
  const keys=[],raw=[],db=[];
  for(let x=0;x<n%19;x++){
   const h=(n*19+x).toString(16).padStart(64,'0'),v=h+(x%3===0?'.full':'');
   keys.push('f123_fotoblob_'+v);raw.push(v);if(x%2===0)db.push(v);if(x%4===0)db.push(v);
  }
  keys.push('unrelated_'+n);
  for(const mode of ['unsupported','openError','readError','abort','success']){
   const actual=await get(candidate,keys,db,mode);
   const expected=(mode==='success'?[...new Set(db.concat(raw))]:raw).filter(v=>!v.endsWith('.full'));
   eq(actual,expected,'inventory oracle '+mode);
   if(mode==='success'||mode==='unsupported')eq(actual,await get(inventory,keys,db,mode),'stable path parity '+mode);
   scenarios++;
  }
 }
 return{checks,scenarios,redWitnesses:2,candidateDelta:candidate.length-inventory.length,collisionScope:'blob store only; per-id and prior blindarEvidencia may preserve other copies'};
}
run(code).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
