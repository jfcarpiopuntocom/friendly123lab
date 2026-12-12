'use strict';
// Experimental patch only. Input must be the pinned production source.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const source=fs.readFileSync(process.argv[2],'utf8');
const anchor="    if (global.AMG && global.AMG.Hechos && global.AMG.Hechos.registrar) {\n      return global.AMG.Hechos.registrar(TIPO_CREADO, payload).then(function (r) {";
const replacement="    var creditOpId = datos.creditOpId;\n    var opciones = null;\n    if (creditOpId !== undefined) {\n      if (typeof creditOpId !== \"string\" || !creditOpId.trim() || creditOpId.length > 160)\n        return Promise.reject(new Error(\"plan-pagos: referencia invalida\"));\n      payload.creditOpId = creditOpId;\n      opciones = { propagarConflicto: true, repetido: function (hechos) {\n        var matches = hechos.filter(function(h) { return h.tipo === TIPO_CREADO && _d(h).creditOpId === creditOpId; });\n        if (!matches.length) return null;\n        var fields = [\"clienteId\",\"montoTotal\",\"numCuotas\",\"montoCuota\",\"primerVencimiento\",\"frecuencia\",\"diaAncla\",\"avisarDesdeDias\",\"motivo\",\"creditOpId\"];\n        if (matches.length !== 1 || fields.some(function(k) {return _d(matches[0])[k] !== payload[k];})) {\n          var error = new Error(\"plan-pagos: referencia incompatible\"); error.status=409; throw error;\n        }\n        return matches[0];\n      }};\n    }\n    if (global.AMG && global.AMG.Hechos && global.AMG.Hechos.registrar) {\n      return global.AMG.Hechos.registrar(TIPO_CREADO, payload, opciones).then(function (r) {\n        if (!r || !r.id) throw new Error(\"plan-pagos: guardado no confirmado\");";
assert.equal(source.split(anchor).length,2);
const cancel='registrar(TIPO_ANULADO, payload).then(function (r) {';
assert.equal(source.split(cancel).length,2);
const candidate=source.replace(anchor,replacement).replace(cancel,cancel+'\n        if (!r || !r.id) throw new Error("plan-pagos: guardado no confirmado");');
async function verify(s){
 const facts=[];let q=Promise.resolve();const registrar=(tipo,datos,opciones)=>{const p=q.then(()=>{const old=opciones?.repetido?.(facts);if(old)return old;const row={id:String(facts.length+1),tipo,datos};facts.push(row);return row});q=p.catch(()=>{});return p};
 const boot=()=>{const w={AMG:{Hechos:{registrar}}};new Function("window",s)(w);return w.AMG.PlanPagos};
 const p=boot(),p2=boot(),data={montoTotal:100,numCuotas:3,primerVencimiento:new Date(2027,0,31),creditOpId:"credit-1"};
 const a=await Promise.all([p.crearPlan("synthetic",data),p2.crearPlan("synthetic",data)]);
 if(a[0].id!==a[1].id||facts.length!==1)throw Error("duplicate plan");
 for(const [id,d] of [["other",data],["synthetic",{...data,numCuotas:4}]]){
 let e;try{await p.crearPlan(id,d)}catch(err){e=err}if(e?.status!==409||facts.length!==1)throw Error("conflict not rejected");
 }
 await p.crearPlan("synthetic",{...data,creditOpId:"credit-2"});
 if(facts.length!==2)throw Error("distinct reference blocked");
 const legacy={...data};delete legacy.creditOpId;
 await p.crearPlan("synthetic",legacy);await p.crearPlan("synthetic",legacy);
 if(facts.length!==4)throw Error("legacy changed");
 return {passed:5,details:["concurrent retry","other customer conflict","changed terms conflict","distinct reference","legacy independent plans"]};
}
(async()=>{await assert.rejects(verify(source),/duplicate plan/);const green=await verify(candidate);console.log(JSON.stringify(green));if(process.argv[3])fs.writeFileSync(process.argv[3],candidate);})().catch(e=>{console.error(e);process.exitCode=1;});
