'use strict';
// Isolated candidate; no runtime wiring. Serialized request simulator, not native IndexedDB.
async function insertEvidence(db,name,key,bytes,live,proof){
  let observed, inserted=false, status;
  try {
    status=await new Promise((resolve,reject)=>{
      const tx=db.transaction(name,'readwrite'), store=tx.objectStore(name);
      tx.oncomplete=()=>resolve(status);
      tx.onerror=()=>reject(tx.error);
      tx.onabort=()=>reject(tx.error||Error('abort'));
      const get=store.get(key);
      const add=()=>{try{store.add(bytes,key);inserted=true;observed=bytes;status='inserted';}catch(e){try{tx.abort();}catch(_){}reject(e);}};
      get.onsuccess=()=>{
        observed=get.result;
        if(observed!==undefined){status=name==='blobs'&&observed!==bytes?'conflict':'exists';return;}
        const present=store.getKey(key);
        present.onsuccess=()=>{if(present.result===undefined)add();else status=name==='blobs'?'conflict':'exists';};
      };
    });
  }catch(e){if(name==='blobs'&&live()===db)proof.delete(key);return 'failed';}
  if(name==='blobs'&&live()===db){if(typeof observed==='string'&&observed)proof.set(key,observed);else proof.delete(key);}
  return status;
}

async function run(){
let checks=0,scenarios=0;
const eq=(a,b,l)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(l+': '+JSON.stringify(a)+' != '+JSON.stringify(b));};
function harness(name,initial,mode){
 const durable=new Map(initial),proof=new Map([['k','previous-proof']]),trace=[];let current,db;
 db={transaction(n,m){
 if(n!==name||m!=='readwrite')throw Error('mode');const tx={error:null};let staged,aborted=false,pending=0,scheduled=false;
 tx.abort=()=>{aborted=true};
 const end=()=>{if(pending||scheduled)return;scheduled=true;Promise.resolve().then(()=>{
 if(pending){scheduled=false;return;}
 if(mode==='abort'||aborted){tx.error=Error('abort');tx.onabort();return;}
 durable.clear();for(const e of staged)durable.set(...e);if(mode==='obsolete')current={};trace.push('commit');tx.oncomplete();
 });};
 const req=(type,k)=>{const r={};pending++;Promise.resolve().then(()=>{
 if(!staged)staged=new Map(durable);
 if(mode==='error'){tx.error=Error('read error');tx.onerror();return;}
 r.result=type==='get'?staged.get(k):staged.has(k)?k:undefined;trace.push(type);r.onsuccess();pending--;end();
 });return r;};
 const store={get:k=>req('get',k),getKey:k=>req('getKey',k),add(v,k){trace.push('add');if(staged.has(k)||mode==='add-error')throw Error('add');staged.set(k,v);}};
 tx.objectStore=()=>store;return tx;
 }};
 current=db;
 return{db,proof,durable,trace,live:()=>current};
}
for(let i=0;i<1800;i++){
 const name=i%2?'blobs':'perchas',initialMode=['absent','same','different','undefined','empty'][Math.floor(i/2)%5],mode=['normal','abort','error','obsolete','add-error'][Math.floor(i/10)%5];
 const initial=initialMode==='absent'?[]:[['k',initialMode==='same'?'new':initialMode==='different'?'old':initialMode==='empty'?'':undefined]];
 const h=harness(name,initial,mode),r=await insertEvidence(h.db,name,'k','new',h.live,h.proof);
 const failed=mode==='abort'||mode==='error'||(mode==='add-error'&&initialMode==='absent');
 const exp=failed?'failed':initialMode==='absent'?'inserted':name==='blobs'&&initialMode!=='same'?'conflict':'exists';
 eq(r,exp,'status '+name+' '+initialMode+' '+mode);
 eq([...h.durable],!failed&&initialMode==='absent'?[['k','new']]:initial,'non-overwrite');
 const value=name!=='blobs'||mode==='obsolete'?'previous-proof':failed?undefined:initialMode==='absent'||initialMode==='same'?'new':initialMode==='different'?'old':undefined;
 eq(h.proof.get('k'),value,'proof only for live generation after commit');
 eq(h.trace.filter(x=>x==='getKey').length,mode==='error'?0:['absent','undefined'].includes(initialMode)?1:0,'presence ambiguity only');
 if(r==='inserted')eq(h.trace.at(-1),'commit','committed before ACK');
 scenarios++;
}
return{checks,scenarios};
}

run().then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
