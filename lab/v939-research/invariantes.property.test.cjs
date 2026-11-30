'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const file=process.env.F123_INVARIANTS_FILE||path.join(__dirname,'../../docs/invariantes.js');
const sandbox={}; vm.createContext(sandbox);vm.runInContext(fs.readFileSync(file,'utf8'),sandbox);
const api=sandbox.OCInvariantes;
const sale=(id,productId=id)=>({id,productoId:productId,cantidad:1,precioUnit:10,costoUnit:2,split:{montoBruto:10,montoComisionSocio:2,montoNetoDueno:8}});
const codes=r=>Array.from(r.avisos,x=>x.codigo);
function oracle(report,sales){let count=0;for(const r of report.reparaciones){for(const v of sales){if(v&&v.id===r.ventaId&&!v.ubicacionId&&r.codigo==='ubicacion-vacia'){v.ubicacionId=r.ubicacionId;count++}}}return count}
test('all ordinary property names are legal sale IDs and missing product IDs',()=>{
  for(const id of [...Object.getOwnPropertyNames(Object.prototype),'__proto__','a','0']){
    const v=sale(id);const absent=codes(api.revisar({ventas:[v],productos:[]}));
    assert.ok(!absent.includes('id-duplicado'),id);
    assert.ok(absent.includes('producto-huerfano'),id);
    const present=codes(api.revisar({ventas:[v],productos:[{id,ubicacionId:'u'}]}));
    assert.ok(!present.includes('producto-huerfano'),id);
    assert.ok(codes(api.revisar({ventas:[v,{...v}],productos:[{id}]})).includes('id-duplicado'),id);
  }
});
test('5000 seeded differential repair sequences: same edits/count; no financial or other edits',()=>{
  let seed=939;const rand=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)%n};
  const ids=[undefined,null,0,1,'1','a','toString','constructor','__proto__',NaN];
  const locs=[undefined,null,'',0,'u1','u2'];
  for(let i=0;i<5000;i++){
    const v=Array.from({length:rand(30)},()=>({...sale(ids[rand(ids.length)]),ubicacionId:locs[rand(locs.length)]}));
    const report={reparaciones:Array.from({length:rand(30)},()=>({ventaId:ids[rand(ids.length)],ubicacionId:locs[rand(locs.length)],codigo:rand(4)?'ubicacion-vacia':'otro'}))};
    const a=structuredClone(v),b=structuredClone(v);
    assert.equal(api.aplicar(report,a),oracle(report,b),'seed iteration '+i);
    assert.deepEqual(a,b,'seed iteration '+i);
    for(let j=0;j<v.length;j++){const {ubicacionId:_a,...rest}=a[j];const {ubicacionId:_b,...original}=v[j];assert.deepEqual(rest,original);}
  }
});
test('exhaustive finite domain: idempotence, repair-only, preserve existing location',()=>{
  const ids=['a','b',1,'1',NaN,undefined],locs=['','u1','u2'];
  for(const id1 of ids)for(const id2 of ids)for(const loc1 of locs)for(const loc2 of locs)for(const target of ids)for(const newLoc of ['u1','u2']){
    const a=[{...sale(id1),ubicacionId:loc1},{...sale(id2),ubicacionId:loc2}];
    const b=structuredClone(a),report={reparaciones:[{codigo:'ubicacion-vacia',ventaId:target,ubicacionId:newLoc}]};
    assert.equal(api.aplicar(report,a),oracle(report,b));assert.deepEqual(a,b);
    assert.equal(api.aplicar(report,a),0);
    if(loc1)assert.equal(a[0].ubicacionId,loc1);if(loc2)assert.equal(a[1].ubicacionId,loc2);
  }
});
test('review does not rewrite money or remove sales; unknown products are reported',()=>{
  const ventas=[sale('one'),sale('two')];ventas[1].split.montoNetoDueno=3;
  const estado={ventas,productos:[]},before=structuredClone(estado);
  const r=api.revisar(estado);assert.deepEqual(estado,before);
  assert.ok(codes(r).includes('dinero-partido'));assert.equal(ventas.length,2);
});
