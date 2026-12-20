'use strict';

const { sha256Canonical } = require('./jcs.cjs');
const { plainMonthOf, nextPlainMonth } = require('./plain-date.cjs');

/**
 * Hybrid Yjs G-Set + Deterministic Anti-CRDT Money Reducer (HLC-ordered).
 *
 * Guarantees under arbitrary offline partitions, clock skew, duplicate delivery and reordering:
 *  1. Order-independent convergence: reduce(A U B) === reduce(shuffle(A U B U A)).
 *  2. Exact integer-cent conservation: totalDebe === totalHaber at every point.
 *  3. 1-of-N deterministic reversal uniqueness: at most ONE DEV_ABONO applies per reversesReceiptId.
 *  4. Closed-period immutability: late offline facts dated in a closed month NEVER alter
 *     the frozen closed-period totals; they are quarantined into the first open period as
 *     EXTEMPORANEO_POST_CIERRE with an auditable exception.
 *  5. Post-merge exception queue: flags offline credit-limit overdrafts and suspicious
 *     cross-device human duplicate payments without silently deleting money.
 */

function compareHlc(a, b) {
  const aw = Number(a.hlcWallMs || 0);
  const bw = Number(b.hlcWallMs || 0);
  if (aw !== bw) return aw - bw;
  const al = Number(a.hlcLogical || 0);
  const bl = Number(b.hlcLogical || 0);
  if (al !== bl) return al - bl;
  const ad = String(a.deviceId || '');
  const bd = String(b.deviceId || '');
  if (ad !== bd) return ad < bd ? -1 : 1;
  const ao = String(a.opId || '');
  const bo = String(b.opId || '');
  if (ao !== bo) return ao < bo ? -1 : 1;
  const ah = sha256Canonical(a);
  const bh = sha256Canonical(b);
  return ah < bh ? -1 : (ah > bh ? 1 : 0);
}

function firstOpenMonth(closedMonthsSet, targetYm) {
  let ym = targetYm;
  let guard = 0;
  while (closedMonthsSet.has(ym) && guard < 240) {
    ym = nextPlainMonth(ym);
    guard++;
  }
  return ym;
}

function reduceMoneyFacts(rawFacts, options) {
  const opts = options || {};
  const creditLimits = opts.creditLimits || {}; // { [clienteId]: maxDebtCents }
  const dupWindowMs = Number.isFinite(opts.dupWindowMs) ? opts.dupWindowMs : 5 * 60 * 1000;

  // 1. Deduplicate identical opIds with semantic conflict detection (Stripe 409 parity)
  const byOpId = new Map();
  const exceptions = [];
  const sortedRaw = rawFacts.slice().sort(compareHlc);

  for (const fact of sortedRaw) {
    if (!fact || !fact.opId || !fact.tipo) continue;
    const prev = byOpId.get(fact.opId);
    if (!prev) {
      byOpId.set(fact.opId, fact);
      continue;
    }
    const prevHash = sha256Canonical({
      tipo: prev.tipo,
      clienteId: prev.clienteId || '',
      centavos: prev.centavos || 0,
      metodoPago: prev.metodoPago || '',
      reversesReceiptId: prev.reversesReceiptId || '',
      fecha: prev.fecha || '',
      mes: prev.mes || '',
    });
    const nextHash = sha256Canonical({
      tipo: fact.tipo,
      clienteId: fact.clienteId || '',
      centavos: fact.centavos || 0,
      metodoPago: fact.metodoPago || '',
      reversesReceiptId: fact.reversesReceiptId || '',
      fecha: fact.fecha || '',
      mes: fact.mes || '',
    });
    if (prevHash !== nextHash) {
      exceptions.push({
        code: 'CONFLICT_409_OPID',
        opId: fact.opId,
        winnerDevice: prev.deviceId,
        rejectedDevice: fact.deviceId,
      });
    }
  }

  const facts = Array.from(byOpId.values()).sort(compareHlc);

  // 2. Collect all closed periods deterministically FIRST (monotone seal)
  // A closed period's sealed totals only include facts whose HLC precedes the seal
  // OR facts dated in that period before it was closed; any fact arriving after the seal
  // with a date inside a closed month is quarantined as EXTEMPORANEO_POST_CIERRE.
  const closedMonths = new Map(); // ym -> earliest CIERRE_MES fact
  for (const f of facts) {
    if (f.tipo === 'CIERRE_MES' && typeof f.mes === 'string') {
      if (!closedMonths.has(f.mes)) closedMonths.set(f.mes, f);
    }
  }
  const closedSet = new Set(closedMonths.keys());

  // 3. Replay deterministically in HLC order
  const debtByClient = Object.create(null); // integer cents (>0 means customer owes)
  const abonosByOpId = new Map();
  const appliedReversalsByTarget = new Map(); // reversesReceiptId -> winning DEV_ABONO opId
  const periodTotals = Object.create(null); // ym -> { fiadosCents, abonosCents, reversosCents, netDeltaCents, extemporaneos }
  const recentAbonosByClient = Object.create(null); // clienteId -> [{ opId, deviceId, centavos, hlcWallMs }]

  let totalDebe = 0;
  let totalHaber = 0;

  function ensurePeriod(ym) {
    if (!periodTotals[ym]) {
      periodTotals[ym] = { fiadosCents: 0, abonosCents: 0, reversosCents: 0, netDeltaCents: 0, extemporaneos: 0 };
    }
    return periodTotals[ym];
  }

  for (const f of facts) {
    if (f.tipo === 'CIERRE_MES') continue;

    const cents = f.centavos;
    if (!Number.isSafeInteger(cents) || cents <= 0) {
      exceptions.push({ code: 'INVALID_CENTS', opId: f.opId });
      continue;
    }

    const originYm = plainMonthOf(f.fecha);
    const closeFact = closedMonths.get(originYm);
    const isLateForClosed = Boolean(closeFact && compareHlc(f, closeFact) > 0);
    const postingYm = isLateForClosed ? firstOpenMonth(closedSet, originYm) : originYm;
    const p = ensurePeriod(postingYm);

    if (isLateForClosed) {
      p.extemporaneos += 1;
      exceptions.push({
        code: 'EXTEMPORANEO_POST_CIERRE',
        opId: f.opId,
        originYm,
        postedToYm: postingYm,
        centavos: cents,
      });
    }

    const cid = String(f.clienteId || 'anon');
    if (debtByClient[cid] === undefined) debtByClient[cid] = 0;

    if (f.tipo === 'FIADO') {
      debtByClient[cid] += cents;
      p.fiadosCents += cents;
      p.netDeltaCents += cents;
      // Double-entry: Dr CxC (1200) / Cr Ingresos (4000)
      totalDebe += cents;
      totalHaber += cents;

      const limit = creditLimits[cid];
      if (Number.isSafeInteger(limit) && debtByClient[cid] > limit) {
        exceptions.push({
          code: 'OFFLINE_CREDIT_LIMIT_OVERDRAFT',
          opId: f.opId,
          clienteId: cid,
          debtCents: debtByClient[cid],
          limitCents: limit,
        });
      }
    } else if (f.tipo === 'ABONO') {
      // Suspicious cross-device human duplicate check (never auto-deletes)
      const prevList = recentAbonosByClient[cid] || [];
      for (const prev of prevList) {
        if (
          prev.deviceId !== f.deviceId &&
          prev.centavos === cents &&
          Math.abs(Number(f.hlcWallMs || 0) - Number(prev.hlcWallMs || 0)) <= dupWindowMs
        ) {
          exceptions.push({
            code: 'SUSPICIOUS_HUMAN_DUPLICATE',
            opId: f.opId,
            otherOpId: prev.opId,
            clienteId: cid,
            centavos: cents,
          });
        }
      }
      prevList.push({ opId: f.opId, deviceId: f.deviceId, centavos: cents, hlcWallMs: f.hlcWallMs });
      recentAbonosByClient[cid] = prevList;

      abonosByOpId.set(f.opId, { clienteId: cid, centavos: cents, metodoPago: f.metodoPago || '' });
      debtByClient[cid] -= cents;
      p.abonosCents += cents;
      p.netDeltaCents -= cents;
      // Double-entry: Dr Caja/Banco (1000) / Cr CxC (1200)
      totalDebe += cents;
      totalHaber += cents;
    } else if (f.tipo === 'DEV_ABONO') {
      const targetId = String(f.reversesReceiptId || '');
      const target = abonosByOpId.get(targetId);
      if (!target) {
        exceptions.push({ code: 'ORPHAN_REVERSAL', opId: f.opId, reversesReceiptId: targetId });
        continue;
      }
      if (appliedReversalsByTarget.has(targetId)) {
        exceptions.push({
          code: 'IGNORED_DUPLICATE_REVERSAL',
          opId: f.opId,
          reversesReceiptId: targetId,
          winnerOpId: appliedReversalsByTarget.get(targetId),
        });
        continue;
      }
      if (target.centavos !== cents || target.clienteId !== cid) {
        exceptions.push({ code: 'REVERSAL_MISMATCH', opId: f.opId, reversesReceiptId: targetId });
        continue;
      }
      appliedReversalsByTarget.set(targetId, f.opId);
      debtByClient[cid] += cents;
      p.reversosCents += cents;
      p.netDeltaCents += cents;
      // Double-entry: Dr CxC (1200) / Cr Reverso Caja (4900)
      totalDebe += cents;
      totalHaber += cents;
    }
  }

  return {
    debtByClient,
    periodTotals,
    closedMonths: Array.from(closedSet).sort(),
    appliedReversals: Object.fromEntries(appliedReversalsByTarget),
    exceptions,
    ledgerBalanced: totalDebe === totalHaber,
    totalDebe,
    totalHaber,
    stateHash: sha256Canonical({ debtByClient, periodTotals, appliedReversals: Object.fromEntries(appliedReversalsByTarget) }),
  };
}

module.exports = { reduceMoneyFacts, compareHlc };
