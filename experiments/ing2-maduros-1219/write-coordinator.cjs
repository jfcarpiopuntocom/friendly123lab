'use strict';

/**
 * Consolidated Single-Writer Coordinator (Web Locks API + BroadcastChannel + in-process fallback).
 * Zero external dependencies. Serializes IndexedDB + Outbox mutations across tabs cleanly.
 */
function createWriteCoordinator(opts) {
  const options = opts || {};
  const lockName = options.lockName || 'f123-idb-writer-v1';
  const locksApi = options.locksApi || (typeof navigator !== 'undefined' && navigator.locks) || null;
  const channelFactory = options.channelFactory || (typeof BroadcastChannel !== 'undefined' ? (name) => new BroadcastChannel(name) : null);
  const channelName = options.channelName || 'f123-ledger-sync-v1';

  let tail = Promise.resolve();
  let channel = null;
  if (channelFactory) {
    try { channel = channelFactory(channelName); } catch (_) { channel = null; }
  }

  function runExclusive(fn, meta) {
    const exec = async () => {
      const result = await fn();
      if (channel && typeof channel.postMessage === 'function') {
        try {
          channel.postMessage({ type: 'COMMIT', ts: Date.now(), meta: meta || null });
        } catch (_) {}
      }
      return result;
    };

    if (locksApi && typeof locksApi.request === 'function') {
      return locksApi.request(lockName, { mode: 'exclusive' }, exec);
    }

    // Fallback FIFO mutex queue for older WebViews lacking navigator.locks
    const next = tail.then(exec, exec);
    tail = next.catch(() => {});
    return next;
  }

  function onCommit(handler) {
    if (!channel) return () => {};
    const listener = (ev) => {
      const data = ev && ev.data ? ev.data : ev;
      if (data && data.type === 'COMMIT') handler(data);
    };
    if (typeof channel.addEventListener === 'function') {
      channel.addEventListener('message', listener);
      return () => channel.removeEventListener('message', listener);
    }
    channel.onmessage = listener;
    return () => { if (channel.onmessage === listener) channel.onmessage = null; };
  }

  function close() {
    if (channel && typeof channel.close === 'function') {
      try { channel.close(); } catch (_) {}
    }
  }

  return { runExclusive, onCommit, close };
}

module.exports = { createWriteCoordinator };
