"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const LAB_DIR = __dirname;
const REF_DIR = path.resolve(process.env.F123_REF_DIR || "D:\\work\\f123-ref-v995");
const OUTBOX_BEFORE_SRC = fs.readFileSync(path.join(REF_DIR, "docs/sync-outbox.js"), "utf8");
const OUTBOX_AFTER_SRC = fs.readFileSync(path.join(LAB_DIR, "sync-outbox-idb-dlq.js"), "utf8");
const LEDGER_V995 = require(path.join(REF_DIR, "docs/core/ledger.js"));
const Alerts = require(path.join(LAB_DIR, "post-merge-alerts.js"));

function createStorageMock(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    _dump() { return Object.fromEntries(map.entries()); }
  };
}

function createFakeIDB(backing, opts = {}) {
  // backing: Map<dbName, { version, stores: Map<storeName, { keyPath, rows: Map<key, val>, indexes: Set<string> }> }>
  const api = {
    open(name, version) {
      const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      queueMicrotask(() => {
        if (opts.failOpen) {
          req.error = opts.failOpen;
          if (req.onerror) req.onerror();
          return;
        }
        let rec = backing.get(name);
        const oldVersion = rec ? rec.version : 0;
        const needUpgrade = !rec || (version && version > oldVersion);
        if (!rec) {
          rec = { version: version || 1, stores: new Map() };
          backing.set(name, rec);
        } else if (needUpgrade) {
          rec.version = version;
        }

        const makeDB = () => ({
          name,
          version: rec.version,
          objectStoreNames: { contains: (s) => rec.stores.has(s) },
          onclose: null,
          onversionchange: null,
          close() {},
          createObjectStore(s, spec) {
            const st = { keyPath: spec && spec.keyPath || "id", rows: new Map(), indexes: new Set() };
            rec.stores.set(s, st);
            return {
              createIndex(idx) { st.indexes.add(idx); }
            };
          },
          transaction(storeNames) {
            const names = Array.isArray(storeNames) ? storeNames : [storeNames];
            const tx = { error: null, oncomplete: null, onerror: null, onabort: null };
            let pending = 0;
            let doneScheduled = false;
            const maybeComplete = () => {
              if (doneScheduled || pending > 0) return;
              doneScheduled = true;
              queueMicrotask(() => {
                if (opts.abortTx) {
                  tx.error = opts.abortTx;
                  if (tx.onabort) tx.onabort();
                } else if (tx.oncomplete) {
                  tx.oncomplete();
                }
              });
            };
            tx.objectStore = (s) => {
              if (!names.includes(s) || !rec.stores.has(s)) {
                throw new Error("ObjectStore missing: " + s);
              }
              const st = rec.stores.get(s);
              return {
                put(val) {
                  pending++;
                  queueMicrotask(() => {
                    const key = val[st.keyPath];
                    st.rows.set(key, structuredClone(val));
                    pending--;
                    maybeComplete();
                  });
                  return {};
                },
                delete(key) {
                  pending++;
                  queueMicrotask(() => {
                    st.rows.delete(key);
                    pending--;
                    maybeComplete();
                  });
                  return {};
                },
                clear() {
                  pending++;
                  queueMicrotask(() => {
                    st.rows.clear();
                    pending--;
                    maybeComplete();
                  });
                  return {};
                },
                get(key) {
                  const r = { result: undefined, onsuccess: null, onerror: null };
                  pending++;
                  queueMicrotask(() => {
                    const v = st.rows.get(key);
                    r.result = v !== undefined ? structuredClone(v) : undefined;
                    if (r.onsuccess) r.onsuccess();
                    pending--;
                    maybeComplete();
                  });
                  return r;
                },
                getAll() {
                  const r = { result: [], onsuccess: null, onerror: null };
                  pending++;
                  queueMicrotask(() => {
                    r.result = [...st.rows.values()].map((v) => structuredClone(v));
                    if (r.onsuccess) r.onsuccess();
                    pending--;
                    maybeComplete();
                  });
                  return r;
                }
              };
            };
            queueMicrotask(maybeComplete);
            return tx;
          }
        });

        req.result = makeDB();
        if (needUpgrade && req.onupgradeneeded) req.onupgradeneeded();
        if (req.onsuccess) req.onsuccess();
      });
      return req;
    }
  };
  return api;
}

function loadOutbox(source, { ls, idb }) {
  const ctx = {
    window: {},
    localStorage: ls,
    indexedDB: idb,
    navigator: { storage: { persisted: async () => true } },
    console: { warn() {} },
    Date,
    Promise,
    JSON,
    Object,
    Array,
    Number,
    String,
    Math,
    Error,
    setTimeout,
    clearTimeout
  };
  ctx.window = ctx;
  vm.runInNewContext(source, ctx, { filename: "sync-outbox.js" });
  return ctx.window.OCOutbox;
}

test("ANTES (v0.9.95) trunca DLQ a 50 ops y pierde _failCounts al recargar", () => {
  const ls = createStorageMock();
  const idbBacking = new Map();
  const outbox1 = loadOutbox(OUTBOX_BEFORE_SRC, { ls, idb: createFakeIDB(idbBacking) });

  for (let i = 1; i <= 150; i++) {
    outbox1.dlq.quarantine({ opId: "op-" + i }, "boom");
  }
  assert.equal(outbox1.dlq.count(), 50, "v0.9.95 descarta 100 ops por tope localStorage");

  const r1 = outbox1.dlq.recordFailure("retry-me", { opId: "retry-me" }, "net", 5);
  assert.equal(r1.attempts, 1);

  // Recarga (nueva VM, mismo storage)
  const outbox2 = loadOutbox(OUTBOX_BEFORE_SRC, { ls, idb: createFakeIDB(idbBacking) });
  const r2 = outbox2.dlq.recordFailure("retry-me", { opId: "retry-me" }, "net", 5);
  assert.equal(r2.attempts, 1, "v0.9.95 pierde _failCounts al recargar");
});

test("DESPUES (Lote 4 IDB v2) conserva 150/150 ops y _failCounts sobreviven recarga", async () => {
  const ls = createStorageMock();
  const idbBacking = new Map();
  const outbox1 = loadOutbox(OUTBOX_AFTER_SRC, { ls, idb: createFakeIDB(idbBacking) });
  await outbox1.dlq.ready();

  for (let i = 1; i <= 150; i++) {
    outbox1.dlq.quarantine({ opId: "op-" + i, monto: i }, "boom-" + i);
  }
  assert.equal(outbox1.dlq.count(), 150);

  outbox1.dlq.recordFailure("retry-me", { opId: "retry-me" }, "timeout", 5);
  outbox1.dlq.recordFailure("retry-me", { opId: "retry-me" }, "timeout", 5);
  await outbox1.dlq.flush();

  // Verificar que los object stores dedicados existen en f123_outbox v2
  const db = idbBacking.get("f123_outbox");
  assert.equal(db.version, 2);
  assert.ok(db.stores.has("cola"));
  assert.ok(db.stores.has("dlq"));
  assert.ok(db.stores.has("fail_counts"));
  assert.equal(db.stores.get("dlq").rows.size, 150);
  assert.equal(db.stores.get("fail_counts").rows.get("retry-me").count, 2);

  // Recarga en frio
  const outbox2 = loadOutbox(OUTBOX_AFTER_SRC, { ls, idb: createFakeIDB(idbBacking) });
  await outbox2.dlq.ready();
  assert.equal(outbox2.dlq.count(), 150, "conserva 150/150 ops tras recargar");
  const r3 = outbox2.dlq.recordFailure("retry-me", { opId: "retry-me" }, "timeout", 5);
  assert.equal(r3.attempts, 3, "retoma intento 3 tras recarga");
  await outbox2.dlq.flush();

  const health = await outbox2.dlq.storageHealth();
  assert.equal(health.dbVersion, 2);
  assert.equal(health.persisted, true);
  assert.equal(health.dlqCount, 150);
  assert.equal(health.trackedFailures, 1);

  // Completar hasta cuarentena y limpiar fail_count
  outbox2.dlq.recordFailure("retry-me", { opId: "retry-me" }, "timeout", 5);
  const r5 = outbox2.dlq.recordFailure("retry-me", { opId: "retry-me" }, "timeout", 5);
  assert.equal(r5.quarantined, true);
  assert.equal(outbox2.dlq.count(), 151);
  await outbox2.dlq.flush();
  assert.equal(db.stores.get("fail_counts").rows.has("retry-me"), false);
});

test("DESPUES migra idempotentemente legacy localStorage -> IDB y limpia clave vieja", async () => {
  const legacyOps = [
    { id: "leg-1", reason: "old", at: 1000, op: { opId: "leg-1" } },
    { id: "leg-2", reason: "old", at: 2000, op: { opId: "leg-2" } }
  ];
  const ls = createStorageMock({ f123_outbox_dlq_v1: JSON.stringify(legacyOps) });
  const idbBacking = new Map();

  const outbox = loadOutbox(OUTBOX_AFTER_SRC, { ls, idb: createFakeIDB(idbBacking) });
  await outbox.dlq.ready();
  assert.equal(outbox.dlq.count(), 2);
  assert.equal(ls.getItem("f123_outbox_dlq_v1"), null, "clave legacy se limpia tras commit IDB");
  assert.equal(idbBacking.get("f123_outbox").stores.get("dlq").rows.size, 2);
});

test("DESPUES cae a localStorage cuando IDB falla o aborta (sin perder la app)", async () => {
  const ls = createStorageMock();
  const idbBacking = new Map();
  const outbox = loadOutbox(OUTBOX_AFTER_SRC, {
    ls,
    idb: createFakeIDB(idbBacking, { abortTx: new Error("QuotaExceededError") })
  });
  await outbox.dlq.ready();
  outbox.dlq.quarantine({ opId: "fallback-1" }, "quota");
  await outbox.dlq.flush();
  const raw = JSON.parse(ls.getItem("f123_outbox_dlq_v1"));
  assert.equal(raw.length, 1);
  assert.equal(raw[0].id, "fallback-1");
});

test("post-merge-alerts clasifica y renderiza las 3 alertas clave desde OCLedger v0.9.95 real", () => {
  const rawFacts = [
    { opId: "f1", tipo: "FIADO", clienteId: "ana", centavos: 6000, fecha: "2026-11-10", deviceId: "pc", hlcWallMs: 1000, hlcCounter: 1 },
    { opId: "f2", tipo: "FIADO", clienteId: "ana", centavos: 5000, fecha: "2026-11-12", deviceId: "tel", hlcWallMs: 2000, hlcCounter: 1 },
    { opId: "c1", tipo: "CIERRE_MES", mes: "2026-11", deviceId: "pc", hlcWallMs: 3000, hlcCounter: 1 },
    { opId: "a1", tipo: "ABONO", clienteId: "ana", centavos: 2000, fecha: "2026-11-15", deviceId: "pc", hlcWallMs: 4000, hlcCounter: 1 },
    { opId: "a2", tipo: "ABONO", clienteId: "ana", centavos: 2000, fecha: "2026-11-15", deviceId: "tel", hlcWallMs: 60000, hlcCounter: 1 },
    { opId: "r1", tipo: "DEV_ABONO", clienteId: "ana", centavos: 2000, reversesReceiptId: "a1", fecha: "2026-11-16", deviceId: "pc", hlcWallMs: 70000, hlcCounter: 1 },
    { opId: "r2", tipo: "DEV_ABONO", clienteId: "ana", centavos: 2000, reversesReceiptId: "a1", fecha: "2026-11-16", deviceId: "tel", hlcWallMs: 71000, hlcCounter: 1 }
  ];
  const snapshotBefore = JSON.stringify(rawFacts);

  const report = LEDGER_V995.reconciliarPostMerge(rawFacts, { creditLimits: { ana: 10000 } });
  assert.equal(report.ledgerBalanced, true);

  const classified = Alerts.clasificar(report);
  assert.equal(classified.counts.EXTEMPORANEO_POST_CIERRE, 4);
  assert.equal(classified.counts.OFFLINE_CREDIT_LIMIT_OVERDRAFT, 1);
  assert.equal(classified.counts.SUSPICIOUS_HUMAN_DUPLICATE, 1);
  assert.equal(classified.counts.otros, 1);

  const html = Alerts.renderHtml(report, { onToggleFilter: true });
  assert.ok(html.includes('role="region"'));
  assert.ok(html.includes('aria-live="polite"'));
  assert.ok(html.includes("min-height:44px"));
  assert.ok(html.includes("Movimiento tardío tras cierre de mes"));
  assert.ok(html.includes("Sobregiro de cupo offline"));
  assert.ok(html.includes("Posible abono duplicado entre equipos"));
  assert.equal(JSON.stringify(rawFacts), snapshotBefore, "no muta los hechos de entrada");
});

test("post-merge-alerts escapa HTML para prevenir XSS en clienteId y opId", () => {
  const html = Alerts.renderHtml({
    ledgerBalanced: true,
    exceptions: [{
      code: "OFFLINE_CREDIT_LIMIT_OVERDRAFT",
      opId: '"><script>alert(1)</script>',
      clienteId: "<img src=x onerror=alert(2)>",
      debtCents: 15000,
      limitCents: 10000
    }]
  });
  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes("<img "));
  assert.ok(html.includes("&lt;img src=x onerror=alert(2)&gt;"));
});
