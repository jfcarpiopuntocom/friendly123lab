# Recomendaciones R01–R100 — triage transversal v939
Fuente: DOCX aportado por JFC «116 nov friendly-123 100 recomendaciones.docx», título interno friendly-123: 100 recomendaciones, 30 nov 2026. R es un prefijo de trazabilidad local, no renumera el documento ni RISK75. La fuente leyó f123-port31-next-20261129 y parcialmente otros materiales; sus mediciones requieren verificar SHA. Esto es una clasificación de trabajo, no una aprobación individual de todos los cambios. La autorización de la misión de investigación sigue vigente exclusivamente en friendly123lab. Sin rediseño, no apagar capas, no eliminar datos, no introducir políticas comerciales sin decisión JFC.

| ID | Tema | Relación RISK75 / acción |
|---|---|---|
| R01 | Relay Supabase diferido | F04/F11/F37/F50; medir PIN y catch-up, no retirar capa |
| R02 | Núcleo de venta vs informes | H04/H14/F47/F50; grafo de dependencias y paridad |
| R03 | Idioma bajo demanda | F31/F32/F40; offline ES/EN íntegro |
| R04 | PIN HTML/CSS temprano | F33/F49; visual no equivale a usable |
| R05 | Agrupar scripts | F31/F32; medir, no asumir HTTP mejora |
| R06 | Cache inmutable por hash | F31/F32; preservar afinidad y canales |
| R07 | Historial SW | F31/F32; integrado c57e770, CI 46365754065: 47/47 y original 2/2; historial preservado |
| R08 | Brotli | F38/F39; verificar host efectivo, no cambiar CDN |
| R09 | Guardado incremental | F01/F10/F17/F23; alto potencial, probar CAS/rollback antes |
| R10 | IDB por registro | F01/F06/F07/F10; migración de alto riesgo |
| R11 | PBKDF2 fuera del hilo | F33/F37/F50; crypto-store.js usa crypto.subtle.deriveBits/deriveKey asíncronos; 19 menciones no prueban bloqueo del hilo, medir antes |
| R12 | Índices ordenados | H01–H04/H10–H12/F47; perfil de costo por revisión |
| R13 | Resumen Hoy primero | H04/H22/F17; revisión, cobertura, no cero falso |
| R14 | Fotos diferidas | H18–H20/F44/F47; conservar originales |
| R15 | Precache por necesidad | F31/F32/F40; no romper offline primer uso |
| R16 | Relojes/timers | F19/F42; distinguir causalidad y background |
| R17 | Trabajo idle | F41/F42/F49; no diferir verificación necesaria |
| R18 | Venta sin esperar red | F01/F11/F21; contrato durable vigente |
| R19 | Fuentes PIN | F31/F32/F50; mantener estética |
| R20 | Medición de arranque | F49/F50; p50/p95/p99 y dispositivo |
| R21 | Catch silencioso dinero | H08/H09/H22/F01/F27; clasificar por efecto, no asumir todo catch defecto |
| R22 | Helper seguro | H08/H22/F03/F14; nunca fallback cero/ACK, propagar incertidumbre |
| R23 | Lectura JSON | F09/F14; preservar corrupto, no vaciar negocio |
| R24 | Esquema/migración | F06/F07/F10/F40 |
| R25 | Generación de render | H06/H07/H15/H16/H24/F37; reutilizar guards workshop |
| R26 | 2/9 fallos históricos | F49; localizar log/SHA exacto, no extrapolar gate actual |
| R27 | Quota fotos | F08/H19/H20 |
| R28 | Persistencia navegador | F09; persist no garantiza durabilidad |
| R29 | Transacción abortable | F01/F03/F05; distinguir timeout de aborto |
| R30 | Pendientes visibles | F11/F13/F14; UI solo con criterio aprobado |
| R31 | Atraso sync | F11/F14; no expirar datos |
| R32 | Banda de estado | F11/F19; UI, no inventar confirmación |
| R33 | Acciones offline | F17/F22; política comercial requiere aprobación |
| R34 | HLC | F18; no sustituir causalidad ni reloj civil |
| R35 | Merkle | F15/F17/F20; diagnóstico, no reemplaza sync |
| R36 | Backoff | F19/F42 |
| R37 | Severidad avisos | H08/H22/F03; preservar evidencia, no secretos |
| R38 | Copiar diagnóstico | F49/F50; sanear datos |
| R39 | Ayuda offline | F09/F34; no rediseño |
| R40 | Copias y Jetsam | F44/F47/F50; memoria real, CAS intacto |
| R41 | Puerta de escritura | F01/F10/F21; auditoría de autoridades |
| R42 | Adaptador storage | F08/F09/F14; no envolver todos los errores igual |
| R43 | Aislamiento claves | F37; inventario legacy antes de exigir prefijo |
| R44 | Outbox durable | F04/F11/F13/F14 |
| R45 | Commit antes UI | F01/F21; conservar |
| R46 | Hechos inmutables | F12/F23/F24; ya existe cartera, verificar cierres |
| R47 | OpId multicapa | F11/F12/F13/F21 |
| R48 | Diagnóstico capa | F19/F39/F50 |
| R49 | Consumo infraestructura | F39; métricas sin datos sensibles |
| R50 | Identidad consignador | H13/F29; UI/Undo requiere revisión de veto |
| R51 | PIN por rol | H07/F34/F37; no cambio de producto por marketing |
| R52 | Reparación mayoritaria | F10/F17; BLOQUEAR overwrite por mayoría, solo evidencia/replay causal |
| R53 | Desfase de reloj | F18/F28; no alterar fecha histórica |
| R54 | Tope fiado offline | F22/F30; decisión comercial no aprobada |
| R55 | 3 tabs + SW | F21/F33 |
| R56 | Aviso versión | F31/F33; no reload inseguro |
| R57 | Golden automático | F31/F32; identidad shell y rollback |
| R58 | Fallo SRI | F31/F32 |
| R59 | Modo seguro sin sync | F09/F40; no desactivar capas, requiere autorización específica |
| R60 | Relay sin negocio | F12/F39; preservar validación/ACK |
| R61 | Límites sala | F39; licencia/costo no cambiar sin evidencia |
| R62 | Operación 8001 | F15/F17/F20/F39; límite 8000 confirmado en cloudflare-sync-relay/worker.js; test/relay-durable-quota.test.js ya cubre saturación y checkpoint; no repetir sin revisar huecos |
| R63 | Historial diferido | H04/H14/F50; cobertura y lectura coherente |
| R64 | 30 días catch-up | F15/F19/F39 |
| R65 | SQLite WASM | H01/H04/F10/F47; solo investigación, no migración aprobada |
| R66 | Compactar Yjs | F20; preservar tombstones/hechos |
| R67 | Cuota y huérfanos foto | F08/F10; no borrar originales ni evidencia |
| R68 | Presupuesto capas | F39; validar límites vigentes cuando se estudie |
| R69 | 6 aparatos, 200 ventas/h | F21/F22/F50; sintético y físico separados |
| R70 | Materializar totales | H01/H04/H22/F17/F47; invalidación y oráculo |
| R71 | Caducidad enlace | F34/F37; producto no aprobado |
| R72 | Aporte fijo | F25/F26; conservar capacidad, no rediseño |
| R73 | Textos por pantalla | F31/F32/F40 |
| R74 | Importador | F10/F48; preservar Undo y migración |
| R75 | Diagnóstico cifrado | F37/F49/F50; datos saneados |
| R76 | Canales config | F31/F32 |
| R77 | Límite blando | F39; política no aprobada |
| R78 | Peer red real | F38/F50; prueba física |
| R79 | Diagnóstico red | F38/F39 |
| R80 | Coste por licencia | F39; supuesto comercial del documento, verificar |
| R81 | Modularizar backend | H04/H14/F40; extracción incremental, no contar mover archivos como reducción |
| R82 | Núcleo puro | F23–F30; propiedades y paridad |
| R83 | Lint report-only | F49; sin nueva puerta; no auto-fix |
| R84 | Reglas storage/reloj | F18/F37; excepciones explícitas |
| R85 | Reloj central | F18/F28; tiempo civil ≠ causal |
| R86 | Globals | F31/F40; compatibilidad y dependencias |
| R87 | ES modules | F31/F32/F40; offline y browser legacy |
| R88 | Guardar estado pasos | F01/F10/F17; límites transaccionales |
| R89 | Comentarios | R07/F31; historial fuera runtime, conservar reglas NO TOCAR |
| R90 | Glosario | Documentar, no renombre masivo |
| R91 | Constantes | F19/F39; no cambiar valores |
| R92 | Fuentes legibles | F31/F49; src/app ya observado, comprobar builds |
| R93 | Fuente vs generado | F31/F49; no confundir copias ni métrica canónica |
| R94 | EventBus | F37/F41/F42; mapa emisor/receptor |
| R95 | Tests por dominio | F49/F50; censo histórico existente 3265 commits |
| R96 | Workflows | F49; 221 omitidos del snapshot, no contar como ahorro |
| R97 | Partes = total | F25/F26/F27; oráculo entero |
| R98 | 10000 historias monetarias | F26/F27; ampliar propiedades existentes, no certificar v385 sin fixture |
| R99 | Contrato módulo | Documentar invariantes y evidencia, no burocracia |
| R100 | RED GREEN métrica | Metodología 2.0, registro formal y RISK75 |

Prioridad elegida: R07 (candidato reversible), R21/R22/R97/R98 (dinero), R09/R10/R40 (perfil de escritura y memoria sin cambiar autoridad), R62 (límite real), R01–R05/R20 (arranque medido). R26 no es un gate vigente hasta recuperar su log exacto. El informe aporta hipótesis, no confirma el estado del HEAD. No se incorporan cambios comerciales o UI sin autorización específica.

## Resultados de incorporación
- R07: 119617→39702 bytes (79915 menos), gzip 45585→13258, Brotli 26316→11551. Programa compilado idéntico y extracción exactamente reversible. Primer run 46365370240: 45/47, dos timeouts por fixture de canal con CACHE alterado y manifest shell viejo. Corregido el fixture, no el gate de integridad. Original 2/2 y candidato 47/47 en 46365754065. Integrado c57e77098c94a669b56813efc50b1b34ca4753b7. No equivale a eliminación de lógica, tiempo de arranque medido ni 50% global. Histórico permanece en .txt.
- R97/R98: extracción directa de pctDeLaVenta y repartir de mock-backend.js, SHA d294a0b. 10000 casos generativos con bruto en centavos, porcentaje entero, mínimo y aporte fijo en centavos, sin escalas, sin fallo de conservación. Contraejemplo con bruto 0.055 y pct 10, montoBruto 0.06, comisión 0.01, neto 0.04. Refuta contrato universal de la función, pero falta demostrar alcanzabilidad en rutas válidas (fracciones de centavo por datos legacy, cantidad, impuesto, etc.) antes de cambiar semántica de redondeo. No atribuir a ventas reales. No CI independiente de esta sonda todavía.
