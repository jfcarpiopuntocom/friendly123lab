'use strict';

/**
 * Pure ISO-8601 YYYY-MM-DD calendar arithmetic (0 KB deps, immune to UTC-5/DST drift).
 * Eliminates the new Date("2026-10-01") -> 2026-09-30 local shift bug in plan-pagos.js:95.
 */
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isLeapYear(y) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function daysInMonth(y, m) {
  if (m === 2) return isLeapYear(y) ? 29 : 28;
  return (m === 4 || m === 6 || m === 9 || m === 11) ? 30 : 31;
}

function parsePlainDate(input) {
  if (typeof input !== 'string') throw new RangeError('Expected YYYY-MM-DD string');
  const m = ISO_RE.exec(input.trim());
  if (!m) throw new RangeError('Invalid ISO plain date: ' + input);
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) {
    throw new RangeError('Out-of-range calendar date: ' + input);
  }
  return { y, m: mo, d };
}

function formatPlainDate({ y, m, d }) {
  return String(y).padStart(4, '0') + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

function toEpochDay(iso) {
  const { y, m, d } = parsePlainDate(iso);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

function fromEpochDay(epochDay) {
  const dt = new Date(epochDay * 86400000);
  return formatPlainDate({
    y: dt.getUTCFullYear(),
    m: dt.getUTCMonth() + 1,
    d: dt.getUTCDate(),
  });
}

function diffDays(fromIso, toIso) {
  return toEpochDay(toIso) - toEpochDay(fromIso);
}

function addDays(iso, days) {
  return fromEpochDay(toEpochDay(iso) + days);
}

/**
 * Non-sticky month-end anniversary clamp:
 * anchorDay=31 from 2026-01-31 -> +1m = 2026-02-28, +2m = 2026-03-31, +3m = 2026-04-30.
 */
function addMonthsAnchored(startIso, monthsToAdd, anchorDay) {
  const start = parsePlainDate(startIso);
  const anchor = Number.isInteger(anchorDay) ? anchorDay : start.d;
  const totalMonths = (start.y * 12 + (start.m - 1)) + monthsToAdd;
  const targetY = Math.floor(totalMonths / 12);
  const targetM = (totalMonths % 12) + 1;
  const clampedD = Math.min(anchor, daysInMonth(targetY, targetM));
  return formatPlainDate({ y: targetY, m: targetM, d: clampedD });
}

function plainMonthOf(iso) {
  const { y, m } = parsePlainDate(iso);
  return String(y).padStart(4, '0') + '-' + String(m).padStart(2, '0');
}

function nextPlainMonth(ym) {
  const parts = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!parts) throw new RangeError('Invalid YYYY-MM: ' + ym);
  let y = Number(parts[1]);
  let m = Number(parts[2]) + 1;
  if (m > 12) { y += 1; m = 1; }
  return String(y).padStart(4, '0') + '-' + String(m).padStart(2, '0');
}

module.exports = {
  parsePlainDate,
  formatPlainDate,
  toEpochDay,
  fromEpochDay,
  diffDays,
  addDays,
  addMonthsAnchored,
  plainMonthOf,
  nextPlainMonth,
  daysInMonth,
};
