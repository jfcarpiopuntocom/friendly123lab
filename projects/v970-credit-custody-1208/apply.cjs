'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function once(s,a,b){assert.equal(s.split(a).length,2,'anchor drift: '+a.slice(0,100));return s.replace(a,b);}
function transform(source){
 const start=source.indexOf('  function modalFiar('),end=source.indexOf('  global.fiarCliente = modalFiar;',start);
 assert.ok(start>=0&&end>start);
 let s=source.slice(start,end);
 s=once(s,'    var hoy = new Date();',`    // Capture the session and durable generation before enabling a credit.
    var enCurso = false, apertura, aperturaError;
    var claveFiar = {clientId: String(clienteId), kind: "credit"};
    $("pp-ok").disabled = true;
    _pagoIDB(true).then(async function (ctx) {
      if (!ctx || !ctx.store) throw new Error("Durable credit storage unavailable.");
      _pagoMismaSesion(ctx);
      var foto = await ctx.store.observe(claveFiar);
      _pagoMismaSesion(ctx);
      apertura = {ctx:ctx, generation:foto.generation, value:foto.value};
      if (foto.value) {
        $("pp-monto").value = foto.value.monto;
        $("pp-motivo").value = foto.value.motivo;
        $("pp-monto").readOnly = $("pp-motivo").readOnly = true;
        $("pp-msg").textContent = es ? "Hay un fiado pendiente de confirmar. Revisa y confirma la misma referencia." : "A credit is pending confirmation. Review and confirm the same reference.";
        $("pp-ok").textContent = es ? "Confirmar pendiente" : "Confirm pending credit";
      }
      $("pp-ok").disabled = false;
    }).catch(function (e) {
      aperturaError = e;
      $("pp-msg").textContent = es ? "No se puede guardar el fiado. Cierra y vuelve a abrir; no borres datos." : "Credit cannot be saved. Close and reopen; do not clear data.";
    });
    var hoy = new Date();`);
 s=once(s,'function cerrar() { try { m.remove(); }','function cerrar() { if (enCurso) return; try { m.remove(); }');
 s=once(s,'if (!(monto > 0)) {','if (!(monto > 0) || !Number.isSafeInteger(Math.round(monto * 100)) || Math.round(monto * 100) <= 0) {');
 const a=s.indexOf('      var firmaFiar ='),b=s.indexOf('      }).then(function () {\n        cerrar();',a);
 assert.ok(a>=0&&b>a);
 s=s.slice(0,a)+`      var firmaFiar = JSON.stringify([String(clienteId), Math.round(monto * 100), String(motivo)]);
      var planDatos = conPlan ? {montoTotal:monto, numCuotas:nCuotas, frecuencia:$("pp-frec").value,
        primerVencimiento:fechaPlan, avisarDesdeDias:Math.max(0, Number($("pp-gracia").value) || 0), motivo:motivo} : null;
      btn.disabled = true;
      enCurso = true;
      btn.textContent = es ? "Guardando..." : "Saving...";
      var cargoConfirmado = false, enviado = false;
      var intentoActual;
      Promise.resolve().then(async function () {
        if (aperturaError || !apertura) throw aperturaError || new Error("Credit observation unavailable");
        var ctx = apertura.ctx;
        _pagoMismaSesion(ctx);
        _pagoAutorizarCobro();
        var actual = await ctx.store.observe(claveFiar);
        _pagoMismaSesion(ctx);
        if (actual.generation !== apertura.generation) throw new Error("Credit reference changed; close and reopen.");
        var previo = actual.value;
        var esperado = m._intentoFiar || apertura.value;
        if (previo) {
          if (!esperado || previo.opId !== esperado.opId || previo.firma !== firmaFiar ||
              previo.monto !== monto || previo.motivo !== motivo ||
              canonicalPaymentJSON(previo) !== canonicalPaymentJSON(esperado))
            throw new Error("Pending credit differs; review original reference.");
          intentoActual = previo;
        } else {
          if (esperado) throw new Error("Original credit reference disappeared; review history.");
          var opFiar = (global.crypto && typeof global.crypto.randomUUID === "function")
            ? ("customer-credit:" + global.crypto.randomUUID())
            : ("customer-credit:" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10));
          intentoActual = {opId:opFiar, firma:firmaFiar, monto:monto, motivo:motivo};
          m._intentoFiar = intentoActual;
          await ctx.store.putIfAbsent({clientId:claveFiar.clientId, kind:"credit", value:intentoActual, expectedGeneration:apertura.generation});
        }
        // Require exact durable readback, then revalidate the active identity.
        var comprobado = await ctx.store.observe(claveFiar);
        if (comprobado.generation !== apertura.generation ||
            canonicalPaymentJSON(comprobado.value) !== canonicalPaymentJSON(intentoActual))
          throw new Error("Credit durable readback mismatch.");
        m._intentoFiar = intentoActual;
        $("pp-monto").readOnly = $("pp-motivo").readOnly = true;
        _pagoMismaSesion(ctx);
        _pagoAutorizarCobro();
        enviado = true;
        var res = await fetch(API + "/clientes/" + clienteId + "/fiar", {
          method:"POST", headers:{"Content-Type":"application/json"},
          body:JSON.stringify({monto:intentoActual.monto, motivo:intentoActual.motivo, opId:intentoActual.opId})
        });
        var r = await res.json();
        if (!res.ok || !r || r.error || r.opId !== intentoActual.opId ||
            typeof r.movimientoId !== "string" || !r.movimientoId.trim())
          throw new Error("Credit receipt unavailable or incompatible.");
        cargoConfirmado = true;
        _pagoMismaSesion(ctx);
        // Only the tab that removes this exact receipt may create the optional plan.
        var liberado = await ctx.store.removeIfOp({clientId:claveFiar.clientId, kind:"credit", expectedOpId:intentoActual.opId});
        _pagoMismaSesion(ctx);
        if (!liberado) throw new Error("Credit already confirmed elsewhere; review before creating a plan.");
        if (planDatos) await global.AMG.PlanPagos.crearPlan(clienteId, planDatos);
`+s.slice(b);
 s=once(s,'        cerrar();\n        if (global.pintarSaldoCartera)','        enCurso = false;\n        cerrar();\n        if (global.pintarSaldoCartera)');
 s=once(s,'      }).catch(function (e) {\n        if (global.pintarSaldoCartera)','      }).catch(function (e) {\n        enCurso = false;\n        if (global.pintarSaldoCartera)');
 const c=s.indexOf('        if (cargoConfirmado) {'),d=s.indexOf('      });\n    });',c);
 assert.ok(c>=0&&d>c);
 s=s.slice(0,c)+`        if (cargoConfirmado) {
          btn.disabled = true;
          msg.textContent = es
            ? "Fiado confirmado. Revisa el historial y el plan antes de registrar otro. No lo dupliques."
            : "Credit confirmed. Review history and the plan before recording another. Do not duplicate it.";
        } else {
          btn.disabled = !enviado;
          btn.textContent = es ? "Reintentar" : "Try again";
          msg.textContent = enviado
            ? (es ? "Fiado por confirmar. Reintenta solo esta referencia o revisa el historial." : "Credit awaiting confirmation. Retry only this reference or review history.")
            : (es ? "No se envió el fiado. Cierra y vuelve a abrir para revisar la referencia. No borres datos." : "Credit not sent. Close and reopen to review the reference. Do not clear data.");
        }
`+s.slice(d);
 let out=source.slice(0,start)+s+source.slice(end);
 // Reuse the canonical journal only for a positively identified local demo.
 // Do not turn an ambiguous paid/joined notebook into a demo or weaken abonos.
 out=once(out,'function _pagoIdentidad() {','function _pagoIdentidad(permitirLocal) {');
 out=once(out,'    if (!owned || !owned.licenseCode || !owned.instanceId) return null;',`    if (!owned || !owned.licenseCode || !owned.instanceId) {
      if (!permitirLocal || localStorage.getItem("f123_owned") !== null ||
          localStorage.getItem("f123_tienda_activa") !== null) return null;
      var tiendaLocal = global.OCTienda;
      var rolLocal = global.OCAuth && global.OCAuth.rolActual && global.OCAuth.rolActual();
      if ((rolLocal !== "dueno" && rolLocal !== "admin") || !tiendaLocal ||
          typeof tiendaLocal.esUnida !== "function" || tiendaLocal.esUnida() !== false ||
          typeof tiendaLocal.licenciaActual !== "function" || tiendaLocal.licenciaActual() ||
          typeof tiendaLocal.cuadernoId !== "function") return null;
      var localId = String(tiendaLocal.cuadernoId() || "");
      if (!/^local-[A-Za-z0-9_-]{6,128}$/.test(localId) ||
          localStorage.getItem("f123_caja_cuaderno_local") !== localId ||
          localStorage.getItem("f123_owned") !== null ||
          localStorage.getItem("f123_tienda_activa") !== null) return null;
      return {identidad:"local-credit" + "\\u0000" + localId, rol:rolLocal, legacyAmbiguo:false, localOnly:true};
    }`);
 out=once(out,'async function _pagoIDB() {','async function _pagoIDB(permitirLocal) {');
 out=once(out,'var activo = _pagoIdentidad(), generacion = generacionSesionPlanes;','var activo = _pagoIdentidad(permitirLocal), generacion = generacionSesionPlanes;');
 out=once(out,'legacyAmbiguo: activo.legacyAmbiguo, promise: null','legacyAmbiguo: activo.legacyAmbiguo, localOnly: activo.localOnly, promise: null');
 out=once(out,'legacyAmbiguo: false, store: null','legacyAmbiguo: false, localOnly: activo.localOnly, store: null');
 out=once(out,'legacyAmbiguo: activo.legacyAmbiguo,\n        store: modulo.createPaymentIntentStore','legacyAmbiguo: activo.legacyAmbiguo, localOnly: activo.localOnly,\n        store: modulo.createPaymentIntentStore');
 out=once(out,'var ahora = _pagoIdentidad();','var ahora = _pagoIdentidad(ctx.localOnly === true);');
 return out;
}
module.exports={transform,once};
if(require.main===module){
 const root=process.env.PRODUCT_DIR;assert.ok(root,'PRODUCT_DIR required');
 const p=path.join(root,'docs/plan-pagos-ui.js');
 fs.writeFileSync(p,transform(fs.readFileSync(p,'utf8')));
}
