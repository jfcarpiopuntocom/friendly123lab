'use strict';
// Candidate transaction primitive; deliberately not wired into runtime.
const primitive="  async function guardarFotoSiAusente(id, dataUrl) {\n    if (!SOPORTADO) return false;\n    let db = null;\n    try {\n      db = await abrirDB();\n      return await new Promise((resolve, reject) => {\n        const tx = db.transaction(STORE, \"readwrite\");\n        let inserted = false;\n        tx.oncomplete = () => resolve(inserted);\n        tx.onerror = () => reject(tx.error);\n        tx.onabort = () => reject(tx.error || new Error(\"abortada\"));\n        const store = tx.objectStore(STORE), req = store.get(id);\n        req.onsuccess = () => {\n          if (req.result !== undefined) return;\n          try { store.add(dataUrl, id); inserted = true; }\n          catch (err) { try { tx.abort(); } catch (_) {} reject(err); }\n        };\n      });\n    } catch (err) {\n      invalidarSiConexionRota(db, err);\n      return false;\n    }\n  }\n";
async function run(primitive){
 let checks=0,scenarios=0;
 const eq=(a,b,l)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(l+': '+JSON.stringify(a)+' != '+JSON.stringify(b));};
 function harness(initial,fail,supported=true){
  const durable=new Map(initial),jobs=[],trace=[];let active=false,invalidations=0;
  const next=()=>{if(active||!jobs.length)return;active=true;jobs.shift()();};
  const db={transaction(name,mode){
   if(name!=='perchas'||mode!=='readwrite')throw Error('wrong transaction');
   const req={},tx={error:null,oncomplete:null,onabort:null,onerror:null,objectStore(){return {get(id){
    jobs.push(()=>{trace.push('get');const staged=new Map(durable);let aborted=false;
     tx.abort=()=>{aborted=true;};
     storeAdd=(bytes,key)=>{trace.push('add');if(fail==='sync-add')throw Error('add');if(staged.has(key))throw Error('constraint');staged.set(key,bytes);};
     req.result=staged.get(id);req.onsuccess();
     if(aborted||fail==='abort'){trace.push('abort');tx.error=Error('abort');tx.onabort();}
     else if(fail==='error'){trace.push('error');tx.error=Error('request error');tx.onerror();}
     else {durable.clear();for(const [k,v]of staged)durable.set(k,v);trace.push('commit');tx.oncomplete();}
     active=false;next();
    });queueMicrotask(next);return req;
   },add:(b,k)=>storeAdd(b,k)};}};let storeAdd;
   return tx;
  }};
  const fn=new Function('SOPORTADO','abrirDB','STORE','invalidarSiConexionRota',primitive+';return guardarFotoSiAusente;')(supported,async()=>db,'perchas',()=>invalidations++);
  return{fn,durable,trace,invalidations:()=>invalidations};
 }
 for(let i=0;i<1200;i++){
  const mode=i%6,fail=mode===3?'abort':mode===4?'sync-add':mode===5?'error':null;
  const init=mode===1?[['shelf','current']]:mode===2?[['shelf','']]:[];
  const h=harness(init,fail);
  const [a,b]=await Promise.all([h.fn('shelf','first'),h.fn('shelf','second')]);
  const expected=mode===0?[[ 'shelf','first']]:init;
  eq([...h.durable],expected,'durable contents');eq([a,b],mode===0?[true,false]:[false,false],'ACK only committed insertion');
  if(fail)eq(h.invalidations(),2,'both failed transactions');
  if(mode===0)eq(h.trace.filter(x=>x==='add').length,1,'one insertion');
  scenarios++;
 }
 const unsupported=harness([],null,false);eq(await unsupported.fn('shelf','x'),false,'no unsafe fallback');eq(unsupported.trace,[],'no transaction');
 return{checks,scenarios,scope:'candidate real IDB API shape executed with serialized transaction simulator, not native IDB'};
}
run(primitive).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
