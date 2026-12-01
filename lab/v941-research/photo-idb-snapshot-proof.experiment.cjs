'use strict';
const fs=require('node:fs');
const idb=fs.readFileSync('docs/idb-fotos.js','utf8'),backend=fs.readFileSync('docs/mock-backend.js','utf8');
function variant(code){
 const edits=[
 ['if (dbPromise === promise) dbPromise = null;\n        _fotoBytesIdbConfirmados.clear();','if (dbPromise === promise) {\n          dbPromise = null;\n          _fotoBytesIdbConfirmados.clear();\n        }'],
 ['if (settled) { db.close(); return; }\n        settled = true;','if (settled) { db.close(); return; }\n        if (dbPromise !== promise) { db.close(); fail(new Error("Obsolete photo DB open")); return; }\n        settled = true;'],
 ['if (ev && ev.persisted) { dbPromise = null; dbActual = null; }','if (ev && ev.persisted) { dbPromise = null; dbActual = null; _fotoBytesIdbConfirmados.clear(); }'],
 ['_recordarFotoIdbConfirmada(hash, dataUrl); // tx.oncomplete ACK','if (db === dbActual) _recordarFotoIdbConfirmada(hash, dataUrl); // tx.oncomplete ACK'],
 ['if (dataUrl) _recordarFotoIdbConfirmada(hash, dataUrl);\n    else _fotoBytesIdbConfirmados.delete(String(hash));','if (db === dbActual) {\n      if (dataUrl) _recordarFotoIdbConfirmada(hash, dataUrl);\n      else _fotoBytesIdbConfirmados.delete(String(hash));\n    }']
 ];
 for(const [a,b] of edits){if(code.split(a).length!==2)throw Error('anchor not unique: '+a);code=code.replace(a,b);}
 return code;
}

async function run(idb,backend){
 const a=backend.indexOf('  function _estadoParaGuardarSinFotos('),b=backend.indexOf('  function _guardarEstadoLocalAhora(',a);
 if(a<0||b<a)throw Error('source anchors');
 const helper=backend.slice(a,b),save=backend.slice(b,b+4900).match(/const crudo = (JSON\.stringify\([^\n;]+\));/);
 if(!save)throw Error('actual serializer unavailable');
 const h='synthetic-hash',photo='data:image/jpeg;base64,'+'A'.repeat(420*1024);
 let checks=0;
 const eq=(a,b,label)=>{checks++;if(a!==b)throw Error(label+': '+String(a)+' != '+String(b));};
 const tick=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
 async function scenario(src,restore){
  let open,tx,listener;const store=new Map();
  const factory={open(){return open={};}};
  const window={indexedDB:factory,addEventListener:(n,fn)=>{if(n==='pageshow')listener=fn;}};
  new Function('window','indexedDB','localStorage','setTimeout','clearTimeout','console',src)(window,factory,{getItem:()=>null},()=>0,()=>{},{error:()=>{}});
  const f=window.OCFotos;
  const p=f.guardarPorHash(h,photo);
  open.result={close(){},transaction(){return tx={objectStore(){return {put(bytes,key){store.set(key,bytes);}};}};}};
  open.onsuccess();await tick();tx.oncomplete();eq(await p,true,'ACK');
  const serialize=new Function('window',helper+'\nreturn vivo=>'+save[1])(window);
  const vivo={productos:[{id:'p',fotoHash:h,foto:photo}],ubicaciones:[{id:'u',fotoHash:h,foto:photo}]};
  const before=JSON.parse(serialize(vivo));
  eq(Object.hasOwn(before.productos[0],'foto'),false,'normal confirmed product compaction');
  eq(Object.hasOwn(before.ubicaciones[0],'foto'),false,'normal confirmed shelf compaction');
  if(restore){store.clear();listener({persisted:true});} // synthetic external loss, no real IDB deletion
  const snap=serialize(vivo),after=JSON.parse(snap);
  eq(vivo.productos[0].foto,photo,'no mutation product');
  eq(vivo.ubicaciones[0].foto,photo,'no mutation shelf');
  eq(after.productos[0].fotoHash,h,'pointer retained');
  eq(after.ubicaciones[0].fotoHash,h,'pointer retained');
  return {inline:after.productos[0].foto===photo&&after.ubicaciones[0].foto===photo,proof:f.tieneFotoHashConfirmadoEnIdb(h,photo),stored:store.has(h),bytes:snap.length};
 }
 const old=await scenario(idb,true),fixed=await scenario(variant(idb),true),stable=await scenario(variant(idb),false);
 eq(old.stored,false,'synthetic store empty');eq(old.proof,true,'RED stale evidence');eq(old.inline,false,'RED actual serializer omits both photos');
 eq(fixed.stored,false,'synthetic store empty');eq(fixed.proof,false,'candidate no stale proof');eq(fixed.inline,true,'candidate actual serializer preserves both');
 eq(stable.inline,false,'ordinary compaction still works');
 return{checks,old,fixed,stable,scope:'synthetic IDB schedule and external loss; actual source serializer, no customer data'};
}

run(idb,backend).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
