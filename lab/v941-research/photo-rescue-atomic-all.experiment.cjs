'use strict';
const source=require('node:fs').readFileSync('docs/idb-fotos.js','utf8');

const start=source.indexOf('  async function rescatarDbPreAislamiento()'),end=source.indexOf('  window.OCFotos =',start);
if(start<0||end<start)throw Error('source boundaries');
const original=source.slice(start,end);
const helper='  async function insertarAusente(nombre,key,bytes){\n    let db=null;\n    try {\n      db=await abrirDB();\n      return await new Promise((resolve,reject)=>{\n        const tx=db.transaction(nombre,"readwrite");\n        let inserted=false;\n        tx.oncomplete=()=>resolve(inserted?"inserted":"exists");\n        tx.onerror=()=>reject(tx.error);\n        tx.onabort=()=>reject(tx.error||new Error("abortada"));\n        const store=tx.objectStore(nombre),req=store.getKey(key);\n        req.onsuccess=()=>{\n          if(req.result!==undefined)return;\n          try{store.add(bytes,key);inserted=true;}catch(err){try{tx.abort();}catch(_){}reject(err);}\n        };\n      });\n    }catch(err){invalidarSiConexionRota(db,err);return "failed";}\n  }\n';
function replace(s,a,b,n=1){if(s.split(a).length!==n+1)throw Error('anchor '+a);return s.split(a).join(b);}
let candidate=helper+original;
candidate=replace(candidate,'          const actual = await leerFotoSoloIdb(id);\n          if (!actual && await guardarFoto(id, bytes)) perchas++;','          if (SOPORTADO ? await insertarAusente(STORE,id,bytes) === "inserted" : !await leerFotoSoloIdb(id) && await guardarFoto(id,bytes)) perchas++;',2);
for(const key of ['hash','objetivo']){
const old='          const actual = await leerHashSoloIdb('+key+');\n          if (!actual && !await guardarPorHash('+key+', bytes)) blobsPendientes++;\n          else if (!actual) blobs++;';
candidate=replace(candidate,old,'          if (SOPORTADO) {\n            const r=await insertarAusente(STORE_BLOBS,'+key+',bytes);\n            if(r==="inserted")blobs++;else if(r==="failed")blobsPendientes++;\n          } else {\n'+old+'\n          }');
}
candidate=replace(candidate,'          const yaIdb = await leerFotoSoloIdb(id);\n          if (!yaIdb) {\n            const ok = await guardarFoto(id, dataUrl);\n            if (!ok) todoOk = false;\n          }','          if (await insertarAusente(STORE,id,dataUrl) === "failed") todoOk=false;');
async function run(){
let checks=0,scenarios=0;
const eq=(a,b,l)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(l+': '+JSON.stringify(a)+' != '+JSON.stringify(b));};
const hash='a'.repeat(64),old='data:image/jpeg;base64,OLD',fresh='data:image/jpeg;base64,NEW';
async function exercise(src,route,mode,supported=true){
const maps={perchas:new Map(),blobs:new Map()},ls=new Map(),target=route.startsWith('blob')?'blobs':'perchas',key=target==='blobs'?hash:'shelf',map=maps[target];
if(mode==='existing')map.set(key,fresh);if(mode==='undefined')map.set(key,undefined);if(mode==='empty')map.set(key,'');
const packet=target==='blobs'?{perchas:{},blobs:{[hash]:old}}:{perchas:{shelf:old},blobs:{}},empty={perchas:{},blobs:{}};
if(route==='legacy')ls.set('f123_foto_percha_shelf',old);
const window={AMG:{Aislamiento:{leerFotosDbPreAislamiento:async()=>['db','blob-db'].includes(route)?packet:empty,leerFotosLocalStoragePreAislamiento:()=>['raw','blob-raw'].includes(route)?packet:empty}}};
const localStorage={get length(){return ls.size},key:i=>[...ls.keys()][i]??null,getItem:k=>ls.get(k)??null,setItem:(k,v)=>ls.set(k,v)};
const read=async(n,k)=>{const m=maps[n],v=m.get(k)||null;if(n===target&&k===key&&mode==='race'&&!m.has(k))m.set(k,fresh);if(n===target&&k===key&&mode==='readerror')return null;return v;};
const write=async(n,k,v)=>{if(n===target&&k===key&&mode==='abort')return false;maps[n].set(k,v);return true;};
const db={transaction(n,m){
if(m!=='readwrite')throw Error('mode');const live=maps[n],tx={error:null};let stage,aborted=false;tx.abort=()=>{aborted=true};
const store={getKey(k){const req={};Promise.resolve().then(()=>{
if(n===target&&k===key&&mode==='race'&&!live.has(k))live.set(k,fresh);
stage=new Map(live);
if(n===target&&k===key&&mode==='readerror'){tx.error=Error('read');tx.onerror();return}
req.result=stage.has(k)?k:undefined;req.onsuccess();
if(aborted||(n===target&&k===key&&mode==='abort')){tx.error=Error('abort');tx.onabort();return;}
live.clear();for(const pair of stage)live.set(...pair);tx.oncomplete();
});return req;},add(v,k){if(stage.has(k))throw Error('constraint');stage.set(k,v);}};
tx.objectStore=()=>store;return tx;}};
const ports={window,localStorage,SOPORTADO:supported,STORE:'perchas',STORE_BLOBS:'blobs',abrirDB:async()=>db,invalidarSiConexionRota:()=>{},guardarFotoContenido:async v=>{maps.blobs.set('content:'+v,v);return 'content:'+v;},leerFotoSoloIdb:k=>read('perchas',k),guardarFoto:(k,v)=>write('perchas',k,v),leerHashSoloIdb:k=>read('blobs',k),guardarPorHash:(k,v)=>write('blobs',k,v),hashDeDataUrl:async()=>hash,console:{warn(){},error(){}},Date:{now:()=>123},leerTodas:async()=>({}),leerTodosPorHash:async()=>({}),_ultimoRescate:{}};
const api=new Function(...Object.keys(ports),src+';return{rescatarDbPreAislamiento,rescatarLocalStoragePreAislamiento,migrarFotosLegacy};')(...Object.values(ports));
const result=route==='legacy'?await api.migrarFotosLegacy():['db','blob-db'].includes(route)?await api.rescatarDbPreAislamiento():await api.rescatarLocalStoragePreAislamiento();
return {result,slot:map.get(key),present:map.has(key),flag:ls.get('f123_fotos_migradas_idb_v1'),perchas:[...maps.perchas],blobs:[...maps.blobs],source:ls.get('f123_foto_percha_shelf')};
}
const routes=['db','raw','legacy','blob-db','blob-raw'];
for(const route of routes){eq((await exercise(original,route,'race')).slot,old,'RED '+route);eq((await exercise(candidate,route,'race')).slot,fresh,'GREEN '+route);}
const bad=await exercise(original,'legacy','readerror');eq(bad.flag,'copy-only','RED marker');eq(bad.slot,old,'RED failed read permits write');
const good=await exercise(candidate,'legacy','readerror');eq(good.present,false,'no write after read failure');eq(good.flag,undefined,'no marker');
for(let i=0;i<1500;i++){
const route=routes[i%5],mode=['absent','existing','race','undefined','empty','abort','readerror'][Math.floor(i/5)%7],x=await exercise(candidate,route,mode);
eq(x.slot,mode==='absent'?old:['existing','race'].includes(mode)?fresh:mode==='empty'?'':undefined,'slot '+route+' '+mode);eq(x.present,!['abort','readerror'].includes(mode),'presence');
if(route==='legacy'){eq(x.source,old,'source');eq(x.flag,['abort','readerror'].includes(mode)?undefined:'copy-only','flag');}
if(route.startsWith('blob')){eq(x.result.blobs,mode==='absent'?1:0,'insert count');eq(x.result.blobsPendientes,['abort','readerror'].includes(mode)?1:0,'pending');}
if(['absent','existing'].includes(mode)){const y=await exercise(original,route,mode);eq(x,y,'ordinary parity');}
scenarios++;
}
for(const route of routes.filter(x=>x!=='legacy'))eq(await exercise(original,route,'absent',false),await exercise(candidate,route,'absent',false),'unsupported parity');
return{checks,scenarios,redFamilies:6,candidateDelta:candidate.length-original.length};
}

run().then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
