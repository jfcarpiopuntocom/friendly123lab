'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
function transform(src){function replace(old,next){if(src.split(old).length!==2)throw Error("anchor drift "+old);src=src.replace(old,next);}replace("    var reversosByClient = new Map();","    var reversosByClient = new Map();\n    var reversalClientsByOp = new Map();");replace("      } else if (h.tipo === REVERSO_ABONO) {\n        if (cid) {","      } else if (h.tipo === REVERSO_ABONO) {\n        if (d.opId) {\n          var owners = reversalClientsByOp.get(String(d.opId));\n          if (!owners) { owners = new Set(); reversalClientsByOp.set(String(d.opId), owners); }\n          owners.add(cid);\n        }\n        if (cid) {");replace("      reversosByClient: reversosByClient,","      reversosByClient: reversosByClient,\n      reversalClientsByOp: reversalClientsByOp,");const start=src.indexOf("      var revOpVistos = Object.create(null);",src.indexOf("    var rawReversos ="));const end=src.indexOf("        centavos -= revCent;",start);if(start<0||end<start)throw Error("reversal anchors");src=src.slice(0,start)+`      // Validate the entire reversal group before applying any of it.
      var accepted = new Map(), badTargets = new Set(), ops = new Map();
      for (var rvi = 0; rvi < rawReversos.length; rvi++) {
        var rh = rawReversos[rvi], rd = _d(rh);
        var rop = String(rd.opId || "");
        var origAbId = String(rd.abonoId || "");
        var canonAbId = aliases.get(origAbId) || origAbId;
        var abOrig = abonosPorId[canonAbId];
        var revCent = _centavos(rd.monto);
        var ts = Number(rh.ts), origTs = abOrig ? Number(abOrig.fechaRango ? abOrig.fechaRango[0] : abOrig.fecha) : NaN;
        var owners = idx.reversalClientsByOp.get(rop);
        var valid = !!(rop && rh.id && abOrig && owners && owners.size === 1 &&
          !idx.opGroups.has(rop) && rd.monto != null && Number.isSafeInteger(revCent) &&
          revCent > 0 && revCent === _centavos(abOrig.monto) && Number(rd.monto) === revCent / 100 &&
          Number.isFinite(ts) && ts > 0 && Number.isFinite(origTs) && origTs > 0 && ts >= origTs &&
          (!rd.metodoPago || !abOrig.metodoPago || rd.metodoPago === abOrig.metodoPago));
        var sig = JSON.stringify([canonAbId, revCent, ts, String(rd.motivo || ""), String(rd.metodoPago || "")]);
        var prior = ops.get(rop);
        if (prior && prior.sig !== sig) { ambiguous++; badTargets.add(prior.target); badTargets.add(canonAbId); }
        if (!prior && rop) ops.set(rop, {sig:sig,target:canonAbId});
        if (!valid) { ambiguous++; badTargets.add(canonAbId); continue; }
        if (accepted.has(canonAbId) && accepted.get(canonAbId).op !== rop) { ambiguous++; badTargets.add(canonAbId); continue; }
        if (!accepted.has(canonAbId)) accepted.set(canonAbId,{h:rh,d:rd,op:rop,cents:revCent});
      }
      for (var pair of accepted) {
        var canonAbId = pair[0], record = pair[1];
        if (badTargets.has(canonAbId)) continue;
        var rh = record.h, rd = record.d, revCent = record.cents, abOrig = abonosPorId[canonAbId];
        abonosRevertidos[canonAbId] = true;
`+src.slice(end);return src;}
async function project(src,plan,hs){const window={AMG:{Hechos:{todos:async()=>hs,verificarCadenas:async()=>({ok:true}),verificarCadena:async()=>({ok:true})}}};new Function("window",src)(window);new Function("window",plan)(window);const cr=await window.AMG.Cartera.saldoDeCliente("c1",[]),pr=await window.AMG.PlanPagos.estadoDelPlan("c1",Date.UTC(2026,11,4,12));return {saldo:cr.saldo,provisional:cr.saldoProvisional,paid:pr.abonadoDesdeElPlan};}
const root=path.resolve(process.env.PRODUCT_DIR);
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),'9eee227b6058af08e2c82a69a12df7fa24d6968a');
const car=fs.readFileSync(path.join(root,'docs/cartera.js'),'utf8'),plan=fs.readFileSync(path.join(root,'docs/plan-pagos.js'),'utf8');
const base=[{"id":"c","tipo":"cartera_cargo","ts":1796126399000,"datos":{"clienteId":"c1","monto":50}},{"id":"plan","tipo":"plan_pago_creado","ts":1796126400000,"datos":{"clienteId":"c1","montoTotal":50,"numCuotas":5,"montoCuota":10,"primerVencimiento":"2026-12-02T12:00:00Z","frecuencia":"mensual"}},{"id":"p","tipo":"cartera_abono","ts":1796126401000,"datos":{"clienteId":"c1","monto":20,"opId":"payment:p","metodoPago":"efectivo"}}],cases=[["valid",[{"id":"r","tipo":"cartera_reverso_abono","ts":1796126402000,"datos":{"clienteId":"c1","abonoId":"p","opId":"reversal:r","monto":20,"metodoPago":"efectivo"}}],false,-50,0],["replay",[{"id":"r","tipo":"cartera_reverso_abono","ts":1796126402000,"datos":{"clienteId":"c1","abonoId":"p","opId":"reversal:r","monto":20,"metodoPago":"efectivo"}},{"id":"r2","tipo":"cartera_reverso_abono","ts":1796126402000,"datos":{"clienteId":"c1","abonoId":"p","opId":"reversal:r","monto":20,"metodoPago":"efectivo"}}],false,-50,0],["conflicting duplicate",[{"id":"r","tipo":"cartera_reverso_abono","ts":1796126402000,"datos":{"clienteId":"c1","abonoId":"p","opId":"reversal:r","monto":20,"metodoPago":"efectivo"}},{"id":"r2","tipo":"cartera_reverso_abono","ts":1796126402000,"datos":{"clienteId":"c1","abonoId":"p","opId":"reversal:r","monto":19,"metodoPago":"efectivo"}}],true,-30,null],["two ops",[{"id":"r","tipo":"cartera_reverso_abono","ts":1796126402000,"datos":{"clienteId":"c1","abonoId":"p","opId":"reversal:r","monto":20,"metodoPago":"efectivo"}},{"id":"r2","tipo":"cartera_reverso_abono","ts":1796126402000,"datos":{"clienteId":"c1","abonoId":"p","opId":"other","monto":20,"metodoPago":"efectivo"}}],true,-30,null],["unknown target",[{"id":"r","tipo":"cartera_reverso_abono","ts":1796126402000,"datos":{"clienteId":"c1","abonoId":"missing","opId":"reversal:r","monto":20,"metodoPago":"efectivo"}}],true,-30,null],["wrong method",[{"id":"r","tipo":"cartera_reverso_abono","ts":1796126402000,"datos":{"clienteId":"c1","abonoId":"p","opId":"reversal:r","monto":20,"metodoPago":"transferencia"}}],true,-30,null],["missing op",[{"id":"r","tipo":"cartera_reverso_abono","ts":1796126402000,"datos":{"clienteId":"c1","abonoId":"p","opId":"","monto":20,"metodoPago":"efectivo"}}],true,-30,null],["before original",[{"id":"r","tipo":"cartera_reverso_abono","ts":1796126400000,"datos":{"clienteId":"c1","abonoId":"p","opId":"reversal:r","monto":20,"metodoPago":"efectivo"}}],true,-30,null],["cross client op",[{"id":"r","tipo":"cartera_reverso_abono","ts":1796126402000,"datos":{"clienteId":"c1","abonoId":"p","opId":"reversal:r","monto":20,"metodoPago":"efectivo"}},{"id":"r2","tipo":"cartera_reverso_abono","ts":1796126402000,"datos":{"clienteId":"c2","abonoId":"p","opId":"reversal:r","monto":20,"metodoPago":"efectivo"}}],true,-30,null],["payment op reused",[{"id":"r","tipo":"cartera_reverso_abono","ts":1796126402000,"datos":{"clienteId":"c1","abonoId":"p","opId":"payment:p","monto":20,"metodoPago":"efectivo"}}],true,-30,null]];
test('RED candidate incorrectly certifies conflicting reversals',async()=>{const r=await project(car,plan,[...base,...cases[2][1]]);assert.equal(r.provisional,false);assert.equal(r.saldo,-50);});
test('GREEN exact-source conservative reversal validation 20 permutations',async()=>{const fixed=transform(car);for(const [label,tail,provisional,saldo,paid] of cases){for(const reversed of [false,true]){const hs=[...base,...tail];if(reversed)hs.reverse();const before=JSON.stringify(hs);assert.deepEqual(await project(fixed,plan,hs),{saldo,provisional,paid},label);assert.equal(JSON.stringify(hs),before);}}});
