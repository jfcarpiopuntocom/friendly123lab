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

## Contrarreporte adversarial — criterio complementario
Fuente: https://app.notion.com/p/4281642b67f38173b23fcf6c6f8e61c5
38 controles, 41 experimentos condicionados, 18 formulaciones vetadas, 3 reconciliaciones. Preservar MDD y alcance LAB exclusivamente. Si la matriz preliminar difiere, prevalece la restricción más conservadora; no se adoptan las 100 en bloque.

| ID | Dictamen | Criterio | RISK75 |
|---|---|---|---|
| R01 | Experimentar condicionado | No retrasar el catch-up por pintar PIN; separar pintura de autorización y transporte, medir primer frame y convergencia de aparato que abre solo. | F04,F37,F50 |
| R02 | Experimentar condicionado | 360 KB no prueba cuello; trazar dependencias, separar solo lectura no crítica; primer uso offline y SW viejo/nuevo deben funcionar. | F31,F32,F50 |
| R03 | Experimentar condicionado | Dividir idiomas puede romper cambio ES/EN offline y claves; comparar bytes/parse y paridad de todas las vistas. | F31,F32 |
| R04 | Adoptar control | HTML/CSS temprano sin PIN activo falso ni acceso prematuro; medir primer PIN realmente usable, no solo pintado. | F33,F37 |
| R05 | Experimentar condicionado | Menos requests no implica menos latencia en HTTP/2; comparar bytes, CPU, caché fría/caliente y granularidad. | F31,F50 |
| R06 | Experimentar condicionado | Immutable solo URLs content-addressed; HTML/SW/manifest siguen revalidación. Comprobar headers efectivos Pages y dominio, rollback y documento viejo. | F31,F32 |
| R07 | Adoptar control | Sacar comentarios históricos si son realmente inertes; preservar identificadores y guardias, comparar SW servido y activar/rollback offline. | F31,F32 |
| R08 | Adoptar control | Medir content-encoding y bytes transferidos en origen real con gzip/br; no confundir Cloudflare Pages con GitHub Pages. | F38,F50 |
| R09 | Vetar tal como está | No sustituir snapshot por colecciones sin atomicidad causal y recuperación; corte entre ventas, stock, caja y outbox debe preservar invariantes. | F01,F10,F17 |
| R10 | Vetar tal como está | Cambiar espejo IDB a registros por ID es migración de datos: versionado, replay, tombstones y rollback con dos versiones; no doble escritor. | F06,F07,F16,F40 |
| R11 | Experimentar condicionado | PBKDF2 aparece 19 veces, no prueba ejecución síncrona; Web Crypto async y worker no equivalen. Perfilar tareas y no reducir KDF/seguridad. | F33,F37,F50 |
| R12 | Experimentar condicionado | 31 sort no prueba costo crítico; índices solo medidos, invalidación por revisión, cambios históricos y paridad de orden. | H01,H02,H03,H25 |
| R13 | Experimentar condicionado | Resumen inicial debe llevar revisión/cobertura, nunca 0 como desconocido; mostrar provisional y actualizar tras sync. | H04,H08,H22 |
| R14 | Adoptar control | Montaje/decodificación acotados sin perder búsqueda, zoom, foto original ni restauración; medir iPhone real. | H18,H20,F44 |
| R15 | Vetar tal como está | No retirar artista/dashboard del precache sin contrato offline; abrir por primera vez offline tras update y con shell anterior. | F31,F32 |
| R16 | Experimentar condicionado | Reloj único puede acoplar fallos; pausar únicamente trabajo prescindible, recuperar trailing y catch-up al foreground. | F04,F19,F42 |
| R17 | Vetar tal como está | Nunca diferir invariantes de dinero, seguridad ni commit con idle; solo diagnóstico no crítico con fallback y presupuesto. | F01,F49 |
| R18 | Adoptar control | Local-first sí: commit durable antes del éxito, mismo opId y reconciliar ACK incierto; no copiar pagos offline de terceros. | F01,F11,F23 |
| R19 | Adoptar control | Medir fuentes críticas y CLS/legibilidad; conservar branding, ES/EN y fallback offline. | F31,F50 |
| R20 | Adoptar control | Reporte por SHA con p50/p95/p99, fixture, frío/caliente y PC/iPhone reales; incluir Confirm Sale y convergencia. | F50 |
| R21 | Adoptar control | Clasificar catch por frontera; log saneado y acotado, fallo visible cuando afecta cobertura; inyectar error en dinero. | H08,H09,H22 |
| R22 | Vetar tal como está | seguro(...,porDefecto) puede convertir error de dinero/ACK en cero o éxito. Usar resultado tipado conocido/desconocido/conflicto y propagar. | H08,H09,H22,F03 |
| R23 | Vetar tal como está | leerJSON default solo preferencias no críticas; ledger/outbox/PIN corruptos exigen cuarentena y diagnóstico sin sobreescritura. | F09,F14,F37 |
| R24 | Experimentar condicionado | Versión de esquema y respaldo verificado sí; no copiar reset de Linear. Probar upgrade bloqueado/abortado, viejo/nuevo y datos íntegros. | F06,F07,F40 |
| R25 | Adoptar control | Fence por licencia/rol/sesión/revisión y generación visual, no solo token; invertir resolución y logout durante promesas. | H06,H07,H15,H16,H24 |
| R26 | Reconciliar / reutilizar | Identificar run y SHA de 7/9 histórico; Notion registra gate posterior 533/540 y repetición con jobs SUCCESS. No repetir ciegamente ni atribuir al mismo log. | F49 |
| R27 | Adoptar control | Cero menciones no prueba ausencia de manejo indirecto; inyectar cuota en IDB fotos y validar venta previa, referencias y originales. | F08,H19 |
| R28 | Adoptar control | Persist() es solicitud, no garantía; distinguir otorgado/denegado/no disponible, probar restauración sin borrado real. | F09 |
| R29 | Vetar tal como está | Timeout de 4s no demuestra aborto; nunca iniciar nueva intención por incertidumbre. Inyectar success→abort y ACK perdido; comprobar opId. | F01,F03,F11 |
| R30 | Experimentar condicionado | No añadir UI fija sin revisar injertos; contador por licencia de pendientes reales, no estimación o éxito falso; distinguir offline y conflicto. | F13,F14,F37 |
| R31 | Experimentar condicionado | Aviso de atraso sin vencimiento ni spam; timestamp verificable y exportación cifrada con cobertura. Umbral 3 días propuesto, no contrato. | F10,F18 |
| R32 | Experimentar condicionado | Banda fija puede duplicar UX existente; validar estado offline/pendiente/indeterminado accesible y sin cambiar estética aprobada. | F03,F11,F19 |
| R33 | Experimentar condicionado | Deshabilitar solo acción no segura por contrato; preservar venta offline legítima, mostrar motivo y no perder carrito. | F22,F23 |
| R34 | Experimentar condicionado | HLC ordena eventos, no garantiza causalidad comercial ni corrige fecha civil. No rechazar usuario por reloj sin política; test skew y empate. | F18,F28 |
| R35 | Experimentar condicionado | Merkle diagnóstico solo si canonicalización, revisión y alcance iguales; no sustituye libro causal ni ACK, ni implica mayoría válida. | F15,F17,F20 |
| R36 | Adoptar control | Backoff por ruta y licencia, jitter acotado; suspensión no pierde cola; reanudar sin tormenta y con fallback efectivo. | F04,F19,F37 |
| R37 | Adoptar control | Dedup por tipo/operación/severidad, no por sesión completa; segundo error crítico visible sin spam. | H09,F03 |
| R38 | Experimentar condicionado | Diagnóstico voluntario dueño, redacción previa de PIN/tokens/clientes, límites y exportación segura; no exponer id de aparato innecesario. | F37 |
| R39 | Experimentar condicionado | No bloquear logout por offline; proteger commits/outbox al cerrar sesión, explicar recuperación y privacidad. | H07,F04,F37 |
| R40 | Experimentar condicionado | Medir heap/retención, no deducir Jetsam por copias solamente. Reducir copias sin mutar snapshot en vuelo; test kill/restore. | F01,F04,F44,F47 |
| R41 | Experimentar condicionado | Una frontera de hechos comerciales, no una megafunción para preferencias/UI; inventariar escritores y demostrar una autoridad. | F21,F37 |
| R42 | Experimentar condicionado | Centralizar por tipo de dato, no catch default universal; manejo cuota y migración incremental, prueba de consumidores antiguos. | F08,F14,F40 |
| R43 | Adoptar control | Prefijo no es aislamiento: probar origen, scopes, licencias y keys compartidas intencionales; allowlist de claves. | F37 |
| R44 | Adoptar control | Outbox durable por licencia, reinicio y recuperación con fixture; borrado parcial SOLO laboratorio, nunca borrar datos reales. | F09,F11,F14 |
| R45 | Adoptar control | Preservar commit local previo al éxito; distinguir durable local/ACK remoto y verificar corte en todas las etapas. | F01,F04,F11 |
| R46 | Experimentar condicionado | Append-only no basta: correcciones reversibles como hechos, integridad centavos y migración sin doble contabilización. | H21,F23,F24,F26 |
| R47 | Adoptar control | Repetición multi-ruta mismo opId y mismo payload un efecto; mismo ID distinto payload conflicto; no simular 3 rutas como independientes. | F11,F12,F21 |
| R48 | Adoptar control | Registrar ruta efectiva, duración y revisión por aparato saneado; no inferir transporte por configuración. | F19,F38 |
| R49 | Adoptar control | Medir egress/ops/bytes por proveedor y licencia, costo real y alertas; no enviar telemetría privada ni inventar facturación. | F39 |
| R50 | Vetar tal como está | Undo de 10 segundos contradice veto UX; foto/percha antes del commit es posible por separado, sin nueva espera ni reversión automática. | F23,F24 |
| R51 | Experimentar condicionado | Reseña no certifica ausencia de PIN rival ni seguridad propia; validar roles, intentos, enrolamiento y sesión, no prometer ventaja sin fuente. | H07,F37 |
| R52 | Vetar tal como está | Estado mayoritario puede perder venta offline minoritaria. Conciliar unión de hechos válidos con conflicto y cobertura; ninguna reconstrucción por votos. | F09,F10,F17,F22 |
| R53 | Vetar tal como está | Desfase no es orden causal ni desempate fiable; usar identidad y secuencia causal, fecha civil separada; ordenar estable sin reescribir histórico. | F18,F28 |
| R54 | Experimentar condicionado | Tope offline es decisión de negocio, no copiar límites de tarjetas; dueño opt-in, no bloquear operación autorizada ni convertir fiado en efectivo. | F22,F23,F30 |
| R55 | Adoptar control | 3 pestañas y SW update, con/sin locks; verificar un escritor y un efecto; Web Locks no cruza aparatos/orígenes. | F21,F33 |
| R56 | Experimentar condicionado | Aviso de 24 h no es reload; no introducir demora ni bloquear venta. Medir estado de actualización y compatibilidad real. | F31,F33 |
| R57 | Experimentar condicionado | Hash de SHELL no cubre todo por sí solo; conservar monotonicidad/version.json, manifest, rollback y afinidad; build determinista. | F31,F32 |
| R58 | Adoptar control | Fallos de integridad conservan shell anterior completo, no activar candidato parcial; verificar asset ausente/corrupto y documentos abiertos. | F31,F32,F33 |
| R59 | Vetar tal como está | Modo seguro sin sync choca con instrucción de no apagar capas; si autorizado, exportador local separado solo lectura, sin PIN bypass ni reset. | F09,F10,F37 |
| R60 | Vetar tal como está | Relays pequeños no justifican quitar autorización/ACK/opId/cuotas del DO 2.0; separar lógica de negocio de validación durable y transporte privado. | F11,F12,F38 |
| R61 | Experimentar condicionado | No elevar topes a ciegas: comprobar límite vigente, CPU/bytes/costo y aislamiento. Alertas antes de degradación. | F39 |
| R62 | Adoptar control | Prueba 7999/8000/8001 y reconnect, cursor, ACK parcial y checkpoint. Si no cabe conservar outbox y distinguir incertidumbre, no borrar. | F13,F15,F20,F39 |
| R63 | Reconciliar / reutilizar | H01–H05 y H14/H25 ya atacan lecturas/escaneos; medir Hoy con 0/100/1k/10k/50k, no inventar nueva arquitectura. | H01,H04,H14,H25 |
| R64 | Adoptar control | State vector no prueba recuperación comercial completa; dispositivo 30 días offline, huecos, tombstones, fotos y latencia de convergencia. | F15,F16,F17 |
| R65 | Vetar tal como está | SQLite-wasm es experimento de arquitectura no hotfix: índices actuales primero, medir footprint, WASM/OPFS, iOS y recuperación antes de considerar. | F06,F08,F50 |
| R66 | Vetar tal como está | Compactar al login puede bloquear PIN y perder updates; #907/#912 antecedente documentado. Probar equivalencia, peers rezagados y no podar sin cobertura. | F15,F16,F20 |
| R67 | Vetar tal como está | Cuota/alerta sí; GC por hash puede borrar foto aún referenciada por peer offline, backups o legacy. Probar referencias causales y recuperación, no autoeliminar. | H19,H20,F08,F16 |
| R68 | Adoptar control | Modelo con reconexiones, catálogo/fotos, bytes, cuotas y picos; validar contra métricas vigentes, no asumir tiers gratis ilimitados. | F39,F50 |
| R69 | Adoptar control | Estrés con semilla, 6 aparatos y 200 ventas/h como escenario, no SLA; incluir offline misma unidad, duplicados y oráculo comercial. | F21,F22,F50 |
| R70 | Experimentar condicionado | Proyecciones reconstruibles por revisión, no segunda autoridad; atomicidad, invalidación tardía y equivalencia contra ledger. | H04,H22,F10,F17 |
| R71 | Experimentar condicionado | Enlace cifrado no es autorización ni caducidad por sí solo; amenaza replay/forward, revocación y mínimo dato, revisar contrato existente. | F37 |
| R72 | Experimentar condicionado | No introducir UX nueva sin verificar injertos; probar monto fijo y porcentaje, redondeo y congelación histórica. | F25,F26 |
| R73 | Reconciliar / reutilizar | Duplicado de #3, misma hipótesis y gate. No migrar 166 KB por estética; validar ES/EN offline y activos. | F31,F32 |
| R74 | Vetar tal como está | Undo importador puede contradecir veto o generar reversión parcial; preview y commit atómico/idempotente; rollback explícito con datos sintéticos. | F07,F10,F48 |
| R75 | Experimentar condicionado | Export cifrado diagnóstico, consentimiento y redacción; WhatsApp no automático ni evidencia con datos de clientes. Medir tamaño/retención. | F37,F45 |
| R76 | Experimentar condicionado | Unificar configuración solo si preserva rutas/scope, versionamiento y afinidad; prueba estable/next/previo ida y vuelta. | F31,F32,F34 |
| R77 | Experimentar condicionado | Aviso de aparatos por licencia sin corte comercial; separar autorización/enrolamiento de límite operativo, no ampliar acceso. | F37,F39 |
| R78 | Adoptar control | Red real y AP isolation, sin internet y reingreso; demostrar ruta directa efectiva, no asumir teléfono = hub de Toast. | F19,F38,F50 |
| R79 | Adoptar control | Documentar requisitos reales de transporte, permisos y diagnóstico; misma subred no garantiza comunicación ni autenticación. | F37,F38 |
| R80 | Adoptar control | Modelo costos 60 meses con sensibilidad egress, fotos, soporte, cuotas y churn; verificar precio/licencia vigente, no aceptar 399 como hecho actual. | F39 |
| R81 | Vetar tal como está | 800 líneas arbitrarias no es arquitectura; extraer seam puro por contrato, una ruta a la vez, sin rediseño ni alteración carga/side effects. | F31,F40,F49 |
| R82 | Adoptar control | Extraer funciones puras preservando redondeo y contratos; oráculo independiente y comparación diferencial app/dashboard. | H21,H22,F26 |
| R83 | Adoptar control | Lint como diagnóstico no gate nuevo; no-empty detecta sintaxis, no cobertura; clasificar catches y excluir generados sin ocultar riesgos. | F49 |
| R84 | Experimentar condicionado | Reglas estáticas inicialmente reporte, excepciones documentadas para migración/telemetría; [Date.now](http://Date.now) no sustituye tiempo monotónico ni civil. | F18,F28 |
| R85 | Experimentar condicionado | Separar reloj civil, monotónico y causal; no mega-reloj ni HLC obligatorio sin evidencia; simulación skew y suspend/resume. | F18,F28 |
| R86 | Vetar tal como está | Objeto F123 puede concentrar mutable global y crear carreras; inyección explícita en seams, medir dependencia y compatibilidad scripts. | H07,F37,F40 |
| R87 | Experimentar condicionado | Módulos ES cambian orden, scope, CORS y cache; test offline y documento viejo, solo código nuevo compatible. | F31,F38 |
| R88 | Experimentar condicionado | Separar pasos no romper frontera atómica ni autoridad de revisión; instrumentar commit, rollback y crash en cada transición. | F01,F03,F10 |
| R89 | Adoptar control | Mover historial de comentarios si no es contrato de build; conservar notas críticas y enlaces commit, verificar artefactos. | F31,F49 |
| R90 | Experimentar condicionado | Glosario sí, renombrado masivo no; contratos JSON/eventos persistentes deben mantenerse compatibles. | F40 |
| R91 | Experimentar condicionado | Constantes con unidad, origen y rango; no cambiar 4s/180KB/intervalos sin evidencia; separar política de timeout de ACK. | F03,F08,F19 |
| R92 | Adoptar control | Verificar fuente legible, build reproducible y hashes; si falta, recuperar fuente antes de tocar minificado. | F31,F49 |
| R93 | Experimentar condicionado | No mover 47 pares a la vez; primero mapa de fuente canónica, scripts de build y referencias SW, CI y Pages. | F31,F49 |
| R94 | Adoptar control | Inventario emisor/consumidor, epoch y limpieza de listeners; ordenar eventos login/logout/import y verificar no doble escritura. | H07,F41 |
| R95 | Adoptar control | Clasificar 752 tests reportados por contrato, ejecutar críticos sin reemplazar gate integral; conservar descubrimiento y control negativo. | F49 |
| R96 | Adoptar control | Inventariar workflows efectivos, triggers, checks requeridos y duplicidad; no desactivar protección ni borrar históricos por conteo. | F49 |
| R97 | Adoptar control | Propiedades de suma centavos, partes no negativas cuando aplica, reversión y descuentos; usar oráculo independiente y casos mínimos. | F23,F26 |
| R98 | Experimentar condicionado | Centavos seguros sí; no atribuir 13.33→30 a float sin repro. Conversión legacy, rango seguro, redondeo e import/export, comparar con oráculo. | F26,F27 |
| R99 | Adoptar control | README breve de contrato, no tocar y tests/owner lógico, sin duplicar MDD ni perpetuar comentarios obsoletos. | F49 |
| R100 | Adoptar control | RED→GREEN y evidencia ligada a SHA; métrica relevante al cambio, no exigir bytes/ms para fix contable; conservar regresión y relevo. | F49,F50 |

## Propiedades y contraejemplos repetibles para todos los agentes

- P1 conservación de dinero: para cada secuencia válida, suma partes = total en centavos; caja, deuda, devengo y stock independientes; valores desconocidos no equivalen a cero. Ej.: fiado 35, abonos 10 y 25 y replay; ninguna salida física nueva. F23/F26.
- P2 idempotencia: permutar/repetir entrega del mismo opId y payload → un efecto; mismo ID/payload distinto → conflicto explícito. ACK perdido no genera otra intención. F11/F12.
- P3 durabilidad: interrumpir cada frontera de persistencia y reiniciar; tras reconciliar, hecho completo o ausencia comprobada, nunca éxito sin hecho, nunca journal vacío por error. F01/F03/F10.
- P4 aislamiento: alternar A/B licencias, rol y sesión con promesas pendientes; ninguna lectura o escritura A aplicada a B; logout no borra ledger. H07/F37.
- P5 afinidad: documento release R abre import diferido después de instalar R+1, offline y con fallo SRI; usa assets compatibles o actualización segura, nunca mezcla. F31/F32/F33.
- P6 convergencia: retrasar/duplicar/reordenar operaciones, tombstones y snapshots; unión de hechos válidos y tratamiento explícito de conflictos. No mayoría, no reloj de pared como autoridad, no garantía con red inexistente. F15–F18.
- P7 complejidad: variar independientemente ventas, clientes, perchas, fotos; demostrar paridad y medir lecturas/bytes/nodos/p95. Trabajo diferido nunca omite un contrato. H01–H05/H10–H14/H18–H20/F50.
- P8 validez del arnés: control positivo y negativo, JS realmente cargado, PIN efectivamente completado y ruta ejercitada; fixture falla por defecto correcto; WebKit CI no Safari comercial. F49.
- P9 rollback/compatibilidad: instalar nuevo esquema con pestaña antigua, abortar y recuperar; peer viejo debe conservar campos y hechos, no downgrade destructivo. F06/F07/F40.
- P10 fotos: referencia antigua y nueva, peer offline, cuota/evicción y fallo decode; preservar original, no GC por mera ausencia local. F08/F09/F43/F44.

Las propiedades son especificaciones de prueba propuestas, no pruebas formales terminadas. Para prueba formal futura definir modelo de estados, transiciones, supuestos de entrega y seguridad, y encontrar contraejemplos de manera reproducible; pruebas aleatorias no son demostración universal.




## Ejecución posterior al contrarreporte
R97/R98 / F26: 3 RED causales (incluido mínimo garantizado fraccionario configurado por API real); 129/129 GREEN tras instalar Playwright, run 46367706771, integrado 5a86419. 10000 historias diferenciales ordinarias + 10000 fraccionarias; ambos adaptadores conservan centavos. No cambiar cálculo histórico ni certificar extremos F27. R47/F12: dos RED por precio/forma de pago distinta con mismo opId, run 46367738248; un RED adicional por pérdida de opId en export/import de catálogo, candidato separado 4e654de, run 46368006323 (2/2 + 87/87 PASS). Sigue pendiente resolver conflicto de intención y otras capas, no integrar todavía. I-011/I-012 en FORMAL.md, d113de0. La misión continúa exclusivamente en friendly123lab, no workshop ni producto.
