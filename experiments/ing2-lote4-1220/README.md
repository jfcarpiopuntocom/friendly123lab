# Lote técnico #4 — Outbox DLQ en IndexedDB + Alertas Post-Merge (`friendly123lab`)

Validación aislada sobre la base real de **`friendly-123 v0.9.95`** (`e06e80a`), sin modificar `master` de producción.

## Qué incluye
1. **`sync-outbox-idb-dlq.js`**: migra `_failCounts` y la cola de cuarentena (`DLQ`) desde RAM/`localStorage` (tope `50`) hacia object stores dedicados (`dlq` con índice `at` y `fail_counts`) dentro de `f123_outbox` **v2**.
   - Conserva el contrato síncrono de `window.OCOutbox.dlq` (`quarantine`, `recordFailure`, `clearFailure`, `list`, `count`, `clear`) y añade `ready()`, `flush()` y `storageHealth()`.
   - Migra idempotentemente registros legacy de `localStorage["f123_outbox_dlq_v1"]` y solo borra la clave vieja tras confirmar `oncomplete`.
   - Mantiene fallback automático a `localStorage` (tope `50`) si IndexedDB no está disponible o aborta.
2. **`post-merge-alerts.js`**: capa pura y UI accesible (`role="region"`, `aria-live="polite"`, botón `min-height: 44px`, escape estricto anti-XSS) que consume `OCLedger.reconciliarPostMerge(rawFacts, options)` y muestra en `Avanzado`:
   - `EXTEMPORANEO_POST_CIERRE` (movimientos tardíos tras cierre de mes)
   - `OFFLINE_CREDIT_LIMIT_OVERDRAFT` (sobregiro de cupo offline)
   - `SUSPICIOUS_HUMAN_DUPLICATE` (posibles abonos duplicados entre equipos)
   - Resumen de conflictos, reversos huérfanos/no coincidentes y dobles reversos ignorados.
   - Solo mira y reporta; **no** modifica ni borra hechos.
3. **`lote4.test.cjs`** y **`benchmark.cjs`**: pruebas comparativas antes/después y medición de peso/latencia.

## Resultados medidos (`node --test` + `benchmark.cjs`)
- **Pruebas:** `6/6 PASS` (`0` fallos, `195.5 ms`).
- **Carga sintética:** `150` ops en cuarentena + recarga en frío de VM.

| Métrica | Antes (`v0.9.95`) | Después (Lote 4) |
| --- | --- | --- |
| Ops conservadas de 150 | `50` (**100 perdidas**) | **`150`** (**0 perdidas**) |
| Ops conservadas tras recarga | `50` | **`150`** |
| `_failCounts` sobrevive recarga | No | **Sí** |
| Latencia hilo principal (150 ops) | `9.91 ms` | **`2.49 ms`** (**4× más rápido**) |
| Peso `sync-outbox` (gzip) | `3,102 B` | `3,811 B` (`+709 B` gz) |
| Peso `post-merge-alerts` (gzip) | — | `3,097 B` |
| **Impacto neto combinado (gzip)** | — | **`+3,806 B` (`3.7 KB` < `10 KB`)** |

## Notas para promoción futura a `friendly-123` (requiere autorización de JFC)
- En `friendly-123`, los siguientes tests asertan `assert.equal(version, 1)` para `f123_outbox` y deberán actualizarse a `2` al promover:
  - `test/p0-c163-outbox-fallback-freshness.test.cjs`
  - `test/p0-sync-outbox-idb-abort-failback.test.cjs`
  - `test/p0-sync-outbox-idb-closed-reopen.test.cjs`
  - `test/p0-sync-outbox-idb-open-retry.test.cjs`
- Montar `F123PostMergeAlerts.montar(...)` en `docs/avanzado-extra.js` junto a `#oc-reconciliacion-mount` (y regenerar `.min.js` + `version-manifest.json`).

## Reproducir
```powershell
$env:F123_REF_DIR = "D:\work\f123-ref-v995"
node --test experiments\ing2-lote4-1220\lote4.test.cjs
node experiments\ing2-lote4-1220\benchmark.cjs
```
