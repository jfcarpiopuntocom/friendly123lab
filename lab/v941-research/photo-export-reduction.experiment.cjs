'use strict';
const fs=require('node:fs');const source=fs.readFileSync('docs/idb-fotos.js','utf8');const a=source.indexOf('  async function leerTodosPorHash()'),b=source.indexOf('  // Guarda una foto por su hash',a);if(a<0||b<a)throw Error('source boundaries');const candidate=source.slice(0,a)+"  function completarBlobsLegacy(out, conservar) {\n    try {\n      for (let i = 0; i < localStorage.length; i++) {\n        const k = localStorage.key(i);\n        if (!k || !k.startsWith(\"f123_fotoblob_\")) continue;\n        const hash = k.slice(\"f123_fotoblob_\".length);\n        const dataUrl = localStorage.getItem(k);\n        if (dataUrl && (!conservar || !out[hash])) out[hash] = dataUrl;\n      }\n    } catch (_) {}\n    return out;\n  }\n  async function leerTodosPorHash() {\n    if (!SOPORTADO) return completarBlobsLegacy({}, false);\n    try {\n      const db = await abrirDB();\n      return await new Promise((resolve, reject) => {\n        const tx = db.transaction(STORE_BLOBS, \"readonly\");\n        const store = tx.objectStore(STORE_BLOBS);\n        const out = {};\n        const req = store.openCursor();\n        req.onsuccess = (e) => {\n          const cursor = e.target.result;\n          if (cursor) { out[String(cursor.key)] = cursor.value; cursor.continue(); }\n          else resolve(completarBlobsLegacy(out, true));\n        };\n        req.onerror = () => reject(req.error);\n      });\n    } catch (err) {\n      console.error(\"[idb-fotos] leerTodosPorHash:\", err);\n      return completarBlobsLegacy({}, false);\n    }\n  }\n\n"+source.slice(b);
async function run(source,candidate){
 let checks=0,scenarios=0;
 const eq=(a,b,l)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(l+': '+JSON.stringify(a)+' != '+JSON.stringify(b));};
 async function fixture(code,entries,records,mode,throwAt){
  const data=new Map(entries),trace=[],writes=[];let reads=0;
  const ls={get length(){trace.push('length');return data.size;},key(i){trace.push(['key',i]);return [...data.keys()][i]??null;},getItem(k){trace.push(['get',k]);if(++reads===throwAt)throw Error('synthetic ls exception');return data.get(k)??null;},setItem(k,v){writes.push([k,v]);data.set(k,v);}};
  const db={transaction(name,type){trace.push(['tx',name,type]);return{objectStore(){return{openCursor(){const req={};let pos=0;const step=()=>queueMicrotask(()=>{if(mode==='cursor-error'){req.error=Error('cursor failure');req.onerror();return;}const r=records[pos++];req.onsuccess({target:{result:r?{key:r[0],value:r[1],continue:step}:null}});});step();return req;}};}};}};
  const idb={open(){trace.push('open');if(mode==='open-error')throw Error('open failure');const req={result:db};queueMicrotask(()=>req.onsuccess());return req;}};
  const window={addEventListener(){}};if(mode!=='unsupported')window.indexedDB=idb;
  new Function('window','indexedDB','localStorage','console','setTimeout','clearTimeout','queueMicrotask',code)(window,idb,ls,{error:(...x)=>trace.push(['error',x[0]]),warn(){}},()=>0,()=>{},queueMicrotask);
  const out=await window.OCFotos.leerTodosPorHash();
  return{out,keys:Object.keys(out),trace,writes,unchanged:JSON.stringify([...data])===JSON.stringify(entries),proto:Object.getPrototypeOf(out)===Object.prototype};
 }
 for(let i=0;i<600;i++){
  const entries=[],records=[];
  for(let j=0;j<1+i%17;j++){
   const key=(i*17+j).toString(16).padStart(64,'0')+(j%3===0?'.full':'');
   entries.push(['f123_fotoblob_'+key,j%5===0?'':'legacy-'+j]);
   if(j%2===0)records.push([key,j%7===0?'':'idb-'+j]);
  }
  entries.push(['unrelated','ignored']);
  if(i%11===0){entries.push(['f123_fotoblob_constructor','legacy-c'],['f123_fotoblob___proto__','legacy-p']);records.push(['toString','idb-t']);}
  for(const mode of ['unsupported','open-error','cursor-error','ok']){
   const throwAt=i%4===0?1+i%9:0;
   const old=await fixture(source,entries,records,mode,throwAt),fresh=await fixture(candidate,entries,records,mode,throwAt);
   eq(fresh,old,'complete observable trace '+mode);eq(fresh.writes,[],'read only');eq(fresh.unchanged,true,'storage preserved');scenarios++;
  }
 }
 return{checks,scenarios,sourceDelta:candidate.length-source.length};
}
run(source,candidate).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
