'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync('docs/vista-perchas.js','utf8');
test('RED witness: simulated backing photo store change retains the previous visual cache entry',async()=>{
 const a=source.indexOf('  let fotoCache = {};'),b=source.indexOf('  function pintarFotosPerchas(',a);assert.ok(a>=0&&b>a);
 let photos={shared:'synthetic-photo-A'};
 const window={OCFotos:{migrarSiHaceFalta:async()=>{},leerTodas:async()=>photos,blindarEvidencia:async()=>{}}};
 const api=new Function('window','let cargaEnCurso=1;\n'+source.slice(a,b)+';return{precargarFotos,getFoto,next:()=>++cargaEnCurso};')(window);
 await api.precargarFotos(1);assert.equal(api.getFoto('shared'),'synthetic-photo-A');
 photos={};await api.precargarFotos(api.next());
 // Expected safe behavior on a verified notebook switch would be null.
 // This asserts the observed defect, not a repaired contract. The harness
 // changes the backing store; real auth/session reachability is unproven.
 assert.equal(api.getFoto('shared'),'synthetic-photo-A');
});

test('RED witness: simulated Yjs history source switch retains previous promise evidence',async()=>{
 const a=source.indexOf('  async function historialFotosExacto()'),b=source.indexOf('  async function historialFotosCheckpointsExacto()',a);assert.ok(a>=0&&b>a);
 let notebook='A',calls=0;
 const window={OCYjs:{historialFotosPorPercha:async()=>{calls++;return{shared:['photo-'+notebook]}}}};
 const read=new Function('window','let _historialFotosExactoPromise=null;\n'+source.slice(a,b)+';return historialFotosExacto;')(window);
 assert.deepEqual(await read(),{shared:['photo-A']});notebook='B';
 assert.deepEqual(await read(),{shared:['photo-A']});assert.equal(calls,1);
 // A simulated switch without a photo invalidation event. Does not establish
 // actual lifecycle reachability; no customer data or incident involved.
});
