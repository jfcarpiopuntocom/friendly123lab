// sw.js — capa PWA mínima para AMIGABLE-123 (item 4, revisión JFC 2026-07-05).
// Cachea el shell estático (HTML/JS/CSS propios) para que la app ABRA sin
// conexión. A propósito NUNCA cachea ni intercepta:
//   - /api/*        → los datos deben ir siempre a la red (o al mock local),
//                     nunca servirse desde una caché vieja (stock/precios).
//   - version.json  → el chequeo de versión (Fase 2) necesita SIEMPRE la
//                     versión fresca del servidor; cachearlo mataría el aviso.
// Item 2 (fuentes offline): también cachea las fuentes de Google
// (fonts.googleapis.com / fonts.gstatic.com) tras la primera visita, así la
// tipografía sobrevive sin conexión. Los font stacks del CSS ya traen
// fallbacks del sistema por si nunca llegaron a cachearse.
/* SUBIR ESTE NUMERO cada vez que cambie cualquier archivo del SHELL. Si no se
   sube, el telefono que ya tiene la app instalada se queda con la version vieja
   PARA SIEMPRE. Hay un chequeo: bash check-sw.sh.
   El historial de que trajo cada version esta en git, no aqui: la lista de
   comentarios pegados a esta linea crecio hasta ser ilegible. */
/* FORTALECIDO 2026-08-25 — "sigue viendo la version vieja hasta en incognito"
   tenia DOS causas distintas y las dos quedan cubiertas (una del todo, la
   otra parcialmente, ver abajo):
   (A) El shell cacheado por este SW no se habia invalidado (numero de CACHE
       sin subir) -> se sube el numero cada vez que se toca algo real.
   (B) El propio archivo sw.js puede quedar servido desde la cache HTTP del
       navegador (GitHub Pages manda max-age=600), y entonces el navegador
       NUNCA llega a comparar bytes con este sw.js nuevo, sin importar cuanto
       se suba el numero de CACHE aqui adentro. ESO NO SE ARREGLA DESDE ESTE
       ARCHIVO: hace falta registrar el SW con { updateViaCache: "none" } en
       el register() (revisar index.html u otro archivo de arranque). Mientras
       tanto este archivo avisa a las pestañas abiertas apenas toma control
       (broadcastActualizacion, abajo) para que el aviso salga lo antes
       posible una vez que el navegador SI agarra el sw.js nuevo.
   Ademas, install/activate/fetch quedan blindados con try/catch: ningun
   error interno deja un evento sin resolver, y el fetch nunca devuelve
   undefined a respondWith (bug real de la v87: el fallback sin cache y sin
   navegacion devolvia undefined, y eso el navegador lo mostraba como "network
   error" en vez de una respuesta controlada).
   2026-08-25 (comisionistas): el shell cambio (index/i18n/mock-backend) y el
   numero ya estaba en v88 por el hardening de arriba — se mantiene v88, cubre
   ambos cambios del mismo dia. */
const CACHE = "f123-shell-v939";
// v803: C13 certified read-only public catalog reader wired in sync-yjs.js (QA OFF)
// v802: C12 certified read-only public catalog seam in browser vendor bundle (rollout OFF)
// v792: Belén Safari customer payment+allocation IDB opId, same business receipt, quota-safe
// const CACHE anterior = "f123-shell-v789"; // 18 nov: Safari Owner PIN verifier cross-tab fallback
// const CACHE anterior = "f123-shell-v788"; // 18 nov: dashboard encrypted bridge v788, before independent PIN/photo transport
// const CACHE anterior = "f123-shell-v787"; // 18 nov: ruta TURN restaurada para los candidatos ICE
// const CACHE anterior = "f123-shell-v786"; // 18 nov: TURN ICE metadata fallback for app/dashboard.
// const CACHE anterior = "f123-shell-v785"; // 18 nov: el piloto 2.0 apunta al Worker QA nuevo; interruptor OFF.
// const CACHE anterior = "f123-shell-v784"; // 18 nov: port 2.0 QA con interruptor OFF y escritura sombra, candidato sin deploy.
// const CACHE anterior = "f123-shell-v639"; // v640 (JFC 2026-11-02): un aparato en la capa de respaldo vuelve a la primera cuando termina su pausa (las capas reconvergen).
// const CACHE anterior = "f123-shell-v638"; // v639 (JFC 2026-11-02): relay durable Supabase de vuelta con cupo diario por aparato; peers como respaldo.
// const CACHE anterior = "f123-shell-v637"; // v638 (JFC 2026-11-02, QA real): Owner no queda fuera si la ruta central de PIN no existe; teclado limpio tras 789.
// const CACHE anterior = "f123-shell-v613"; // v614 P0: PIN startup, shared URL, opId queue order.
// const CACHE anterior = "f123-shell-v612"; // v613: Hoy tras ajustar stock, importar confirma guardado, aviso de memoria llena como texto en Avanzado.
// const CACHE anterior = "f123-shell-v610"; // v612 (JFC 2026-10-28): pasada de rendimiento (sin cambios de interfaz).
// const CACHE anterior = "f123-shell-v609"; // v610: gated backward-compatibility release, unchanged physical ledger.
// const CACHE anterior = "f123-shell-v608"; // v609: stock epochs + witness gate, watchdog, UTF-8 snapshot chunks, inventory diagnostic.
// const CACHE anterior = "f123-shell-v607"; // v608 (JFC 2026-10-28): fallos de guardado veraces + reintento acotado + nombre de tienda dorado.
// const CACHE anterior = "f123-shell-v521"; // v522 (JFC 2026-10-14): mismo codigo que v521 (flecha de comision), republicado por orden de JFC tras el rewind a v520.
// const CACHE anterior = "f123-shell-v520"; // v521 (JFC 2026-10-14, Belen): flecha de comision, quien le paga a quien (producto, venta, Summary by Product, Expenses y tablero).
// const CACHE anterior = "f123-shell-v512"; // v513 (JFC 2026-10-14): el tablero sigue el idioma de la app (EN o ES), sin mezclar. (v511 quedo reservado y sin publicar.)
// const CACHE anterior = "f123-shell-v506"; // v507 (JFC 2026-10-14): gastos fijos de perchas demo ya no se suman en cuadernos reales (app y tablero).
// const CACHE anterior = "f123-shell-v492"; // v493 (2026-10-13): mismo codigo que v492; primera entrega automatica sin testigo (decision JFC).
// const CACHE anterior = "f123-shell-v491"; // v492 (2026-10-13): la app se actualiza sola en un momento seguro (sin reenganchar); el panel confirma que el PUSH quedo guardado.
// const CACHE anterior = "f123-shell-v490"; // v491 (2026-10-13): pagar desde la tarjeta de producto abre el pago con un toque; cliente de venta fiado no editable; editor de Sold en espanol.
// const CACHE anterior = "f123-shell-v489"; // v490 (2026-10-13): sin deuda fantasma si falla el guardado al pasar una venta walk-in a fiado; una venta nunca se cobra a dos clientes.
// const CACHE anterior = "f123-shell-v465"; // v466 (JFC 2026-10-07): venta anulada tras pagarse se descuenta del proximo pago; retencion opcional antes de pagar (apagada por defecto); botones cortos en Commissions.
// const CACHE anterior = "f123-shell-v464"; // v465 (2026-10-07): pagos de comision idempotentes por intencion, clave repetida con otro monto = 409, reversa nunca mayor que lo pagado, pago multipersona todo o nada.
// const CACHE anterior = "f123-shell-v463"; // v464 (2026-10-07): nombres del menu inferior caben en el telefono.
// const CACHE anterior = "f123-shell-v462"; // v463 (2026-10-07): auditoria de pagos del ledger de comisiones.
// const CACHE anterior = "f123-shell-v461"; // v462 (JFC 2026-10-07): el dashboard pasa a ser un hub (isla viva, tarjetas, barra de navegacion).
// const CACHE anterior = "f123-shell-v460"; // identidad PUBLICA/SONAR = releaseName (JFC 2026-10-06: se cierra la familia v448 GOLDEN; nombre publico = shell).
// const CACHE anterior = "f123-shell-v459";
// const CACHE anterior = "f123-shell-v452";
// const CACHE anterior = "f123-shell-v453";
// const CACHE anterior = "f123-shell-v454";
// const CACHE anterior = "f123-shell-v455";
// const CACHE anterior = "f123-shell-v456";
// const CACHE anterior = "f123-shell-v457";
/* v788: incluye canal cifrado efímero para el dashboard; hash en manifiesto determinista. */
const CACHE_GENERACION = "-golden477"; // identidad INTERNA de CacheStorage: subir goldenN en cada hotfix de shell; evita reutilizar el cache historico v448. // Historical release notes preserved in lab/v939-research/SW-CACHE-HISTORY.txt.
const SHELL = [
  "./",
  "./index.html",
  "./logo.png",
  "./img/logo-720.png",
  "./copiar-libre.js",
  "./icons/f123-color-v577-16.png",
  "./icons/f123-color-v577-32.png",
  "./icons/f123-color-v577-180.png",
  "./favicon-v577.ico",
  "./fonts/space-grotesk-latin.woff2",
  "./fonts/source-sans-3-latin.woff2",
  "./fonts/jetbrains-mono-latin.woff2",
  "./fonts/inter-latin.woff2",
  "./aislamiento.js",
  "./404.html",
  "./manual.html",
  "./manual-logo.png",
  "./barcode128.js",
  "./qrcode-local.min.js",
  "./favicon.png",
  "./pocketbase-client.min.js",
  "./estado-ab.min.js",
  "./estado-idb.min.js",
  "./mock-backend.min.js",
  "./red-segura.js",
  "./device-identity.js",
  "./storage-durabilidad.js",
  "./sync-realtime.min.js",
  "./sync-watchdog.min.js",
  "./sync-yjs.min.js",
  "./owner-approved-inventory-repair.js",
  "./sync-latencia.min.js",
  "./invariantes.js",
  "./licencia-prueba.min.js",
  "./vendor/yjs-bundle.min.js",
  "./vendor/yparty-piloto.min.js",
  "./lista-dinamica.min.js",
  "./vendor/ufuzzy.min.js",
  "./vendor/minisearch.min.js",
  "./peer-sync.min.js",
  "./vendor/supabase-relay.min.js",
  "./firebase-relay.min.js",
  "./cf-relay.min.js",
  "./relay-selector.min.js",
  "./dashboard-broadcast.js",
  "./vendor/jspdf-4.2.1.umd.min.js",
  "./vendor/jspdf-autotable-5.0.9.min.js",
  "./i18n.min.js",
  "./crypto-store.min.js",
  "./email-recovery.js",
  "./auth-ui.min.js",
  "./backup-scheduler.min.js",
  "./avanzado-extra.min.js",
  "./artista.min.js",
  "./soporte-visual.js",
  "./geo-ping.min.js",
  "./novedades.min.js",
  "./help-ui.min.js",
  "./idb-fotos.min.js",
  "./core/shelf-photo-policy.js",
  "./core/payout-ledger.min.js",
  "./core/demo-huellas.min.js",
  "./core/ledger.min.js",
  "./core/sales-audit.js",
  "./core/business-read-model.min.js",
  "./core/report-period.js",
  "./core/finance-report.js",
  "./finance-report-worker.js",
  "./customer-profile.js",
  "./dashboard-finance.js",
  "./pdf-report-layout.js",
  "./expense-receipt.js",
  "./sales-audit-ui.js",
  "./application/recover-shelf-photo.js",
  "./idb-archivo.js",
  "./simon-config.min.js",
  "./percha-reposicion.min.js",
  "./micelio-vivo.min.js",
  "./device-environment.js",
  "./micelio-ui.min.js",
  "./tablero.html",
  "./dashboard.html",
  "./dashboard-updates.js",
  "./tablero-avanzado.js",
  "./borradores.min.js",
  "./vista-perchas.min.js",
  "./welcome-ui.min.js",
  "./ganchos-demo.js",
  "./tutorial-ui.js",
  "./carga-tardia.js",
  "./event-bus.js",
  "./logger.js",
  "./telemetry.js",
  "./identity-context.js",
  "./feature-gate.js",
  "./audit-store.js",
  "./sync-queue.js",
  "./sync-outbox.js",
  "./ui-actions.min.js",
  "./salud-app.js",
  "./canarios.js",
  "./hechos.min.js",
  "./reconciliacion.min.js",
  "./cartera.min.js",
  "./plan-pagos.min.js",
  "./plan-pagos-ui.min.js",
  "./pago-intento-idb.mjs",
  "./caja-chica.js",
  "./respaldo-empleado.min.js",
  "./estado-cifrado.js",
  "./estado.html",
  "./cargador.js",
  "./edutips.js",
  "./workshop-brand.js",
  "./inspector.js",
  "./inspector-ui.js",
  "./manifest.json",
  "./dashboard-manifest.json",
  "./pwa-rescue.html",
  "./version-manifest.json",
  "./app-inline-01.min.js",
  "./commissions-by-person.js",
  "./app-inline-02.min.js",
  "./app-inline-03.min.js",
  "./app-inline-04.min.js",
  "./app-inline-05.min.js",
  "./app-inline-06.min.js",
  "./app-inline-07.min.js",
  "./app-style-01.min.css",
  "./app-style-02.min.css",
  "./app-style-03.min.css",
  "./ui2.css",
  "./dashboard-main.min.css",
  "./dashboard-main.min.js",
  "./core/hechos-chain-readonly.js",
  "./core/commission-history.js",
  "./core/business-read-model.js",
  "./core/demo-huellas.js",
  "./core/payout-ledger.js",
  "./crypto-store.js",
  "./estado-ab.js",
  "./estado-idb.js",
  "./peer-sync.js"
];

// Solo se cachean respuestas de estos orígenes — el propio y las fuentes.
const HOSTS_PERMITIDOS = [self.location.origin, "https://fonts.googleapis.com", "https://fonts.gstatic.com"];

/* DOS CANALES (JFC 2026-09-25, plan canarios F1). El mismo sw.js corre en
   /friendly-123/ (estable, clientes) y en /friendly-123/next/ (canario, aparatos
   lord). Mismo origen = misma CacheStorage: sin esto, al activarse uno borraria
   la cache del otro (el filtro de abajo borra todo "f123-shell-*" ajeno).
   - La cache del canario lleva sufijo "-next"; cada canal borra SOLO las suyas.
   - "que-shell" y el aviso de actualizacion siguen usando CACHE sin sufijo:
     la comparacion con version.json no cambia.
   Para volver a un solo canal: CANAL = "" (todo queda como antes). */
/* 2026-09-25 (F3): tercer canal /previo/ (estable anterior, rewind de emergencia). */
const _mCanal = self.registration ? /\/(next|previo)\/$/.exec(self.registration.scope || "") : null;
const CANAL = _mCanal ? "-" + _mCanal[1] : "";
const CACHE_LOCAL = CACHE + CACHE_GENERACION + CANAL;
// v599 (perf, JFC 2026-10-27): una sola promesa de caches.open(CACHE_LOCAL) para las lecturas
// del shell; antes se abria el cache en CADA peticion (85 aperturas por arranque). Si la
// apertura falla se olvida la promesa para reintentar. La semantica de cache no cambia.
let _cacheLocalAbierta = null;
function abrirCacheLocal() {
  if (!_cacheLocalAbierta) _cacheLocalAbierta = caches.open(CACHE_LOCAL).catch((e) => { _cacheLocalAbierta = null; throw e; });
  return _cacheLocalAbierta;
}
function esDeMiCanal(nombre) {
  if (!nombre.startsWith("f123-shell-")) return false;
  const m = /-(next|previo)$/.exec(nombre);
  return CANAL ? !!(m && "-" + m[1] === CANAL) : !m;
}

// Aviso push a todas las pestañas abiertas (controladas o no) de que este SW
// tomo control con un CACHE nuevo. Complementa al "que-shell" (que es la
// pagina preguntando activamente) — este se dispara solo, sin que nadie
// pregunte, apenas termina "activate".
function broadcastActualizacion() {
  try {
    self.clients.matchAll({ includeUncontrolled: true }).then((lista) => {
      lista.forEach((cliente) => {
        try { cliente.postMessage({ tipo: "shell-actualizado", shell: CACHE, cacheGeneration: CACHE_GENERACION }); } catch (_) {}
      });
    }).catch(() => {});
  } catch (_) {}
}

self.addEventListener("install", (evento) => {
  // C167 Safari P0: during WebKit install, serialize CacheStorage writes AND
  // SHA-256 ArrayBuffer checks; desktop retains existing bounded parallelism.
  const iosMemoryGuard = /iPhone|iPad|iPod/i.test(String(
    (self.navigator && self.navigator.userAgent) || ""));
  // C176: preserve prior offline shell if an ESSENTIAL asset still fails SRI.
  // Optional resources remain best-effort, never erase old offline caches.
  const sriEssentialFailures = new Set();
  const exigeManifest = SHELL.includes("./version-manifest.json");
  const sriEssential = (rel) =>
    ["./index.html","./dashboard.html","./aislamiento.js","./estado-ab.min.js","./estado-idb.min.js",
      "./mock-backend.min.js","./auth-ui.min.js","./peer-sync.min.js","./sync-yjs.min.js",
      "./core/commission-history.js"].includes(rel) ||
    /^\.\/(?:app-|dashboard-).*\.min\.(?:js|css)$/.test(rel);
  // PRECACHE RESILIENTE (JFC 2026-07-22) — NO volver a cache.addAll(SHELL).
  // addAll es ATÓMICO: si UN archivo del SHELL falla (renombrado, 404, o un
  // timeout de red en el móvil durante la instalación), TODO el precache se
  // aborta y el dispositivo queda SIN shell offline. (El .catch de antes solo
  // evitaba que install rechazara, pero igual no cacheaba NADA.) Con cache.add
  // por archivo + allSettled, un archivo malo solo se pierde a sí mismo y el
  // resto queda cacheado: la app sigue abriendo offline en teléfonos/tablets.
  try {
    evento.waitUntil(
      caches.open(CACHE_LOCAL).then((cache) => {
        // C165 Safari P0: the previous map() started all 134 cache.add() calls
        // simultaneously while the page also loaded its JS. Cap in-flight
        // requests to three; preserve per-file failures and essential gate.
        const resultados = new Array(SHELL.length);
        let siguiente = 0;
        const precargarUno = async () => {
          while (siguiente < SHELL.length) {
            const idx = siguiente++, u = SHELL[idx];
            try {
              await cache.add(new Request(u, { cache: "reload" }));
              resultados[idx] = { status: "fulfilled" };
            } catch (e) {
              try { console.warn("[SW] no se pudo precachear", u, e && e.message); } catch (_) {}
              resultados[idx] = { status: "rejected", reason: e };
            }
          }
        };
        const corredores = [];
        for (let i = 0; i < (iosMemoryGuard ? 1 : 3) && i < SHELL.length; i++) corredores.push(precargarUno());
        return Promise.all(corredores).then(() => resultados);
      }).then((resultados) => {
        const esenciales = new Set(["./index.html", "./dashboard.html", "./aislamiento.js", "./estado-ab.min.js", "./estado-idb.min.js", "./mock-backend.min.js", "./auth-ui.min.js", "./peer-sync.min.js", "./sync-yjs.min.js", "./version-manifest.json"]);
        SHELL.filter(u => /^\.\/(?:app-|dashboard-).*\.min\.(?:js|css)$/.test(u)).forEach(u => esenciales.add(u));
        if (resultados.some((r, i) => esenciales.has(SHELL[i]) && r.status === "rejected")) throw new Error("Precarga de arranque incompleta; preservar shell anterior");
      }).then(() => {
        /* VERIFICACIÓN SRI-STYLE (JFC 2026-08-28, sistema de integridad de
           versión). Tras precachear, se lee version-manifest.json (ya en la
           cache) y se borra de la cache cualquier archivo del shell cuyo
           SHA-256 no cuadre con el manifest. Así una copia corrupta o a medias
           nunca se sirve: la próxima carga la re-pide a la red. Silencioso y
           por archivo (no aborta el precache). */
        try {
          return caches.open(CACHE_LOCAL).then((cache) => cache.match("./version-manifest.json").then((res) => {
            if (!res || (exigeManifest && !res.ok)) {
              if (exigeManifest) throw new Error("Manifiesto de arranque ausente o ilegible");
              return;
            }
            return res.json().then((man) => {
              if (!man || !man.files || typeof man.files !== "object" || Array.isArray(man.files) || (exigeManifest && man.shell !== CACHE)) {
                if (exigeManifest) throw new Error("Manifiesto de arranque incompatible");
                return;
              }
              if (exigeManifest) {
                for (const rel of SHELL.filter(sriEssential)) {
                  if (!/^sha256-[0-9a-f]{64}$/.test(man.files[rel])) sriEssentialFailures.add(rel);
                }
              }
              const readBytes = (resp) => (typeof resp.arrayBuffer === "function"
                ? resp.arrayBuffer()
                : resp.text().then((txt) => new TextEncoder().encode(txt)));
              const digestHex = (buf) => crypto.subtle.digest("SHA-256", buf).then((out) =>
                Array.from(new Uint8Array(out)).map((b) => b.toString(16).padStart(2, "0")).join("")
              );
              const verificarRel = (rel) => {
                const esperado = man.files[rel];
                if (typeof esperado !== "string" || esperado.indexOf("sha256-") !== 0) return Promise.resolve();
                return cache.match(rel).then((r) => {
                  if (!r) {
                    if (sriEssential(rel)) sriEssentialFailures.add(rel);
                    return;
                  }
                  return readBytes(r).then(digestHex).then((hex) => {
                    if (("sha256-" + hex) === esperado) return;
                    return fetch(new Request(rel, { cache: "reload" })).then((fresca) => {
                      if (!fresca || !fresca.ok) {
                        if (sriEssential(rel)) sriEssentialFailures.add(rel);
                        return;
                      }
                      return readBytes(fresca.clone()).then(digestHex).then((fhex) => {
                        if (("sha256-" + fhex) === esperado) {
                          return cache.put(rel, fresca);
                        }
                        if (sriEssential(rel)) sriEssentialFailures.add(rel);
                        try { console.warn("[SW] manifest posiblemente desincronizado en", rel, "— se conserva la copia servida (fail-open, no se borra)"); } catch (_) {}
                      });
                    }).catch(() => {
                      if (sriEssential(rel)) sriEssentialFailures.add(rel);
                      /* Sin red: conservar la copia antigua, no activar shell parcial. */
                    });
                  });
                }).catch(() => {
                  if (sriEssential(rel)) sriEssentialFailures.add(rel);
                });
              };
              const pendientes = Object.keys(man.files);
              let cursor = 0;
              const correrLote = () => {
                if (cursor >= pendientes.length) return Promise.resolve();
                const idx = cursor++;
                return verificarRel(pendientes[idx]).then(correrLote, correrLote);
              };
              const workers = [];
              for (let w = 0; w < (iosMemoryGuard ? 1 : 4) && w < pendientes.length; w++) workers.push(correrLote());
              return Promise.allSettled(workers).catch(() => {});
            });
          })).catch((e) => { if (exigeManifest) throw e; });
        } catch (e) { if (exigeManifest) throw e; }
      }).then(() => {
        if (sriEssentialFailures.size) throw new Error(
          "Integridad esencial inválida; preservar shell anterior: "+
            Array.from(sriEssentialFailures).join(","));
        // Capture the existing windows while the old controller is still active.
        // Chromium may notify controllerchange before activate has finished.
        return caches.keys().then(nombres => prepararShellPorDocumento(nombres, false)).then(() => self.skipWaiting());
      }).catch((e) => { try { console.warn("[SW] precache incompleto:", e && e.message); } catch (_) {} throw e; })
    );
  } catch (e) {
    // Blindaje 2026-08-25: si algo revienta ANTES de poder extender el
    // evento (p.ej. caches.open no disponible), igual dejamos que install
    // termine sin precache en vez de quedar colgado o rechazado a medias.
    try { console.warn("[SW] install fallo por completo, sigue sin precache:", e && e.message); } catch (_) {}
  }
});

self.addEventListener("activate", (evento) => {
  try {
    evento.waitUntil(
      caches.keys()
        .then(prepararShellPorDocumento)
        .then(() => broadcastActualizacion())
        // C179: persist document affinity before claiming clients; only retire unused shells.
        .then(() => self.clients.claim())
        .catch((e) => { try { console.warn("[SW] activate con errores:", e && e.message); } catch (_) {} })
    );
  } catch (e) {
    try { console.warn("[SW] activate fallo por completo:", e && e.message); } catch (_) {}
  }
});

// A document outlives its controller. Persist affinity in CacheStorage, not SW RAM:
// Safari may terminate/restart the worker between two requests from that document.
function cacheDeAfinidad() { return "f123-shell-client-pins" + CANAL; }
function claveDeDocumento(id) {
  return new URL("./__f123_client_shell__/" + encodeURIComponent(id), self.registration.scope).href;
}
// No in-memory Map memoization: cross-worker writes or reloads must never read stale pins.
async function leerShellDeDocumento(id) {
  if (!id) return null;
  const r = await (await caches.open(cacheDeAfinidad())).match(claveDeDocumento(id));
  if (!r) return null;
  const nombre = await r.text();
  return nombre === "?" || esDeMiCanal(nombre) && /^f123-shell-v[0-9]+(?:-|$)/.test(nombre) ? nombre : "?";
}
async function fijarShellDeDocumento(id, nombre) {
  if (!id) return;
  await (await caches.open(cacheDeAfinidad())).put(claveDeDocumento(id), new Response(nombre));
}
const CABECERAS_SEGURIDAD = [
  "content-type",
  "content-security-policy",
  "content-security-policy-report-only",
  "x-content-type-options",
  "content-encoding",
  "cross-origin-opener-policy",
  "cross-origin-embedder-policy",
  "cross-origin-resource-policy",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy",
  "service-worker-allowed",
  "access-control-allow-origin"
];
function firmaSeguridad(res) {
  return JSON.stringify([
    res.status,
    CABECERAS_SEGURIDAD.map((h) => [h, res.headers ? (res.headers.get(h) || "") : ""])
  ]);
}
function shellPublicoDeCache(cacheName) {
  return String(cacheName || "").replace(/-(?:next|previo)$/, "").replace(/-golden[0-9]+$/, "");
}
async function verificarEquivalenciaGeneraciones(generaciones, request, rel) {
  const copias = await Promise.all(generaciones.map((cacheName) =>
    caches.match(request, { cacheName, ignoreSearch: true })));
  if (copias.some((c) => !c || !c.ok)) return null;
  const firmaBase = firmaSeguridad(copias[0]);
  if (!copias.every((c) => firmaSeguridad(c) === firmaBase)) return null;
  const buffers = await Promise.all(copias.map((c) => c.clone().arrayBuffer()));
  const primero = new Uint8Array(buffers[0]);
  if (!buffers.every((b) => b.byteLength === primero.byteLength && new Uint8Array(b).every((v, i) => v === primero[i]))) {
    return null;
  }
  const digest = await crypto.subtle.digest("SHA-256", buffers[0]);
  const actual = "sha256-" + Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  const manifiestos = await Promise.all(generaciones.map(async (cacheName) => {
    const mRes = await caches.match("./version-manifest.json", { cacheName });
    if (!mRes || !mRes.ok) return false;
    const man = await mRes.json().catch(() => null);
    if (!man || typeof man.shell !== "string" || !man.files) return false;
    if (man.shell !== shellPublicoDeCache(cacheName)) return false;
    return man.files[rel] === actual;
  }));
  return manifiestos.every(Boolean) ? copias[0] : null;
}
function clienteDeMiCanal(cliente) {
  try {
    const url = new URL(cliente.url), scope = new URL(self.registration.scope);
    if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return false;
    return !/^(next|previo)\//.test(url.pathname.slice(scope.pathname.length));
  } catch (_) { return false; }
}
async function prepararShellPorDocumento(nombres, retirar = true) {
  const anteriores = nombres.filter(n => esDeMiCanal(n) && /^f123-shell-v[0-9]+(?:-|$)/.test(n) && n !== CACHE_LOCAL);
  const clientes = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).filter(clienteDeMiCanal);
  const conservar = new Set();
  for (const cliente of clientes) {
    let nombre = await leerShellDeDocumento(cliente.id);
    if (nombre === null) {
      // Upgrade from a legacy SW: a sole prior shell is the only available witness.
      nombre = anteriores.length === 1 ? anteriores[0] : anteriores.length ? "?" : CACHE_LOCAL;
      await fijarShellDeDocumento(cliente.id, nombre);
    }
    if (nombre === "?") anteriores.forEach(n => conservar.add(n));
    else conservar.add(nombre);
  }
  // Installation must not delete caches still used by the previous active worker.
  if (!retirar) return;
  // Prune dead document pins without touching the business stores or other channels.
  if (nombres.includes(cacheDeAfinidad())) {
    const meta = await caches.open(cacheDeAfinidad());
    const vivos = new Set(clientes.map(c => claveDeDocumento(c.id)));
    for (const k of await meta.keys()) if (!vivos.has(k.url)) await meta.delete(k);
  }
  await Promise.all(anteriores.filter(n => !conservar.has(n)).map(n => caches.delete(n)));
}

self.addEventListener("fetch", (evento) => {
  try {
    const url = new URL(evento.request.url);
    // Nunca /api/*: siempre red (datos en vivo, nunca caché vieja).
    if (url.pathname.startsWith("/api/")) return;
    // Nunca version.json: el aviso de update (Fase 2) exige versión fresca.
    if (url.pathname.endsWith("/version.json") || url.pathname.endsWith("version.json")) return;
    if (evento.request.method !== "GET") return;
    if (!HOSTS_PERMITIDOS.includes(url.origin)) return;

    // P0 emergency: never run the retired automatic stock adjustment from
    // any previously installed cache, including when the device is offline.
    // This safety override never reads or modifies the business notebook.
    if (url.pathname.endsWith("/owner-approved-inventory-repair.js")) {
      evento.respondWith(Promise.resolve(new Response("// automatic stock repair retired\n", {
        status: 200,
        headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store" }
      })));
      return;
    }

    // Estrategia (corregida 2026-07-07, JFC reporto Ayuda vieja tras deploy):
    //   - Mismo origen (shell de la app): NETWORK-FIRST — con conexion siempre
    //     se sirve lo ultimo publicado en Pages y se refresca la copia; la
    //     cache solo responde cuando NO hay red. Asi un deploy se ve en la
    //     primera recarga, no en la segunda.
    //   - Fuentes de Google: CACHE-FIRST — son inmutables por URL versionada,
    //     no hay razon para pedirlas de nuevo. Llegan como respuestas "opaque"
    //     (ok=false), por eso se aceptan tambien.
    const esMismoOrigen = url.origin === self.location.origin;
    // P0 v835: Cloudflare Workers assets answer /index.html and /dashboard.html with 307
    // (-> / and /dashboard). A cached or fetched Response with redirected:true is REJECTED
    // by the browser for a navigation (blank dashboard, also offline). Serve a clean copy
    // with the same bytes, status and headers (standard Workbox "cleanRedirect").
    const limpiarRedireccion = (res) => (res && res.redirected)
      ? res.arrayBuffer().then((b) => new Response(b, { status: res.status, statusText: res.statusText, headers: res.headers }))
      : Promise.resolve(res);
    const guardar = (res) => {
      if (res && (res.ok || res.type === "opaque")) {
        const copia = res.clone();
        caches.open(CACHE_LOCAL).then((cache) => cache.put(evento.request, copia)).catch(() => {});
      }
      return res;
    };

    // Blindaje 2026-08-25: respuesta de ultimo recurso. En la v87, si no
    // habia nada en cache y la request no era de navegacion, el fallback
    // devolvia `undefined` a respondWith() -> el navegador lo mostraba como
    // "network error" en vez de manejarlo. Ahora SIEMPRE hay una Response
    // real, aunque sea un 503.
    const respuestaOffline = () => new Response("Sin conexion y sin copia en cache.", {
      status: 503,
      statusText: "Offline",
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });

    if (esMismoOrigen) {
      // C210 Safari: navigations MUST revalidate HTML from network when online.
      // Cache-first HTML trapped v0.8.90 forever, while version.json showed v0.8.92.
      // Offline navigation still falls back to the certified cached index below.
      const esArchivoDelShell = evento.request.mode !== "navigate" && !url.search && SHELL.some((u) =>
        new URL(u, (self.registration && self.registration.scope) || self.location.href).pathname === url.pathname);
      // A pre-takeover document must never receive executable bytes from a different release.
      const scope = new URL(self.registration.scope);
      const enScope = url.pathname.startsWith(scope.pathname) &&
        !/^(next|previo)\//.test(url.pathname.slice(scope.pathname.length));
      const recursoVersionado = enScope && (esArchivoDelShell ||
        /\.(?:m?js|css|wasm)$/i.test(url.pathname) ||
        SHELL.some(u => new URL(u, scope).pathname === url.pathname));
      if (evento.request.mode !== "navigate" && recursoVersionado) {
        evento.respondWith((async () => {
          const rel = "./" + url.pathname.slice(scope.pathname.length);
          const nombre = evento.clientId ? await leerShellDeDocumento(evento.clientId) : null;
          if (nombre && nombre !== CACHE_LOCAL) {
            if (nombre === "?") return respuestaOffline();
            // Ignore query only for the static release resources; never fetch a
            // missing old script from today's deployment or search a different cache.
            const anterior = await caches.match(evento.request, { cacheName: nombre, ignoreSearch: true });
            return anterior ? limpiarRedireccion(anterior) : respuestaOffline();
          }
          if (nombre === null) {
            // An unpinned request (including missing clientId for workers/preloads) during a
            // mixed-release transition is served only if all active generations prove equal
            // bytes, equal security headers, and authentic matching version-manifest.json SRI.
            const anteriores = (await caches.keys()).filter(n => esDeMiCanal(n) &&
              /^f123-shell-v[0-9]+(?:-|$)/.test(n) && n !== CACHE_LOCAL);
            if (anteriores.length) {
              const equivalente = await verificarEquivalenciaGeneraciones([CACHE_LOCAL, ...anteriores], evento.request, rel);
              return equivalente ? limpiarRedireccion(equivalente) : respuestaOffline();
            }
          }
          const local = await abrirCacheLocal().then(c => c.match(evento.request, { ignoreSearch: true })).catch(() => null);
          if (local) return limpiarRedireccion(local);
          // Cache miss: an executable from a newer deployment is not a repair.
          const manifest = await caches.match("./version-manifest.json", { cacheName: CACHE_LOCAL });
          const man = manifest && await manifest.json();
          const esperado = man && man.shell === CACHE && man.files && man.files[rel];
          if (typeof esperado !== "string" || !esperado.startsWith("sha256-")) return respuestaOffline();
          const fresca = await fetch(evento.request, { cache: "no-cache" });
          if (!fresca || !fresca.ok) return respuestaOffline();
          const hash = await crypto.subtle.digest("SHA-256", await fresca.clone().arrayBuffer());
          const actual = "sha256-" + Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,"0")).join("");
          return actual === esperado ? limpiarRedireccion(guardar(fresca)) : respuestaOffline();
        })().catch(() => respuestaOffline()));
        return;
      }
      // Network-revalidate navigations, but do not bind new HTML to an older
      // controller's asset cache. Prefer the installed entry if bytes differ.
      if (evento.request.mode === "navigate" && enScope) {
        const rel = url.pathname.slice(scope.pathname.length);
        const entrada = rel === "" ? "./index.html" : rel === "dashboard" ? "./dashboard.html" : "./" + rel;
        if (SHELL.includes(entrada) && /\.html$/.test(entrada)) {
          evento.respondWith((async () => {
            const cache = await abrirCacheLocal();
            const local = await cache.match(entrada);
            let timer;
            const abort = new AbortController();
            const fresca = await Promise.race([
              (async () => {
                try {
                  const r = await fetch(evento.request, { cache: "no-cache", signal: abort.signal });
                  if (!local || !r || !r.ok) return null;
                  const [a,b] = await Promise.all([local.clone().arrayBuffer(), r.clone().arrayBuffer()]);
                  const [ha,hb] = await Promise.all([crypto.subtle.digest("SHA-256",a),crypto.subtle.digest("SHA-256",b)]);
                  return new Uint8Array(ha).every((v,i)=>v===new Uint8Array(hb)[i]) ? r : null;
                } catch (_) { return null; }
              })(),
              new Promise(resolve => { timer = setTimeout(() => { abort.abort(); resolve(null); }, 3000); })
            ]).finally(() => clearTimeout(timer));
            if (fresca) {
              await fijarShellDeDocumento(evento.resultingClientId, CACHE_LOCAL);
              return limpiarRedireccion(fresca);
            }
            if (local) {
              await fijarShellDeDocumento(evento.resultingClientId, CACHE_LOCAL);
              return limpiarRedireccion(local);
            }
            // No certified cached entry: do not attach arbitrary network HTML
            // to this release's executable assets. Standalone recovery remains outside SHELL.
            return respuestaOffline();
          })().catch(() => respuestaOffline()));
          return;
        }
      }
      if (esArchivoDelShell) {
        // This cache belongs to the active release. Its installed bytes can serve
        // locally; version.json and the SW updater still discover new releases.
        // v514 (fallo 4 de Codex): si la cache local falla, se sigue a la red; antes saltaba
        // directo a respuestaOffline() aunque hubiera internet.
        evento.respondWith(abrirCacheLocal().then((cache) => cache.match(evento.request)).catch(() => null)
          .then((local) => local || fetch(evento.request, { cache: "no-cache" }).then(guardar))
          .then(limpiarRedireccion)
          .catch(() => respuestaOffline()));
        return;
      }
      // cache:"no-cache" fuerza revalidacion con el servidor (GitHub Pages manda
      // max-age=600; sin esto, el navegador puede responder con su cache HTTP
      // hasta 10 min y el deploy "no sale" aunque el SW pida red).
      evento.respondWith(
        fetch(evento.request, { cache: "no-cache" }).then(guardar).then(limpiarRedireccion).catch(() =>
          // FIX 2026-07-07: sin red, una URL con query (?desde=whatsapp) no
          // coincidia con el cache y la app no abria. Toda navegacion cae al
          // index cacheado como ultima red de seguridad.
          caches.match(evento.request).then((c) => {
            if (c) return limpiarRedireccion(c);
            if (evento.request.mode === "navigate") {
              return caches.match("./index.html").then((idx) => idx ? limpiarRedireccion(idx) : respuestaOffline());
            }
            return respuestaOffline();
          })
        ).catch(() => respuestaOffline())
      );
    } else {
      evento.respondWith(
        caches.match(evento.request)
          .then((cacheada) => cacheada || fetch(evento.request).then(guardar))
          .catch(() => respuestaOffline())
      );
    }
  } catch (e) {
    // Blindaje 2026-08-25: si algo revienta antes de llegar a respondWith,
    // no interceptamos nada — se deja pasar a la red normal del navegador
    // en vez de romper la request.
    try { console.warn("[SW] fetch handler fallo, dejando pasar a la red:", e && e.message); } catch (_) {}
    return;
  }
});

/* A4 — AUTODIAGNOSTICO DE VERSION (JFC 2026-08-19).
   El service worker es el unico que sabe DE VERDAD que shell esta sirviendo.
   La pagina se lo pregunta y lo compara con el shell que declara version.json
   (que nunca se cachea, ver el fetch de arriba). Si no coinciden, el
   dispositivo quedo con media version vieja —el bug que rompio Avanzado en el
   iPhone de JFC— y se le ofrece recargar en vez de dejarlo roto en silencio.
   2026-08-25: se agrega "skip-waiting" para que la pagina pueda forzar la
   activacion inmediata de un SW nuevo (patron estandar de un boton
   "Actualizar ahora" en el aviso de version). */
self.addEventListener("message", (ev) => {
  try {
    if (!ev.data) return;
    if (ev.data.tipo === "que-shell") {
      const destino = (ev.ports && ev.ports[0]) || ev.source;
      if (destino && destino.postMessage) destino.postMessage({ tipo: "shell-actual", shell: CACHE, cacheGeneration: CACHE_GENERACION });
      return;
    }
    if (ev.data.tipo === "skip-waiting" || ev.data.type === "SKIP_WAITING") {
      self.skipWaiting();
    }
  } catch (_) {}
});
