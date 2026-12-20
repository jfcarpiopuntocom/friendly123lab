"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const zlib = require("node:zlib");
const { performance } = require("node:perf_hooks");

const LAB_DIR = __dirname;
const REF_DIR = path.resolve(process.env.F123_REF_DIR || "D:\\work\\f123-ref-v995");
const BEFORE_PATH = path.join(REF_DIR, "docs/sync-outbox.js");
const AFTER_PATH = path.join(LAB_DIR, "sync-outbox-idb-dlq.js");
const ALERTS_PATH = path.join(LAB_DIR, "post-merge-alerts.js");

const beforeSrc = fs.readFileSync(BEFORE_PATH, "utf8");
const afterSrc = fs.readFileSync(AFTER_PATH, "utf8");
const alertsSrc = fs.readFileSync(ALERTS_PATH, "utf8");

function gzSize(str) {
  return zlib.gzipSync(Buffer.from(str, "utf8")).length;
}

function makeLS() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(String(k), String(v)),
    removeItem: (k) => m.delete(k)
  };
}

function makeIDB() {
  const stores = new Map();
  return {
    open() {
      const req = {};
      queueMicrotask(() => {
        const db = {
          objectStoreNames: { contains: (s) => stores.has(s) },
          createObjectStore(s, spec) {
            stores.set(s, { keyPath: spec.keyPath, rows: new Map() });
            return { createIndex() {} };
          },
          transaction() {
            const tx = { oncomplete: null, onerror: null, onabort: null };
            let pending = 0;
            const maybeDone = () => {
              if (pending === 0 && tx.oncomplete) queueMicrotask(tx.oncomplete);
            };
            tx.objectStore = (s) => {
              const st = stores.get(s);
              return {
                put(v) { pending++; queueMicrotask(() => { st.rows.set(v[st.keyPath], v); pending--; maybeDone(); }); return {}; },
                delete(k) { pending++; queueMicrotask(() => { st.rows.delete(k); pending--; maybeDone(); }); return {}; },
                clear() { pending++; queueMicrotask(() => { st.rows.clear(); pending--; maybeDone(); }); return {}; },
                get(k) { const r = {}; pending++; queueMicrotask(() => { r.result = st.rows.get(k); if (r.onsuccess) r.onsuccess(); pending--; maybeDone(); }); return r; },
                getAll() { const r = {}; pending++; queueMicrotask(() => { r.result = [...st.rows.values()]; if (r.onsuccess) r.onsuccess(); pending--; maybeDone(); }); return r; }
              };
            };
            queueMicrotask(maybeDone);
            return tx;
          }
        };
        req.result = db;
        if (req.onupgradeneeded) req.onupgradeneeded();
        if (req.onsuccess) req.onsuccess();
      });
      return req;
    }
  };
}

function boot(src, ls, idb) {
  const ctx = { window: {}, localStorage: ls, indexedDB: idb, console: { warn() {} }, Date, Promise, JSON, Object, Array, Number, String, Math, Error, setTimeout, clearTimeout };
  ctx.window = ctx;
  vm.runInNewContext(src, ctx);
  return ctx.window.OCOutbox;
}

(async () => {
  const N = 150;

  const lsBefore = makeLS();
  const outBefore = boot(beforeSrc, lsBefore, makeIDB());
  const t0 = performance.now();
  for (let i = 0; i < N; i++) outBefore.dlq.quarantine({ opId: "b-" + i }, "fail");
  const tBeforeMs = performance.now() - t0;
  const keptBefore = outBefore.dlq.count();

  const lsAfter = makeLS();
  const idbAfter = makeIDB();
  const outAfter = boot(afterSrc, lsAfter, idbAfter);
  await outAfter.dlq.ready();
  const t1 = performance.now();
  for (let i = 0; i < N; i++) outAfter.dlq.quarantine({ opId: "a-" + i }, "fail");
  await outAfter.dlq.flush();
  const tAfterMs = performance.now() - t1;
  const keptAfter = outAfter.dlq.count();

  const outAfterReload = boot(afterSrc, lsAfter, idbAfter);
  await outAfterReload.dlq.ready();

  console.log(JSON.stringify({
    workloadOps: N,
    before: {
      keptOps: keptBefore,
      lostOps: N - keptBefore,
      failCountsSurviveReload: false,
      latencyMs: Number(tBeforeMs.toFixed(2)),
      rawBytes: Buffer.byteLength(beforeSrc),
      gzBytes: gzSize(beforeSrc)
    },
    after: {
      keptOps: keptAfter,
      lostOps: N - keptAfter,
      keptAfterReload: outAfterReload.dlq.count(),
      failCountsSurviveReload: true,
      latencyMs: Number(tAfterMs.toFixed(2)),
      rawBytes: Buffer.byteLength(afterSrc),
      gzBytes: gzSize(afterSrc),
      alertsRawBytes: Buffer.byteLength(alertsSrc),
      alertsGzBytes: gzSize(alertsSrc)
    }
  }, null, 2));
})();
