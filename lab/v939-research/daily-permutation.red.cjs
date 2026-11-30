'use strict';
// Deliberate RED: run with node --test lab/v939-research/daily-permutation.red.cjs.
// Do not count this witness as a passing safety gate.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('../../docs/core/business-read-model.js');
test('daily count must not depend on ordering of conflicting records for the same ID',()=>{
  const day='2026-11-29', previous='2026-11-28',zone='America/Guayaquil';
  const sale={id:'same',cantidad:1,precioUnit:10,costoUnit:2,split:{montoBruto:10,montoComisionSocio:2,montoNetoDueno:8}};
  const a={...sale,fechaLocal:day},b={...sale,fechaLocal:previous};
  const forward=R.daily([a,b],day,zone),reverse=R.daily([b,a],day,zone);
  assert.equal(forward.entra,null);
  assert.equal(reverse.entra,null);
  assert.deepEqual(forward,reverse,'same set of records must yield same daily projection');
});
