'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const src=fs.readFileSync('docs/vista-perchas.js','utf8');
const a=src.indexOf('  let fotoCache = {};'), b=src.indexOf('  function pintarFotosPerchas(',a);assert.ok(a>=0&&b>a);
const original=src.slice(a,b);
const candidate="  let fotoCache = Object.create(null), fotoContext = null;\n  let _fotoEspera = null;\n  function contextoFoto() {\n    try {\n      const t = window.OCTienda, p = window.OCFotos;\n      if (!p) return null;\n      const ns = localStorage.getItem('f123_tienda_activa') || '';\n      const licencia = t && typeof t.licenciaActual === 'function' ? String(t.licenciaActual() || '') : null;\n      const cuaderno = t && typeof t.cuadernoId === 'function' ? String(t.cuadernoId() || '') : null;\n      if (t && (licencia === '' || cuaderno === '')) return null;\n      return [p, ns, licencia, cuaderno];\n    } catch (_) { return null; }\n  }\n  function fotoEntrada() {\n    const k = contextoFoto();\n    if (!k || !fotoContext || !k.every((x,i)=>x===fotoContext.key[i])) {\n      fotoCache = Object.create(null);\n      fotoContext = k ? {key:k} : null;\n    }\n    return fotoContext;\n  }\n  const getFoto = id => fotoEntrada() ? fotoCache[id] || null : null;\n  function setFoto(id, bytes, entrada) {\n    if (entrada && entrada === fotoEntrada()) fotoCache[id] = bytes;\n  }\n  async function precargarFotos(estaCarga) {\n    const entrada = fotoEntrada();\n    if (!entrada) return;\n    const actual = () => entrada === fotoEntrada() && estaCarga === cargaEnCurso;\n    const proveedor = entrada.key[0], cacheAlInicio = Object.assign(Object.create(null), fotoCache);\n    await proveedor.migrarSiHaceFalta();\n    if (!actual()) return;\n    const fotos = await proveedor.leerTodas();\n    if (!actual()) return;\n    if (proveedor.blindarEvidencia) {\n      try { await proveedor.blindarEvidencia(fotos); } catch (_) {}\n    }\n    if (!actual()) return;\n    const actualizadas = Object.assign(Object.create(null), fotoCache);\n    Object.keys(fotos || {}).forEach(id => {\n      if (fotoCache[id] === cacheAlInicio[id]) actualizadas[id] = fotos[id];\n    });\n    fotoCache = actualizadas;\n  }\n";
async function run(original,candidate) {
  let checks=0;
  const eq=(a,b,label)=>{checks++;if(a!==b)throw Error(label+': '+String(a)+' != '+String(b));};
  const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
  function harness(src, improved) {
    let ns='A', lic='A', book='book-A', store=Object.create(null), fail=false, calls={migrate:0,read:0,blind:0}, wait=null, waitM=null, waitB=null;
    const provider=()=>({migrarSiHaceFalta:async()=>{calls.migrate++;if(waitM)await waitM.promise;},leerTodas:async()=>{calls.read++;const data=store;if(wait)await wait.promise;return data;},blindarEvidencia:async()=>{calls.blind++;if(waitB)await waitB.promise;}});
    const window={OCFotos:provider(),OCTienda:{licenciaActual:()=>lic,cuadernoId:()=>book}};
    const localStorage={getItem:()=>{if(fail)throw Error('identity');return ns;}};
    const code='let cargaEnCurso=1;\n'+src+'\nreturn {precargarFotos,getFoto,next:()=>++cargaEnCurso,entry:()=>'+(improved?'fotoEntrada()':'null')+',put:(id,bytes,e)=>'+(improved?'setFoto(id,bytes,e)':'(fotoCache[id]=bytes)')+'};';
    const api=new Function('window','localStorage',code)(window,localStorage);
    return {api,calls,store:x=>store=x,context:(n,l,b)=>{ns=n;lic=l;book=b;},fail:()=>{fail=true;},swap:()=>window.OCFotos=provider(),delay:()=>wait=deferred(),delayMigration:()=>waitM=deferred(),delayBlind:()=>waitB=deferred()};
  }
  const old=harness(original,false);old.store({shared:'A'});await old.api.precargarFotos(1);old.context('B','B','book-B');old.store({});await old.api.precargarFotos(old.api.next());eq(old.api.getFoto('shared'),'A','RED old cross-context cache');eq(typeof old.api.getFoto('constructor'),'function','RED inherited constructor');
  const h=harness(candidate,true);h.store({shared:'A'});await h.api.precargarFotos(1);eq(h.api.getFoto('shared'),'A','normal');h.context('B','B','book-B');eq(h.api.getFoto('shared'),null,'before B load');h.store({});await h.api.precargarFotos(h.api.next());eq(h.api.getFoto('shared'),null,'after B load');eq(h.api.getFoto('constructor'),null,'absent inherited');
  const special=JSON.parse('{"__proto__":"p","constructor":"c","toString":"t"}');h.store(special);await h.api.precargarFotos(h.api.next());for(const k of Object.keys(special))eq(h.api.getFoto(k),special[k],'exact key');
  h.swap();eq(h.api.getFoto('constructor'),null,'provider changed');h.store({shared:'B'});await h.api.precargarFotos(h.api.next());h.fail();eq(h.api.getFoto('shared'),null,'identity failure');
  for(const phase of ['migration','read','blind']) {
    const t=harness(candidate,true);t.store({shared:'A'});let gate=phase==='migration'?t.delayMigration():phase==='read'?t.delay():t.delayBlind();
    const p=t.api.precargarFotos(1);for(let i=0;i<5;i++)await Promise.resolve();
    t.context('B','B','book-B');eq(t.api.getFoto('shared'),null,'new context');gate.resolve();await p;eq(t.api.getFoto('shared'),null,'late '+phase);
    if(phase!=='blind')eq(t.calls.blind,0,'no late blind '+phase);
  }
  const same=harness(candidate,true);same.store({shared:'old'});await same.api.precargarFotos(1);const delay=same.delay();same.store({shared:'snapshot'});let p=same.api.precargarFotos(same.api.next());await Promise.resolve();same.api.put('shared','new-local',same.api.entry());delay.resolve();await p;eq(same.api.getFoto('shared'),'new-local','concurrent local wins');
  for(let i=0;i<1000;i++){
    const t=harness(candidate,true);const a='A|'+i,b='A';t.context(a,b,'book');t.store({shared:'photo-'+i});await t.api.precargarFotos(1);const e=t.api.entry();t.context(b,a,'book');eq(t.api.getFoto('shared'),null,'tuple separation');t.api.put('shared','late',e);eq(t.api.getFoto('shared'),null,'reject old setter');t.context(a,b,'book');eq(t.api.getFoto('shared'),null,'observed ABA');t.api.put('shared','late',e);eq(t.api.getFoto('shared'),null,'reject ABA token');
  }
  return {checks,generatedTransitions:1000,redWitnesses:2};
}
run(original,candidate).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
