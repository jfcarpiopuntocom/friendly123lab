'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(process.argv[2] || path.resolve(__dirname,'../../docs/plan-pagos.js'),'utf8');
const guard = 'if (!r || !r.id) throw new Error("plan-pagos: guardado no confirmado");';
function candidate(s) {
  for (const type of ['TIPO_CREADO','TIPO_ANULADO']) {
    const needles = ['global.AMG.Hechos.registrar('+type+', payload).then(function (r) {','global.AMG.Hechos.registrar('+type+',payload).then(function(r){'];
    const found = needles.filter(n=>s.split(n).length===2);
    assert.equal(found.length,1,'exactly one write boundary '+type);
    const needle=found[0];
    s=s.replace(needle,needle+'\n        '+guard);
  }
  return s;
}
async function exercise(s) {
  for (const [method,arg,kind] of [
    ['crearPlan',{montoTotal:100,numCuotas:3},'plan_pago_creado'],
    ['anularPlan','synthetic','plan_pago_anulado']
  ]) {
    for (const mode of ['null','undefined','reject','success']) {
      const events=[],writes=[];
      const receipt={id:'synthetic-1',tipo:kind};
      const window={AMG:{EventBus:{emit:(...args)=>events.push(args)},Hechos:{registrar:async(t,d)=>{
        writes.push({t,d});
        if(mode==='reject')throw Error('synthetic abort');
        if(mode==='success')return receipt;
        return mode==='null'?null:undefined;
      }}}};
      vm.runInNewContext(s,{window});
      const work=window.AMG.PlanPagos[method]('synthetic',arg);
      if(mode==='success') {
        assert.equal(await work,receipt);
        assert.equal(events.length,1);
        assert.equal(events[0][0],kind+':registrado');
      } else {
        await assert.rejects(work,mode==='reject'?/synthetic abort/:/plan.*guard/i);
        assert.equal(events.length,0);
      }
      assert.equal(writes.length,1);
      assert.equal(writes[0].t,kind);
    }
  }
}
(async()=>{
  await assert.rejects(exercise(source),/Missing expected rejection/);
  console.log('RED: original resolves failed durable registration');
  const fixed=candidate(source);
  await exercise(fixed);
  console.log('GREEN: create/cancel x null/undefined/reject/success');
  await assert.rejects(exercise(fixed.split(guard).join('')),/Missing expected rejection/);
  console.log('MUTATION: removing guard reproduces RED');
  if(process.argv[3])fs.writeFileSync(process.argv[3],fixed);
})().catch(e=>{console.error(e);process.exitCode=1;});
