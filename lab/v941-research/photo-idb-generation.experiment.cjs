'use strict';
const fs=require('node:fs');
const code=fs.readFileSync('docs/idb-fotos.js','utf8');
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
async function run(code){
 let checks=0;
 function eq(a,b,label){checks++;if(a!==b)throw Error(label+': '+a+' != '+b);}
 const tick=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
 const H=(src)=>{
  const opens=[],txs=[],logs=[],events={};
  const factory={open(){const req={};opens.push(req);return req;}};
  const window={indexedDB:factory,addEventListener:(n,f)=>events[n]=f};
  const localStorage={getItem:()=>null,setItem:()=>{},length:0};
  new Function('window','indexedDB','localStorage','setTimeout','clearTimeout','console',src)(window,factory,localStorage,()=>0,()=>{},{error:(...a)=>logs.push(a)});
  function db(name){
   return {name,closed:0,close(){this.closed++;},transaction(store,mode){
    const d=this,tx={db:d,mode,objectStore(){return {put(bytes,hash){tx.hash=hash;tx.bytes=bytes;},get(hash){tx.hash=hash;return tx.req={};}};}};txs.push(tx);return tx;
   }};
  }
  const succeed=(i,d)=>{opens[i].result=d;opens[i].onsuccess();};
  const fail=(i)=>{opens[i].error=new Error('synthetic delayed open error');opens[i].onerror();};
  const restore=(persisted=true)=>events.pageshow({persisted});
  const complete=(i,bytes)=>{const tx=txs[i];if(tx.req){tx.req.result=bytes;tx.req.onsuccess();}tx.oncomplete();};
  const f=window.OCFotos,proof=(h='h',b='bytes')=>f.tieneFotoHashConfirmadoEnIdb(h,b);
  return {f,proof,opens,txs,db,succeed,fail,restore,complete};
 };
 async function initial(h,key='h',bytes='bytes'){const p=h.f.guardarPorHash(key,bytes);h.succeed(0,h.db('A'));await tick();h.complete(0);eq(await p,true,'initial ACK');}
 const candidate=variant(code);
 const old=H(code);await initial(old);old.restore();eq(old.proof(),true,'RED proof survived pageshow');
 const newer=H(candidate);await initial(newer);eq(newer.proof(),true,'fresh proof');newer.restore(false);eq(newer.proof(),true,'normal pageshow');newer.restore();eq(newer.proof(),false,'persisted pageshow revokes proof');
 // Both opens in flight: newest must own the handle; obsolete open must never resurrect.
 for(const order of [0,1]){
  for(const src of [code,candidate]){
   const fixed=src===candidate,h=H(src),a=h.db('A'),b=h.db('B');
   const pa=h.f.guardarPorHash('old','A');h.restore();const pb=h.f.guardarPorHash('new','B');
   if(order===0){h.succeed(0,a);await tick();h.succeed(1,b);}else{h.succeed(1,b);await tick();h.succeed(0,a);}
   await tick();
   for(let i=0;i<h.txs.length;i++)h.complete(i);
   eq(await pb,true,'new open ACK');eq(await pa,!fixed,'obsolete open status');
   eq(h.proof('old','A'),!fixed,'obsolete open proof');eq(h.proof('new','B'),true,'new proof');eq(a.closed,fixed?1:0,'obsolete handle close');
   // If stale open won dbActual, closing it revokes the new proof in baseline.
   if(a.onclose)a.onclose();
   eq(h.proof('new','B'),fixed||order===0,'late obsolete close');
  }
 }
 // Late old open error must not erase new proof.
 for(const src of [code,candidate]){
  const fixed=src===candidate,h=H(src),pa=h.f.guardarPorHash('old','A');h.restore();
  const pb=h.f.guardarPorHash('new','B');h.succeed(1,h.db('B'));await tick();h.complete(0);eq(await pb,true,'new ACK');
  h.fail(0);eq(await pa,false,'stale open failure');eq(h.proof('new','B'),fixed,'stale failure only affects old generation');
 }
 // A transaction can still finish durably on the old DB; its boolean ACK is unchanged,
 // but it cannot establish proof belonging to the active connection.
 for(const src of [code,candidate]){
  const fixed=src===candidate,h=H(src),p=h.f.guardarPorHash('old','A');h.succeed(0,h.db('A'));await tick();
  h.restore();const q=h.f.guardarPorHash('new','B');h.succeed(1,h.db('B'));await tick();h.complete(1);eq(await q,true,'new transaction ACK');
  h.complete(0);eq(await p,true,'old transaction really committed');eq(h.proof('old','A'),!fixed,'late tx proof');eq(h.proof('new','B'),true,'new proof kept');
 }
 // Same for strict read, including a miss from stale handle.
 for(const src of [code,candidate]){
  const fixed=src===candidate,h=H(src);const p=h.f.leerPorHash('same');h.succeed(0,h.db('A'));await tick();h.restore();
  const q=h.f.guardarPorHash('same','B');h.succeed(1,h.db('B'));await tick();h.complete(1);eq(await q,true,'new same hash ACK');
  h.complete(0,'A');eq(await p,'A','read API contract unchanged');eq(h.proof('same','A'),!fixed,'old read cannot authorize stripping');eq(h.proof('same','B'),fixed,'new evidence kept');
 }
 // Deterministic exhaustive ordering of write/restore/new-open/new-tx/late-tx, with
 // the restore position and old completion ordering varied under valid constraints.
 let scenarios=0;
 for(let i=0;i<400;i++){
  const h=H(candidate),p=h.f.guardarPorHash('old'+i,'A'+i);h.succeed(0,h.db('A'));await tick();
  if(i%2===0){h.complete(0);eq(await p,true,'prior durable');}
  h.restore();eq(h.proof('old'+i,'A'+i),false,'proof reset');
  const q=h.f.guardarPorHash('new'+i,'B'+i);h.succeed(1,h.db('B'));await tick();
  if(i%2===1&&i%4===1){h.complete(0);eq(await p,true,'late prior durable');}
  h.complete(1);eq(await q,true,'current durable');
  if(i%2===1&&i%4===3){h.complete(0);eq(await p,true,'late after new durable');}
  eq(h.proof('old'+i,'A'+i),false,'prior proof not resurrected');eq(h.proof('new'+i,'B'+i),true,'current exact proof');scenarios++;
 }
 return {checks,scenarios,redFamilies:5,sourceDelta:candidate.length-code.length};
}
run(code).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
