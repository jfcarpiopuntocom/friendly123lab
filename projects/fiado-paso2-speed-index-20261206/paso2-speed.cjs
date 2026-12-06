'use strict';

const assert = require('node:assert/strict');

function replaceOnce(src, from, to, label) {
  const parts = src.split(from);
  assert.equal(parts.length, 2, 'Anchor drift in ' + label + ': ' + from.slice(0, 100));
  return parts[0] + to + parts[1];
}

function transformCarteraSpeed(src) {
  let out = src;

  const startMarker = '  /* Funcion PURA (sin storage): todos = hechos; ventas = ventas actuales o null (=> montos guardados). */\n  function calcularSaldo(todos, clienteId, ventas) {';
  const endMarker = '    return { saldo: +(centavos / 100).toFixed(2), movimientos: movimientos,\n      conflictosAplicacion: movimientos.conflictosAplicacion || 0,\n      conflictosIdentidadExperimental: ambiguous,\n      aliasesAbonoExperimental: aliases, aliasesCargoExperimental: saleAliases,\n      aplicacionesAceptadas: movimientos.aplicacionesAceptadas || [] };\n  }';

  const iStart = out.indexOf(startMarker);
  const iEnd = out.indexOf(endMarker, iStart);
  assert.ok(iStart > 0 && iEnd > iStart, 'calcularSaldo bounds not found in cartera.js');

  const indexedImpl = `  /* LedgerSnapshotIndex: single-pass O(F log F + S) snapshot cache keyed by (todos, ventas)
     references + lengths so batch projections (e.g. 200 clients) sort todos ONCE and build the
     sales restoration DAG ONCE while preserving 100% cent-for-cent parity with single-client calls. */
  var _EMPTY_VENTAS_KEY = Object.freeze([]);
  var _snapshotCache = typeof WeakMap === "function" ? new WeakMap() : null;
  var _snapshotStats = { builds: 0, hits: 0, sorts: 0, dagBuilds: 0 };

  function _obtenerIndiceSnapshot(todos, ventas) {
    var vKey = Array.isArray(ventas) ? ventas : _EMPTY_VENTAS_KEY;
    var tLen = Array.isArray(todos) ? todos.length : 0;
    var vLen = Array.isArray(ventas) ? ventas.length : -1;
    var tLastId = tLen > 0 && todos[tLen - 1] ? String(todos[tLen - 1].id || "") : "";
    if (_snapshotCache && Array.isArray(todos)) {
      var byVentas = _snapshotCache.get(todos);
      if (byVentas) {
        var cached = byVentas.get(vKey);
        if (cached && cached.tLen === tLen && cached.vLen === vLen && cached.tLastId === tLastId) {
          _snapshotStats.hits++;
          return cached;
        }
      }
    }
    _snapshotStats.builds++;
    _snapshotStats.sorts++;
    var sorted = (todos || []).slice().sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); });
    var opGroups = new Map();
    var opKeysByClient = new Map();
    var cargosYAbonosByClient = new Map();
    var aplicacionesByClient = new Map();
    var vinculosFactsByClient = new Map();
    var recibidasGlobal = Object.create(null);

    for (var i = 0; i < sorted.length; i++) {
      var h = sorted[i];
      if (!h) continue;
      var d = _d(h);
      var cid = String(d.clienteId || "");
      if (h.tipo === TIPOS.abono || h.tipo === TIPOS.cargo) {
        if (cid) {
          var arr = cargosYAbonosByClient.get(cid);
          if (!arr) { arr = []; cargosYAbonosByClient.set(cid, arr); }
          arr.push(h);
        }
        if (d.opId) {
          var opk = String(d.opId);
          var g = opGroups.get(opk);
          if (!g) { g = []; opGroups.set(opk, g); }
          g.push(h);
          if (cid) {
            var ckSet = opKeysByClient.get(cid);
            if (!ckSet) { ckSet = new Set(); opKeysByClient.set(cid, ckSet); }
            ckSet.add(opk);
          }
        }
        if (h.tipo === TIPOS.cargo && d.ventaId) {
          recibidasGlobal[String(d.ventaId)] = true;
        }
      } else if (h.tipo === APLICACION) {
        if (cid) {
          var appArr = aplicacionesByClient.get(cid);
          if (!appArr) { appArr = []; aplicacionesByClient.set(cid, appArr); }
          appArr.push(h);
        }
      } else if (h.tipo === VINCULO) {
        if (cid) {
          var vArr = vinculosFactsByClient.get(cid);
          if (!vArr) { vArr = []; vinculosFactsByClient.set(cid, vArr); }
          vArr.push(h);
        }
      }
    }

    _snapshotStats.dagBuilds++;
    var porId = Object.create(null), restauradaDe = Object.create(null), restorationBranches = new Map();
    var saleRows = new Map(), rejectedSaleIds = new Set();
    var ambiguousByClient = new Map();
    var ventasByClient = new Map();
    function _incAmb(c) { if (c) ambiguousByClient.set(c, (ambiguousByClient.get(c) || 0) + 1); }
    function owner(v) { return String(v && v.clienteId || ""); }
    function relevant(v) {
      return JSON.stringify([owner(v), String(v.restauracionDe || ""), !!v.anulada, !!v.devuelta,
        Number(v.precioUnit) || 0, Number(v.cantidad) || 0, v.info && v.info.formaPago || "", !!(v.info && v.info.fiadoAtomico === true),
        Number(new Date(v.fecha).getTime()) || 0]);
    }
    if (Array.isArray(ventas)) {
      for (var vi = 0; vi < ventas.length; vi++) {
        var v = ventas[vi];
        if (!v || !v.id) continue;
        var sid = String(v.id), sl = saleRows.get(sid);
        if (!sl) { sl = []; saleRows.set(sid, sl); }
        sl.push(v);
      }
      saleRows.forEach(function (list, id) {
        var baseRel = relevant(list[0]);
        if (list.some(function (v) { return relevant(v) !== baseRel; })) {
          rejectedSaleIds.add(id);
          var seenOwners = new Set();
          list.forEach(function (v) { var o = owner(v); if (o && !seenOwners.has(o)) { seenOwners.add(o); _incAmb(o); } });
          return;
        }
        porId[id] = list[0];
        var ow = owner(list[0]);
        if (ow) {
          var vc = ventasByClient.get(ow);
          if (!vc) { vc = []; ventasByClient.set(ow, vc); }
          vc.push(list[0]);
        }
      });
      var porIdKeys = Object.keys(porId);
      for (var pi = 0; pi < porIdKeys.length; pi++) {
        var id = porIdKeys[pi], vp = porId[id], parent = String(vp.restauracionDe || "");
        if (!parent) continue;
        var root = porId[parent];
        if (rejectedSaleIds.has(parent) || (root && owner(root) && owner(vp) && owner(root) !== owner(vp))) {
          var o1 = owner(vp), o2 = owner(root);
          if (o1) _incAmb(o1);
          if (o2 && o2 !== o1) _incAmb(o2);
          continue;
        }
        var bl = restorationBranches.get(parent);
        if (!bl) { bl = []; restorationBranches.set(parent, bl); }
        bl.push(vp);
      }
      var remaining = new Map(), liveCount = new Map(), parents = new Map(), ready = [];
      for (var ki = 0; ki < porIdKeys.length; ki++) {
        var kid = porIdKeys[ki];
        var deg = (restorationBranches.get(kid) || []).length;
        remaining.set(kid, deg);
        liveCount.set(kid, porId[kid].anulada ? 0 : 1);
        if (!deg) ready.push(kid);
      }
      restorationBranches.forEach(function (list, parent) {
        for (var li = 0; li < list.length; li++) parents.set(String(list[li].id), parent);
      });
      for (var ri = 0; ri < ready.length; ri++) {
        var child = ready[ri], par = parents.get(child);
        if (!remaining.has(par)) continue;
        liveCount.set(par, Math.min(2, liveCount.get(par) + liveCount.get(child)));
        var left = remaining.get(par) - 1;
        remaining.set(par, left);
        if (!left) ready.push(par);
      }
      restorationBranches.forEach(function (list, parent) {
        var unknown = list.some(function (v) { return remaining.get(String(v.id)) !== 0; });
        var viable = list.filter(function (v) { return liveCount.get(String(v.id)) > 0; });
        if (!unknown && viable.length === 1) { restauradaDe[parent] = viable[0]; return; }
        if (!unknown && !viable.length) { if (list.length === 1) restauradaDe[parent] = list[0]; return; }
        var root = porId[parent], seenO = new Set();
        if (owner(root)) { seenO.add(owner(root)); _incAmb(owner(root)); }
        list.forEach(function (v) { var o = owner(v); if (o && !seenO.has(o)) { seenO.add(o); _incAmb(o); } });
      });
      var done = new Set();
      for (var ci = 0; ci < porIdKeys.length; ci++) {
        var cid0 = porIdKeys[ci];
        var path = [], seen = new Map(), next = cid0;
        while (next && !done.has(next) && porId[next] && restauradaDe[next]) {
          if (seen.has(next)) {
            var cycle = path.slice(seen.get(next)), seenCO = new Set();
            cycle.forEach(function (k) {
              var o = owner(porId[k]);
              if (o && !seenCO.has(o)) { seenCO.add(o); _incAmb(o); }
              delete restauradaDe[k];
            });
            break;
          }
          seen.set(next, path.length); path.push(next); next = String(restauradaDe[next].id);
        }
        for (var xi = 0; xi < path.length; xi++) done.add(path[xi]);
      }
    }

    var recibidasEfectivasGlobal = Object.create(null);
    if (Array.isArray(ventas)) {
      var recKeys = Object.keys(recibidasGlobal);
      for (var rki = 0; rki < recKeys.length; rki++) {
        var rid = recKeys[rki], rv = porId[rid];
        var ref = rv ? _ventaEfectiva(rv, restauradaDe, {}) : null;
        recibidasEfectivasGlobal[String(ref && ref.id || rid)] = true;
      }
    }

    var index = {
      tLen: tLen, vLen: vLen, tLastId: tLastId,
      opGroups: opGroups, opKeysByClient: opKeysByClient,
      cargosYAbonosByClient: cargosYAbonosByClient,
      aplicacionesByClient: aplicacionesByClient,
      vinculosFactsByClient: vinculosFactsByClient,
      porId: porId, restauradaDe: restauradaDe,
      ambiguousByClient: ambiguousByClient,
      ventasByClient: ventasByClient,
      recibidasEfectivasGlobal: recibidasEfectivasGlobal
    };
    if (_snapshotCache && Array.isArray(todos)) {
      var mapV = _snapshotCache.get(todos);
      if (!mapV) { mapV = new WeakMap(); _snapshotCache.set(todos, mapV); }
      mapV.set(vKey, index);
    }
    return index;
  }

  /* Funcion PURA (sin storage): todos = hechos; ventas = ventas actuales o null (=> montos guardados). */
  function calcularSaldo(todos, clienteId, ventas) {
    var cidStr = String(clienteId);
    var idx = _obtenerIndiceSnapshot(todos, ventas);
    var aliases = new Map(), ambiguous = idx.ambiguousByClient.get(cidStr) || 0;
    var hasAliasFecha = typeof _rangoFechaHecho === "function";
    var aliasFechaRango = hasAliasFecha ? new Map() : null;
    var clientOpKeys = idx.opKeysByClient.get(cidStr);
    if (clientOpKeys) {
      clientOpKeys.forEach(function (opk) {
        var g = idx.opGroups.get(opk);
        if (!g || !g.length) return;
        function fingerprint(h) { var d = _d(h); return JSON.stringify([h.tipo, String(d.clienteId), Number(d.monto), d.motivo || "", String(d.ventaId || "")]); }
        var fp0 = fingerprint(g[0]);
        if (g.some(function (h) { return fingerprint(h) !== fp0; })) { ambiguous++; return; }
        if (g[0].tipo === TIPOS.abono) {
          for (var gi = 1; gi < g.length; gi++) aliases.set(String(g[gi].id), String(g[0].id));
          if (hasAliasFecha && g.length > 1) {
            var minT = Infinity, maxT = -Infinity;
            for (var fi = 0; fi < g.length; fi++) {
              var rg = _rangoFechaHecho(g[fi]);
              if (rg[0] < minT) minT = rg[0];
              if (rg[1] > maxT) maxT = rg[1];
            }
            if (minT !== maxT) aliasFechaRango.set(String(g[0].id), [minT, maxT]);
          }
        }
      });
    }

    var rawClientFacts = idx.cargosYAbonosByClient.get(cidStr) || [];
    var mios = _sinDuplicados(
      aliases.size ? rawClientFacts.filter(function (h) { return !aliases.has(String(h.id)); }) : rawClientFacts,
      "clienteId"
    );
    var rawVinculos = idx.vinculosFactsByClient.get(cidStr) || [];
    var vinculos = rawVinculos.length ? _vinculosManuales(rawVinculos, clienteId) : Object.create(null);
    var porId = idx.porId, restauradaDe = idx.restauradaDe;

    var saleGroups = new Map(), saleAliases = new Map(), suppressed = new Set();
    for (var mi = 0; mi < mios.length; mi++) {
      var mh = mios[mi], md = _d(mh), mv = porId[String(md.ventaId || "")];
      if (mh.tipo !== TIPOS.cargo || !mv || String(mv.clienteId || "") !== cidStr) continue;
      var effective = _ventaEfectiva(mv, restauradaDe, {});
      if (!effective || effective.anulada || effective.devuelta || !effective.info || effective.info.formaPago !== "fiado" ||
          String(effective.clienteId || "") !== cidStr) continue;
      var skey = String(effective.id), sg = saleGroups.get(skey);
      if (!sg) { sg = []; saleGroups.set(skey, sg); }
      sg.push(mh);
    }
    var manualEffective = new Set();
    for (var mj = 0; mj < mios.length; mj++) {
      var mhj = mios[mj], mdj = _d(mhj), midj = vinculos[String(mhj.id)], mvj = porId[midj];
      if (mhj.tipo !== TIPOS.cargo || mdj.ventaId || !midj || !mvj || String(mvj.clienteId || "") !== cidStr) continue;
      var effj = _ventaEfectiva(mvj, restauradaDe, {});
      if (effj && !effj.anulada && !effj.devuelta && effj.info && effj.info.formaPago === "fiado" && String(effj.clienteId || "") === cidStr) {
        manualEffective.add(String(effj.id));
      }
    }
    saleGroups.forEach(function (g, key) {
      if (manualEffective.has(key)) { ambiguous++; return; }
      if (g.length < 2) return;
      var cents = _centavos(_d(g[0]).monto);
      if (cents <= 0 || g.some(function (h) { return _centavos(_d(h).monto) !== cents; })) { ambiguous++; return; }
      g.sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); });
      var canonical = "venta:" + String(_d(g[0]).ventaId);
      g.forEach(function (h, i) { saleAliases.set("venta:" + String(_d(h).ventaId), canonical); if (i) suppressed.add(String(h.id)); });
    });
    if (suppressed.size) mios = mios.filter(function (h) { return !suppressed.has(String(h.id)); });

    var centavos = 0;
    var movimientos = mios.map(function (h) {
      var esCargo = h.tipo === TIPOS.cargo;
      var d = _d(h);
      var guardado = _centavos(d.monto);
      var aporta = guardado, ventaId = "", manual = false;
      if (esCargo) {
        var propio = d.ventaId ? String(d.ventaId) : "";
        var manualId = vinculos[String(h.id)] || "";
        ventaId = propio || manualId;
        manual = !propio && !!manualId;
        var v = ventas && ventaId ? porId[ventaId] : null;
        if (v && (String(v.clienteId || "") === cidStr || !v.clienteId)) {
          aporta = _centavosVenta(_ventaEfectiva(v, restauradaDe, {}));
        }
      }
      centavos += (esCargo ? -1 : 1) * aporta;
      var fechaMov = h.ts, rango = null;
      if (hasAliasFecha) {
        var rgFecha = _rangoFechaHecho(h);
        fechaMov = (h.ts != null && h.ts !== "") ? h.ts : (rgFecha[0] > 0 ? rgFecha[0] : h.ts);
        rango = aliasFechaRango.get(String(h.id)) || (rgFecha[0] !== rgFecha[1] ? rgFecha : null);
      }
      var mov = { id: h.id, tipo: esCargo ? "cargo" : "abono", monto: aporta / 100,
        motivo: d.motivo || "", quien: d.quien || "", fecha: fechaMov };
      if (!esCargo && rango) mov.fechaRango = rango;
      if (esCargo) { mov.montoOriginal = guardado / 100; mov.ventaId = ventaId; mov.vinculoManual = manual; }
      return mov;
    });

    if (Array.isArray(ventas)) {
      var recibidasEfectivas = Object.assign(Object.create(null), idx.recibidasEfectivasGlobal);
      for (var mk = 0; mk < mios.length; mk++) {
        var mhk = mios[mk];
        if (mhk.tipo !== TIPOS.cargo) continue;
        var midk = vinculos[String(mhk.id)];
        if (midk) {
          var vk = porId[midk];
          var effk = vk ? _ventaEfectiva(vk, restauradaDe, {}) : null;
          recibidasEfectivas[String(effk && effk.id || midk)] = true;
        }
      }
      var vistasEfectivas = Object.create(null);
      var clientSales = idx.ventasByClient.get(cidStr) || [];
      for (var si = 0; si < clientSales.length; si++) {
        var sv = clientSales[si];
        if (!sv || !sv.info || sv.info.fiadoAtomico !== true || sv.info.formaPago !== "fiado") continue;
        var efectiva = _ventaEfectiva(sv, restauradaDe, {});
        if (!efectiva || !efectiva.id) continue;
        var vigenteId = String(efectiva.id);
        if (vistasEfectivas[vigenteId] || recibidasEfectivas[vigenteId]) continue;
        vistasEfectivas[vigenteId] = true;
        var importe = _centavosVenta(efectiva);
        if (importe <= 0) continue;
        centavos -= importe;
        movimientos.push({
          id: "fiado-venta-" + vigenteId, tipo: "cargo", monto: importe / 100,
          montoOriginal: importe / 100, motivo: "Venta fiada",
          quien: "", fecha: Number(new Date(efectiva.fecha).getTime()) || 0,
          ventaId: vigenteId, vinculoManual: false, fiadoAtomico: true
        });
      }
    }
    movimientos.sort(function (a, b) { return (Number(a.fecha) || 0) - (Number(b.fecha) || 0); });

    var effectiveClaims = new Map();
    for (var ei = 0; ei < movimientos.length; ei++) {
      var em = movimientos[ei];
      if (em.tipo !== "cargo" || !em.ventaId) continue;
      var ev = porId[String(em.ventaId)];
      if (!ev || String(ev.clienteId || "") !== cidStr) continue;
      var ee = _ventaEfectiva(ev, restauradaDe, {});
      if (!ee || ee.anulada || ee.devuelta || !ee.info || ee.info.formaPago !== "fiado" || String(ee.clienteId || "") !== cidStr) continue;
      var eid = String(ee.id), elist = effectiveClaims.get(eid);
      if (!elist) { elist = []; effectiveClaims.set(eid, elist); }
      elist.push(em);
    }
    var clientSales2 = idx.ventasByClient.get(cidStr) || [];
    for (var s2 = 0; s2 < clientSales2.length; s2++) {
      var sv2 = clientSales2[s2];
      var se2 = _ventaEfectiva(sv2, restauradaDe, {});
      var claims = se2 && effectiveClaims.get(String(se2.id));
      if (claims && claims.length === 1 && !claims[0].vinculoManual) saleAliases.set("venta:" + String(sv2.id), claveCargo(claims[0]));
    }

    var clientApps = idx.aplicacionesByClient.get(cidStr) || [];
    if (aliases.size || saleAliases.size) {
      clientApps = clientApps.map(function (h) {
        var d = _d(h);
        var copy = Object.assign({}, d);
        var changed = false;
        if (aliases.size) {
          var canon = aliases.get(String(d.abonoId));
          if (canon) { copy.abonoId = canon; changed = true; }
        }
        if (saleAliases.size) {
          if (Array.isArray(d.partes)) {
            copy.partes = d.partes.map(function (p) {
              var remapped = saleAliases.get(String(p.cargoKey));
              return remapped ? Object.assign({}, p, { cargoKey: remapped }) : p;
            });
            changed = true;
          }
          if (d.cargoKey && saleAliases.has(String(d.cargoKey))) {
            copy.cargoKey = saleAliases.get(String(d.cargoKey));
            changed = true;
          }
        }
        return changed ? Object.assign({}, h, { datos: _anidado(h) ? Object.assign({}, h.datos, { payload: copy }) : copy }) : h;
      });
    }
    _marcarConsumos(movimientos, clientApps, clienteId);
    return { saldo: +(centavos / 100).toFixed(2), movimientos: movimientos,
      conflictosAplicacion: movimientos.conflictosAplicacion || 0,
      conflictosIdentidadExperimental: ambiguous,
      aliasesAbonoExperimental: aliases, aliasesCargoExperimental: saleAliases,
      aplicacionesAceptadas: movimientos.aplicacionesAceptadas || [] };
  }`;

  out = out.slice(0, iStart) + indexedImpl + out.slice(iEnd + endMarker.length);

  out = replaceOnce(
    out,
    '    alertaActiva: alertaActiva,',
    '    alertaActiva: alertaActiva,\n    _ventasActuales: _ventasActuales,\n    _snapshotStats: _snapshotStats,',
    'docs/cartera.js export _ventasActuales & _snapshotStats'
  );

  return out;
}

function transformPlanPagosSpeed(src) {
  let out = src;

  out = replaceOnce(
    out,
    'if (contexto) return Promise.resolve(_sinDuplicados(contexto.todos.filter(function (h) { return String(_d(h).clienteId || "") === String(clienteId); }), "clienteId"));',
    'if (contexto) {\n      var listaCtx = contexto.porCliente ? (contexto.porCliente.get(String(clienteId)) || []) : contexto.todos.filter(function (h) { return String(_d(h).clienteId || "") === String(clienteId); });\n      return Promise.resolve(_sinDuplicados(listaCtx, "clienteId"));\n    }',
    'docs/plan-pagos.js hechosDe use contexto.porCliente Map'
  );

  out = replaceOnce(
    out,
    'return (contexto && C.saldoDesdeHechos ? C.saldoDesdeHechos(contexto.todos, duenoId, undefined, contexto.verificar) : C.saldoDeCliente(duenoId))',
    'return (contexto && C.saldoDesdeHechos ? C.saldoDesdeHechos(contexto.todos, duenoId, contexto.ventas, contexto.verificar) : C.saldoDeCliente(duenoId))',
    'docs/plan-pagos.js saldoActual pass shared contexto.ventas snapshot'
  );

  out = replaceOnce(
    out,
    `      var verificacion;
      var contexto = { todos: todos, verificar: function () {
        if (!verificacion) verificacion = Promise.resolve().then(function () { return H.verificarCadenas(todos); });
        return verificacion;
      } };`,
    `      var porCliente = new Map();
      for (var i = 0; i < todos.length; i++) {
        var h = todos[i], cid = String(_d(h).clienteId || "");
        if (!cid) continue;
        var arr = porCliente.get(cid);
        if (!arr) { arr = []; porCliente.set(cid, arr); }
        arr.push(h);
      }
      var C = global.AMG && global.AMG.Cartera;
      var ventasSnap = C && typeof C._ventasActuales === "function" ? C._ventasActuales() : undefined;
      var verificacion;
      var contexto = { todos: todos, porCliente: porCliente, ventas: ventasSnap, verificar: function () {
        if (!verificacion) verificacion = Promise.resolve().then(function () { return H.verificarCadenas(todos); });
        return verificacion;
      } };`,
    'docs/plan-pagos.js estadosDePlanes single-pass porCliente + single ventas snapshot'
  );

  return out;
}

function transformPlanPagosUISpeed(src) {
  let out = src;

  out = replaceOnce(
    out,
    `  async function _pagoIDB() {
    _pagoAutorizarCobro(); // authorize BEFORE falling back to localStorage
    var activo = _pagoIdentidad(), generacion = generacionSesionPlanes;
    if (!activo) {
      if (localStorage.getItem("f123_tienda_activa")) throw new Error("Payment intent conflict: active notebook identity unavailable.");
      return null; // historical/local-only installs retain their old path
    }
    if (!global.indexedDB || !global.crypto || !global.crypto.subtle) {
      if (activo.legacyAmbiguo) throw new Error("Payment intent conflict: durable storage required for a joined notebook.");
      return { tienda: activo.identidad, rol: activo.rol, generacion: generacion, legacyAmbiguo: false, store: null };
    }
    var bytes = new TextEncoder().encode("f123-credit-intent-v1:" + activo.identidad);
    var hash = new Uint8Array(await global.crypto.subtle.digest("SHA-256", bytes));
    var namespace = Array.from(hash, function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    var modulo = await import("./pago-intento-idb.mjs");
    return { tienda: activo.identidad, rol: activo.rol, generacion: generacion,
      legacyAmbiguo: activo.legacyAmbiguo,
      store: modulo.createPaymentIntentStore({indexedDB: global.indexedDB, namespace: namespace}) };
  }`,
    `  var _pagoIDBCache = null;
  async function _pagoIDB() {
    _pagoAutorizarCobro(); // authorize BEFORE falling back to localStorage or cache
    var activo = _pagoIdentidad(), generacion = generacionSesionPlanes;
    if (!activo) {
      if (localStorage.getItem("f123_tienda_activa")) throw new Error("Payment intent conflict: active notebook identity unavailable.");
      return null; // historical/local-only installs retain their old path
    }
    if (_pagoIDBCache && _pagoIDBCache.tienda === activo.identidad &&
        _pagoIDBCache.rol === activo.rol && _pagoIDBCache.generacion === generacion &&
        _pagoIDBCache.legacyAmbiguo === activo.legacyAmbiguo) {
      return _pagoIDBCache.promise;
    }
    var entrada = { tienda: activo.identidad, rol: activo.rol, generacion: generacion, legacyAmbiguo: activo.legacyAmbiguo, promise: null };
    entrada.promise = (async function () {
      if (!global.indexedDB || !global.crypto || !global.crypto.subtle) {
        if (activo.legacyAmbiguo) throw new Error("Payment intent conflict: durable storage required for a joined notebook.");
        return { tienda: activo.identidad, rol: activo.rol, generacion: generacion, legacyAmbiguo: false, store: null };
      }
      var bytes = new TextEncoder().encode("f123-credit-intent-v1:" + activo.identidad);
      var hash = new Uint8Array(await global.crypto.subtle.digest("SHA-256", bytes));
      var namespace = Array.from(hash, function (b) { return b.toString(16).padStart(2, "0"); }).join("");
      var modulo = await import("./pago-intento-idb.mjs");
      return { tienda: activo.identidad, rol: activo.rol, generacion: generacion,
        legacyAmbiguo: activo.legacyAmbiguo,
        store: modulo.createPaymentIntentStore({indexedDB: global.indexedDB, namespace: namespace}) };
    })().catch(function (err) {
      if (_pagoIDBCache === entrada) _pagoIDBCache = null;
      throw err;
    });
    _pagoIDBCache = entrada;
    return entrada.promise;
  }`,
    'docs/plan-pagos-ui.js memoize _pagoIDB per session'
  );

  out = replaceOnce(
    out,
    `    var elegidos = [];
    function centavosElegidos() {
      var botones = q("pp-ab-consumos").querySelectorAll(".pp-chip");
      return elegidos.reduce(function (s, k) {
        var el = Array.prototype.find.call(botones, function (node) { return node.getAttribute("data-k") === k; });
        return s + Math.round(Number(el && el.getAttribute("data-p")) * 100);
      }, 0);
    }`,
    `    var elegidos = [];
    var pendientePorClave = new Map();
    function centavosElegidos() {
      var total = 0;
      for (var i = 0; i < elegidos.length; i++) {
        total += pendientePorClave.get(elegidos[i]) || 0;
      }
      return total;
    }`,
    'docs/plan-pagos-ui.js centavosElegidos O(1) Map lookup'
  );

  out = replaceOnce(
    out,
    `      lista = Array.isArray(lista) ? lista : [];
      if (!lista.length) return;`,
    `      lista = Array.isArray(lista) ? lista : [];
      pendientePorClave.clear();
      for (var pi = 0; pi < lista.length; pi++) {
        pendientePorClave.set(String(lista[pi].cargoKey), Math.round(Number(lista[pi].pendiente) * 100) || 0);
      }
      if (!lista.length) return;`,
    'docs/plan-pagos-ui.js populate pendientePorClave Map'
  );

  out = replaceOnce(
    out,
    `    function partesElegidas(monto) {
      var box = q("pp-ab-consumos"), resto = Math.round(Number(monto) * 100), partes = [];
      elegidos.forEach(function (k) {
        if (resto <= 0) return;
        var el = Array.prototype.find.call(box.querySelectorAll(".pp-chip"), function (node) { return node.getAttribute("data-k") === k; });
        var p = Math.min(resto, Math.round(Number(el && el.getAttribute("data-p")) * 100));
        if (p > 0) { partes.push({ cargoKey: k, monto: p / 100 }); resto -= p; }
      });
      return partes;
    }`,
    `    function partesElegidas(monto) {
      var resto = Math.round(Number(monto) * 100), partes = [];
      for (var i = 0; i < elegidos.length; i++) {
        if (resto <= 0) break;
        var k = elegidos[i];
        var p = Math.min(resto, pendientePorClave.get(k) || 0);
        if (p > 0) { partes.push({ cargoKey: k, monto: p / 100 }); resto -= p; }
      }
      return partes;
    }`,
    'docs/plan-pagos-ui.js partesElegidas O(1) Map lookup'
  );

  return out;
}

module.exports = {
  transformCarteraSpeed,
  transformPlanPagosSpeed,
  transformPlanPagosUISpeed
};
