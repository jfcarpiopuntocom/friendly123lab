'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.env.PRODUCT_DIR;
function once(s,a,b){assert.equal(s.split(a).length,2,'anchor '+a);return s.replace(a,()=>b);}
function patch(file,pairs){const p=path.join(root,file);let s=fs.readFileSync(p,'utf8');for(const [a,b] of pairs)s=once(s,a,b);fs.writeFileSync(p,s);}
if(process.env.MODE!=='green')throw Error('MODE=green required');
patch('docs/core/ledger.js',[
 ['day(c.fecha)<day(p.c.fecha)||(c.fecha.length>10&&p.c.fecha.length>10&&Date.parse(c.fecha)<Date.parse(p.c.fecha))',
 '(c.fecha.length>10&&p.c.fecha.length>10?Date.parse(c.fecha)<Date.parse(p.c.fecha):day(c.fecha)<day(p.c.fecha))']
]);
patch('docs/plan-pagos-ui.js',[
 ['{ opId: dato.paymentOpId, conservarIntencion: true, contextoPago: contextoPago });',
 '{ opId: dato.paymentOpId, conservarIntencion: true, contextoPago: contextoPago,\n          paymentObservation: dato.paymentGeneration === undefined ? null : {ctx:contextoPago,generation:dato.paymentGeneration} });'],
 ['abonoId: null, partes: partes, monto: monto, motivo: motivo\n        };',
 'abonoId: null, partes: partes, monto: monto, motivo: motivo\n        };\n        if (observacionPago.ctx && observacionPago.ctx.store) pendienteAsignacion.paymentGeneration = observacionPago.generation;']
]);
assert.ok(fs.readFileSync(path.join(root,'src/pago-intento-idb.mjs')).equals(fs.readFileSync(path.join(root,'docs/pago-intento-idb.mjs'))),'baseline source/shipped parity');
patch('src/pago-intento-idb.mjs',[
 [`              const put=store.add({key:k,value});
              put.onsuccess=()=>result({created:true,value});
              put.onerror=()=>fail(put.error||new Error('Payment intent write failed'));`,
 `              const insert=()=>{
                const put=store.add({key:k,value});
                put.onsuccess=()=>result({created:true,value});
                put.onerror=()=>fail(put.error||new Error('Payment intent write failed'));
              };
              // A new allocation must be based on the payment generation
              // observed when its modal opened, in this same transaction.
              if(params.kind==='allocation'&&value.paymentGeneration!==undefined){
                const pg=store.get(generationKey(key({kind:'payment',clientId:params.clientId})));
                pg.onerror=()=>fail(pg.error||new Error('Payment generation read failed'));
                pg.onsuccess=()=>{
                  try{
                    if(!Number.isSafeInteger(value.paymentGeneration)||value.paymentGeneration<0||
                        generationOf(pg.result)!==value.paymentGeneration){
                      fail(new Error('Payment intent conflict: stale payment observation'));return;
                    }
                    insert();
                  }catch(error){fail(error);}
                };
              }else insert();`]
]);

fs.copyFileSync(path.join(root,'src/pago-intento-idb.mjs'),path.join(root,'docs/pago-intento-idb.mjs'));
