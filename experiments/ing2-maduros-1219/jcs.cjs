'use strict';

const crypto = require('crypto');

/**
 * RFC 8785 JSON Canonicalization Scheme (JCS) — zero-dependency pure core (<1 KB gz).
 * Sorts object keys by UTF-16 code units, omits undefined properties, normalizes -0 to 0.
 */
function canonicalize(value) {
  if (value === null || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('RFC 8785 forbids NaN/Infinity');
    return Object.is(value, -0) ? '0' : JSON.stringify(value);
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    const parts = [];
    for (let i = 0; i < value.length; i++) {
      const el = value[i];
      parts.push(el === undefined || typeof el === 'function' || typeof el === 'symbol' ? 'null' : canonicalize(el));
    }
    return '[' + parts.join(',') + ']';
  }
  if (typeof value === 'object') {
    if (typeof value.toJSON === 'function') return canonicalize(value.toJSON());
    const keys = Object.keys(value).sort();
    const parts = [];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = value[k];
      if (v === undefined || typeof v === 'function' || typeof v === 'symbol') continue;
      parts.push(JSON.stringify(k) + ':' + canonicalize(v));
    }
    return '{' + parts.join(',') + '}';
  }
  return 'null';
}

function sha256Canonical(value) {
  return crypto.createHash('sha256').update(canonicalize(value), 'utf8').digest('hex');
}

/**
 * Deterministic fallback ID for legacy movements lacking m.id (replaces Math.random() in idb-archivo.js:153).
 */
function deterministicMovimientoId(mov) {
  if (mov && typeof mov.id === 'string' && mov.id.trim()) return mov.id.trim();
  const payload = {
    tipo: mov && mov.tipo ? String(mov.tipo) : '',
    fecha: mov && mov.fecha ? String(mov.fecha) : '',
    clienteId: mov && mov.clienteId ? String(mov.clienteId) : '',
    monto: mov && mov.monto !== undefined ? mov.monto : null,
    metodoPago: mov && mov.metodoPago ? String(mov.metodoPago) : '',
    opId: mov && mov.opId ? String(mov.opId) : '',
    nota: mov && mov.nota ? String(mov.nota) : '',
  };
  return 'mov_' + sha256Canonical(payload).slice(0, 16);
}

module.exports = { canonicalize, sha256Canonical, deterministicMovimientoId };
