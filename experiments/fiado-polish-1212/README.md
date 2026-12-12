# Lab · Fiados y abonos · 12 dic 2026

Base 5d2e199b de friendly-123, PR #1169. SHA-256 del diff de producto validado en ambos entornos `566360a28800fd13a83e8dad2499211fdd37481d904a3bf1d8a2bc2b89bd7c2a`. Solo casos sintéticos. `regression.patch` contiene únicamente las pruebas para repetir contra la base. En la candidata ya están aplicadas.

- Se reprodujeron los 247 desajustes de F01, la pérdida de medio al asignar y el saldo del recibo de $20 en vez de $60 después de reintentar un abono de $40. También se reprodujo el abono intermedio ignorado y el bloqueo de intentos históricos con decimales adicionales.
- La propuesta F03 aportó la comprobación de id y la propagación de conflictos. La candidata conserva la referencia de fiado vigente y coteja el cargo en la lectura durable. No cambia el reparto contractual.
- 33/33 casos focalizados, incluido Chromium a 320 px y 1.900 calendarios cotejados cuota por cuota con el motor de la aplicación. Control de 31 capacidades aprobado. WebKit requiere CI. Sin prueba física entre aparatos.

Con fast-check 4.11.0 y dinero.js 2.0.2 instalados fuera de producción y NODE_PATH apuntando a ese node_modules, ejecutar `node verify.cjs /ruta/a/friendly-123 12122026`. Resultado de esta corrida, 10.000 resúmenes con importes y cantidad exactos en centavos. La prueba usa el resumen real de la candidata.

Desde el producto se ejecutó `node --test --test-concurrency=2 --test-name-pattern='Chromium|docs/' test/p0-v970-credit-{custody,real-ledger}.test.cjs test/p0-plan-consolidated* test/customer-payment-browser.test.js` en Bash.
