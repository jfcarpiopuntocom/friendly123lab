'use strict';
// Visibility of the modal is not an authorization to mint a new payment ID.
function amend(s){
 function once(a,b){if(s.split(a).length!==2)throw Error("anchor: "+a);s=s.replace(a,b);}
 once('    _pagoMismaSesion(alcance);\n    // A different allocation', '    _pagoMismaSesion(alcance);\n    if (opciones && opciones.directResume && (!previo || previo.opId !== opciones.directResume))\n      throw new Error(es ? "La referencia anterior cambió. Cierra y revisa el historial antes de cobrar." : "The previous reference changed. Close and review history before recording another payment.");\n    // A different allocation');
 once('    var observacionAsignacion = {};\n    q("pp-ab-ok").disabled = true;\n    var referenciasListas = Promise.all([leerReferenciaDurable(clienteId, "payment"),','    var observacionAsignacion = {}, observacionPago = {};\n    q("pp-ab-ok").disabled = true;\n    var referenciasListas = Promise.all([leerReferenciaDurable(clienteId, "payment", observacionPago),');
 once('        tarea = global.ocEnviarAbono(clienteId, monto, motivo); // Legitimate unassigned payment.','        tarea = global.ocEnviarAbono(clienteId, monto, motivo, { contextoPago: observacionPago.ctx, directResume: anterior && anterior.opId }); // Preserve original modal context and intent.');
 return s;
}
module.exports={amend};
if(require.main===module){
 const fs=require("node:fs"),file=process.argv[2];if(!file)throw Error("file required");
 fs.writeFileSync(file,amend(fs.readFileSync(file,"utf8")));
}
