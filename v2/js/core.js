/*
  Shed Monitor — shared core (used by the dashboard AND copied into the Sheet script).
  Pure functions only: no DOM, no Sheets calls. tools/build_gs.py copies this file into
  apps-script/Dashboard.gs (with the "export" words removed), so both sides compute
  summaries in exactly the same way. Edit here, then re-run the build.
*/

// ---------- settings ----------
export const FARM_UTC_OFFSET_H = 2;                     // Zimbabwe (CAT), no daylight saving
export const HOUR_MS = 3600000, DAY_MS = 86400000;

export const LIMITS = {
  thi:  { alert: 70, danger: 75, emergency: 81 },       // Zulovich & DeShazer layer bands (THI on the F scale)
  temp: { lsl: 18, usl: 25, stress: 27, severe: 33 }, // comfort 18-25 C (Hy-Line); stress from ~27 C
  rh:   { lsl: 40, usl: 70 },
  co2:  { limit: 3000, baseline: 425 },               // Red Tractor EW.HF.2.d; outdoor ~425 ppm
  wind: { target: 1.8, good: 2.0 },                   // m/s at bird level in hot weather (Hy-Line)
  lux:  { target: 30, low: 5, high: 50 },
  batt: { low: 3.5, critical: 3.4 },
  rssi: { weak: -115 }
};

// Default node list; the "nodes" tab in the Sheet overrides it (positions, names).
export const DEFAULT_NODES = [
  { node: 1, name: 'Vent 1', type: 'vent',  interval_min: 5,  position: 'Ventilation node 1', x: 0.25, y: 0.5, tier: '', note: '' },
  { node: 2, name: 'Vent 2', type: 'vent',  interval_min: 5,  position: 'Ventilation node 2', x: 0.75, y: 0.5, tier: '', note: '' },
  { node: 3, name: 'Node 3', type: 'basic', interval_min: 10, position: 'Basic node 3',       x: 0.12, y: 0.25, tier: '', note: '' },
  { node: 4, name: 'Node 4', type: 'basic', interval_min: 10, position: 'Basic node 4',       x: 0.5,  y: 0.25, tier: '', note: '' },
  { node: 5, name: 'Node 5', type: 'basic', interval_min: 10, position: 'Basic node 5',       x: 0.88, y: 0.25, tier: '', note: '' }
];
export const NODE_COLUMNS = ['node', 'name', 'type', 'interval_min', 'position', 'x', 'y', 'tier', 'note'];

// The readings tab, exactly as the gateway's doPost writes it (never change the order).
export const READING_HEADERS = ['received_utc', 'node', 'reading_utc', 'temp_c', 'rh_pct', 'pressure_hpa',
  'lux', 'wind_ms', 'battery_v', 'boot', 'flags', 'sd_ok', 'rssi_dbm', 'snr_db', 'thi', 'thi_band',
  'co2_ppm', 'scd_temp_c', 'scd_rh_pct', 'wind_v', 'wind_gust_ms', 'revp_temp_c', 'nh3_v'];

// ---------- small helpers ----------
export function numOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  const n = parseFloat(String(v).replace(',', '.'));
  return isFinite(n) ? n : null;
}

// Date cell -> epoch ms. Accepts Date, epoch ms, ISO text, or Sheet display text
// ("29/11/2026 21:05:00" or "11/29/2026 21:05:00"; dayFirst decides which).
export function toMs(v, dayFirst) {
  if (v === null || v === undefined || v === '') return null;
  if (Object.prototype.toString.call(v) === '[object Date]') { const t = v.getTime(); return isFinite(t) ? t : null; }
  if (typeof v === 'number') return v > 1e11 ? v : v * 1000;
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {                    // ISO
    const t = Date.parse(s.length === 19 ? s + 'Z' : s);
    return isFinite(t) ? t : null;
  }
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) { const t = Date.parse(s); return isFinite(t) ? t : null; }
  const a = +m[1], b = +m[2];
  const day = dayFirst ? a : b, mon = dayFirst ? b : a;
  return Date.UTC(+m[3], mon - 1, day, +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
}

// Look at a column of "a/b/yyyy" dates and decide if they are day-first (UK) or month-first (US).
export function guessDayFirst(samples) {
  let dayFirst = 0, monthFirst = 0;
  for (let i = 0; i < samples.length; i++) {
    const m = String(samples[i] || '').match(/^(\d{1,2})\/(\d{1,2})\/\d{4}/);
    if (!m) continue;
    if (+m[1] > 12) dayFirst++;
    if (+m[2] > 12) monthFirst++;
  }
  return monthFirst > dayFirst ? false : true;            // default: UK style
}

export function pad2(n) { return (n < 10 ? '0' : '') + n; }
export function farmShift(ms) { return ms + FARM_UTC_OFFSET_H * HOUR_MS; }
export function farmDate(ms) {
  const d = new Date(farmShift(ms));
  return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
}
export function farmHour(ms) { return new Date(farmShift(ms)).getUTCHours(); }
export function farmDayStartMs(dateStr) {                    // 'YYYY-MM-DD' (farm) -> epoch ms of 00:00 farm time
  const p = dateStr.split('-');
  return Date.UTC(+p[0], +p[1] - 1, +p[2]) - FARM_UTC_OFFSET_H * HOUR_MS;
}
export function hourStart(ms) { return Math.floor(ms / HOUR_MS) * HOUR_MS; }
export function isoUtc(ms) { return ms === null || ms === undefined ? '' : new Date(ms).toISOString().replace('.000Z', 'Z'); }

// ---------- THI (same formula as the gateway's Sheet script) ----------
export function thiOf(t, rh) {
  if (t === null || rh === null) return null;
  const tw = t * Math.atan(0.151977 * Math.sqrt(rh + 8.313659)) + Math.atan(t + rh)
           - Math.atan(rh - 1.676331) + 0.00391838 * Math.pow(rh, 1.5) * Math.atan(0.023101 * rh)
           - 4.686035;
  const f = function (c) { return c * 9 / 5 + 32; };
  return Math.round((0.6 * f(t) + 0.4 * f(tw)) * 10) / 10;
}
export const BANDS = ['comfort', 'alert', 'danger', 'emergency'];
export function bandOf(thi) {
  if (thi === null) return null;
  return thi < LIMITS.thi.alert ? 'comfort' : thi <= LIMITS.thi.danger ? 'alert'
       : thi <= LIMITS.thi.emergency ? 'danger' : 'emergency';
}

// ---------- one reading ----------
// arr = a readings row in READING_HEADERS order (Sheet values, API JSON or CSV text).
export function recFromRow(arr, dayFirst) {
  const g = function (i) { return arr[i]; };
  const node = parseInt(g(1), 10);
  const recv = toMs(g(0), dayFirst);
  const read = toMs(g(2), dayFirst);
  const temp = numOrNull(g(3)), rh = numOrNull(g(4));
  let thi = numOrNull(g(14));
  if (thi === null) thi = thiOf(temp, rh);
  const t = read !== null && read > 1600000000000 ? read : recv;
  return {
    node: node, t: t, recv: recv, read: read,
    temp: temp, rh: rh, hpa: numOrNull(g(5)), lux: numOrNull(g(6)), wind: numOrNull(g(7)),
    batt: numOrNull(g(8)), boot: numOrNull(g(9)), flags: String(g(10) || '').replace(/[^A-Z]/g, ''),
    sdOk: String(g(11) || '').toLowerCase() !== 'no',
    rssi: numOrNull(g(12)), snr: numOrNull(g(13)), thi: thi, band: bandOf(thi),
    co2: numOrNull(g(16)), scdT: numOrNull(g(17)), scdRh: numOrNull(g(18)), windV: numOrNull(g(19)),
    gust: numOrNull(g(20)), revpT: numOrNull(g(21)),
    lag: (read !== null && recv !== null && read > 1600000000000) ? (recv - read) / 1000 : null
  };
}
export function recKey(r) { return r.node + '|' + r.t + '|' + (r.boot === null ? '' : r.boot); }

// ---------- hourly buckets ----------
// Variables summarised per node per hour: n, mean, min, max.
export const HOURLY_VARS = ['temp', 'rh', 'thi', 'hpa', 'lux', 'co2', 'scdT', 'scdRh', 'wind', 'gust', 'windV', 'revpT', 'batt', 'rssi', 'snr', 'lag'];
export const HOURLY_COUNTERS = ['rows', 'comfort', 'alert', 'danger', 'emergency', 'thiExcess', 'co2Over',
  'flagP', 'flagW', 'flagS', 'flagC', 'flagOther', 'sdFail'];
export const HOURLY_COLUMNS = (function () {
  const c = ['key', 'hour_utc', 'farm_date', 'farm_hour', 'node'];
  HOURLY_COUNTERS.forEach(function (k) { c.push(k); });
  HOURLY_VARS.forEach(function (v) { c.push(v + '_n', v + '_mean', v + '_min', v + '_max'); });
  return c;
})();

export function newBucket(node, hourMs) {
  const b = { node: node, hour: hourMs, c: {}, v: {} };
  HOURLY_COUNTERS.forEach(function (k) { b.c[k] = 0; });
  HOURLY_VARS.forEach(function (k) { b.v[k] = { n: 0, mean: 0, min: null, max: null }; });
  return b;
}
function addVal_(s, x) {
  if (x === null || x === undefined) return;
  s.n++; s.mean += (x - s.mean) / s.n;
  if (s.min === null || x < s.min) s.min = x;
  if (s.max === null || x > s.max) s.max = x;
}
export function addRecToBucket(b, r) {
  b.c.rows++;
  if (r.band) b.c[r.band]++;
  if (r.thi !== null) b.c.thiExcess += Math.max(0, r.thi - LIMITS.thi.alert);
  if (r.co2 !== null && r.co2 > LIMITS.co2.limit) b.c.co2Over++;
  const f = r.flags || '';
  if (f.indexOf('P') >= 0) b.c.flagP++;
  if (f.indexOf('W') >= 0) b.c.flagW++;
  if (f.indexOf('S') >= 0) b.c.flagS++;
  if (f.indexOf('C') >= 0) b.c.flagC++;
  if (/[BLAZ]/.test(f)) b.c.flagOther++;
  if (!r.sdOk) b.c.sdFail++;
  HOURLY_VARS.forEach(function (k) { addVal_(b.v[k], r[k]); });
}
export function mergeBuckets(a, b) {                       // a += b
  HOURLY_COUNTERS.forEach(function (k) { a.c[k] += b.c[k]; });
  HOURLY_VARS.forEach(function (k) {
    const x = a.v[k], y = b.v[k];
    if (!y.n) return;
    const n = x.n + y.n;
    x.mean = (x.mean * x.n + y.mean * y.n) / n; x.n = n;
    if (x.min === null || (y.min !== null && y.min < x.min)) x.min = y.min;
    if (x.max === null || (y.max !== null && y.max > x.max)) x.max = y.max;
  });
  return a;
}
function r4_(x) { return x === null || x === undefined ? '' : Math.round(x * 10000) / 10000; }
export function bucketToRow(b) {
  const row = [b.node + '|' + isoUtc(b.hour), isoUtc(b.hour), farmDate(b.hour), farmHour(b.hour), b.node];
  HOURLY_COUNTERS.forEach(function (k) { row.push(r4_(b.c[k])); });
  HOURLY_VARS.forEach(function (k) {
    const s = b.v[k];
    row.push(s.n, s.n ? r4_(s.mean) : '', s.n ? r4_(s.min) : '', s.n ? r4_(s.max) : '');
  });
  return row;
}
export function bucketFromRow(row, dayFirst) {
  const node = parseInt(row[4], 10);
  const b = newBucket(node, toMs(row[1], dayFirst));
  let i = 5;
  HOURLY_COUNTERS.forEach(function (k) { b.c[k] = numOrNull(row[i++]) || 0; });
  HOURLY_VARS.forEach(function (k) {
    const n = numOrNull(row[i]) || 0;
    b.v[k] = { n: n, mean: n ? numOrNull(row[i + 1]) : 0, min: n ? numOrNull(row[i + 2]) : null, max: n ? numOrNull(row[i + 3]) : null };
    i += 4;
  });
  return b;
}
// Group readings into hourly buckets. Returns { key: bucket }.
export function bucketize(recs) {
  const out = {};
  for (let i = 0; i < recs.length; i++) {
    const r = recs[i];
    if (!r || !isFinite(r.node) || r.t === null) continue;
    const h = hourStart(r.t), key = r.node + '|' + isoUtc(h);
    if (!out[key]) out[key] = newBucket(r.node, h);
    addRecToBucket(out[key], r);
  }
  return out;
}

// ---------- daily rows (built from the hourly buckets of one node and one farm day) ----------
export const DAILY_COLUMNS = ['key', 'farm_date', 'node', 'rows', 'expected', 'completeness_pct', 'hours_with_data',
  'temp_mean', 'temp_min', 'temp_max', 'rh_mean', 'rh_min', 'rh_max', 'thi_mean', 'thi_max',
  'h_comfort', 'h_alert', 'h_danger', 'h_emergency', 'heat_load_dh',
  'lux_max', 'co2_mean', 'co2_max', 'h_co2_over', 'wind_mean', 'wind_max', 'gust_max',
  'batt_min', 'batt_mean', 'rssi_mean', 'rssi_min', 'snr_mean', 'lag_mean_s',
  'flag_P', 'flag_W', 'flag_S', 'flag_C', 'flag_other', 'sd_fail'];

export function nodeInterval(nodeMeta, node) {
  for (let i = 0; i < (nodeMeta || []).length; i++) if (+nodeMeta[i].node === +node) return +nodeMeta[i].interval_min || 10;
  for (let j = 0; j < DEFAULT_NODES.length; j++) if (DEFAULT_NODES[j].node === +node) return DEFAULT_NODES[j].interval_min;
  return 10;
}

// buckets: hourly buckets of ONE node for ONE farm day. nowMs lets today's "expected" count be partial.
export function dailyRow(node, date, buckets, intervalMin, nowMs) {
  const tot = newBucket(node, farmDayStartMs(date));
  buckets.forEach(function (b) { mergeBuckets(tot, b); });
  const h = intervalMin / 60;
  const start = farmDayStartMs(date);
  let span = DAY_MS;
  if (nowMs && nowMs < start + DAY_MS) span = Math.max(0, nowMs - start);
  const expected = Math.round(span / (intervalMin * 60000));
  const v = tot.v, c = tot.c;
  const m = function (k) { return v[k].n ? r4_(v[k].mean) : ''; };
  const mn = function (k) { return v[k].n ? r4_(v[k].min) : ''; };
  const mx = function (k) { return v[k].n ? r4_(v[k].max) : ''; };
  return [node + '|' + date, date, node, c.rows, expected,
    expected ? Math.min(100, Math.round(1000 * c.rows / expected) / 10) : '', buckets.length,
    m('temp'), mn('temp'), mx('temp'), m('rh'), mn('rh'), mx('rh'), m('thi'), mx('thi'),
    r4_(c.comfort * h), r4_(c.alert * h), r4_(c.danger * h), r4_(c.emergency * h), r4_(c.thiExcess * h),
    mx('lux'), m('co2'), mx('co2'), r4_(c.co2Over * h), m('wind'), mx('wind'), mx('gust'),
    mn('batt'), m('batt'), m('rssi'), mn('rssi'), m('snr'), m('lag'),
    c.flagP, c.flagW, c.flagS, c.flagC, c.flagOther, c.sdFail];
}

// ---------- statistics ----------
export function mean(a) { let s = 0, n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== null && isFinite(a[i])) { s += a[i]; n++; } return n ? s / n : null; }
export function sd(a) {
  const m = mean(a); if (m === null) return null;
  let s = 0, n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== null && isFinite(a[i])) { s += (a[i] - m) * (a[i] - m); n++; }
  return n > 1 ? Math.sqrt(s / (n - 1)) : null;
}
export function quantile(a, q) {
  const b = a.filter(function (x) { return x !== null && isFinite(x); }).sort(function (x, y) { return x - y; });
  if (!b.length) return null;
  const pos = (b.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return b[lo] + (b[hi] - b[lo]) * (pos - lo);
}
export function pearson(x, y) {
  const px = [], py = [];
  for (let i = 0; i < x.length; i++) if (x[i] !== null && y[i] !== null && isFinite(x[i]) && isFinite(y[i])) { px.push(x[i]); py.push(y[i]); }
  if (px.length < 3) return { r: null, n: px.length };
  const mx = mean(px), my = mean(py);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < px.length; i++) { sxy += (px[i] - mx) * (py[i] - my); sxx += (px[i] - mx) * (px[i] - mx); syy += (py[i] - my) * (py[i] - my); }
  return { r: sxx && syy ? sxy / Math.sqrt(sxx * syy) : null, n: px.length };
}
export function linreg(x, y) {                               // least squares y = a + b x
  const px = [], py = [];
  for (let i = 0; i < x.length; i++) if (x[i] !== null && y[i] !== null && isFinite(x[i]) && isFinite(y[i])) { px.push(x[i]); py.push(y[i]); }
  if (px.length < 2) return null;
  const mx = mean(px), my = mean(py);
  let sxy = 0, sxx = 0;
  for (let i = 0; i < px.length; i++) { sxy += (px[i] - mx) * (py[i] - my); sxx += (px[i] - mx) * (px[i] - mx); }
  if (!sxx) return null;
  const b = sxy / sxx;
  return { a: my - b * mx, b: b, n: px.length };
}

// Individuals / moving-range control chart (Montgomery): limits from the average moving range.
export function imrChart(vals) {
  const x = vals.filter(function (v) { return v !== null && isFinite(v); });
  if (x.length < 3) return null;
  const mr = [];
  for (let i = 1; i < x.length; i++) mr.push(Math.abs(x[i] - x[i - 1]));
  const cl = mean(x), mrBar = mean(mr), sigma = mrBar / 1.128;
  const res = { cl: cl, ucl: cl + 3 * sigma, lcl: cl - 3 * sigma, mrBar: mrBar, mrUcl: 3.267 * mrBar, sigma: sigma, signals: [] };
  // Rule 1: a point beyond 3 sigma. Rule 2: 9 points in a row on one side of the centre line.
  let run = 0, side = 0;
  for (let j = 0; j < vals.length; j++) {
    const v = vals[j];
    if (v === null || !isFinite(v)) continue;
    if (v > res.ucl || v < res.lcl) res.signals.push({ i: j, rule: 1 });
    const s = v > cl ? 1 : v < cl ? -1 : 0;
    run = (s !== 0 && s === side) ? run + 1 : 1; side = s;
    if (run === 9) res.signals.push({ i: j, rule: 2 });
  }
  return res;
}
// Process performance against specification limits (Pp/Ppk: overall sigma, no rational subgroups).
export function capability(vals, lsl, usl) {
  const x = vals.filter(function (v) { return v !== null && isFinite(v); });
  if (x.length < 5) return null;
  const m = mean(x), s = sd(x);
  let out = 0;
  x.forEach(function (v) { if ((lsl !== null && v < lsl) || (usl !== null && v > usl)) out++; });
  const ppu = usl !== null && s ? (usl - m) / (3 * s) : null;
  const ppl = lsl !== null && s ? (m - lsl) / (3 * s) : null;
  return { n: x.length, mean: m, sd: s, pp: (usl !== null && lsl !== null && s) ? (usl - lsl) / (6 * s) : null,
           ppu: ppu, ppl: ppl, ppk: ppu === null ? ppl : ppl === null ? ppu : Math.min(ppu, ppl),
           pctOut: 100 * out / x.length };
}

// ---------- plain-English alerts for one node's latest reading ----------
// meta = node row from the nodes tab; returns [{level:'bad'|'warn'|'info', node, title, fix}]
export function alertsFor(r, meta, nowMs) {
  const out = [];
  if (!r) return out;
  const node = r.node, interval = (meta && +meta.interval_min) || nodeInterval(null, node);
  const ageMin = (nowMs - (r.recv || r.t)) / 60000;
  const push = function (level, title, fix) { out.push({ level: level, node: node, title: title, fix: fix }); };
  if (ageMin > 3 * interval + 10) {
    push(ageMin > 60 ? 'bad' : 'warn', 'No reading for ' + fmtAge_(ageMin),
      'Check the gateway is on and the node\'s screen (press PRG). Dead for over an hour: unplug 10 s and plug back in.');
    return out;                                            // the rest would be stale
  }
  const f = r.flags || '';
  if (f.indexOf('P') >= 0) push('info', 'On battery: power cut', 'Nothing to do. It switches back to mains by itself.');
  if (f.indexOf('W') >= 0) push('warn', 'Wind sensor has no 12 V', 'Check the 12 V adapter and socket. Still W after a few minutes: swap to the spare adapter.');
  if (f.indexOf('S') >= 0) push('warn', 'CO₂ sensor not answering', 'Unplug the 12 V, push the CO₂ plug back on (red mark to red mark), plug back in.');
  if (f.indexOf('C') >= 0) push('info', 'Clock problem', 'Tell Charles. The readings are still fine.');
  if (f.indexOf('B') >= 0) push('warn', 'Temperature/humidity sensor missing', 'Tell Charles.');
  if (f.indexOf('L') >= 0) push('info', 'Light sensor missing', 'Tell Charles.');
  if (f.indexOf('A') >= 0) push('warn', 'Wind converter missing', 'Tell Charles.');
  if (!r.sdOk) push('warn', 'SD card not saving', 'Readings still reach the Sheet. Tell Charles.');
  if (r.batt !== null && (!meta || meta.type !== 'vent') && r.batt < LIMITS.batt.low)
    push(r.batt < LIMITS.batt.critical ? 'bad' : 'warn', 'Battery low (' + r.batt.toFixed(2) + ' V)', 'Swap in a charged 18650.');
  if (r.rssi !== null && r.rssi < LIMITS.rssi.weak) push('info', 'Weak radio signal (' + Math.round(r.rssi) + ' dBm)', 'Raise the gateway antenna or move the gateway closer.');
  if (r.band === 'emergency') push('bad', 'Heat stress: EMERGENCY (THI ' + r.thi + ')', 'Open curtains, run fans/sprinklers, check water.');
  else if (r.band === 'danger') push('warn', 'Heat stress: danger (THI ' + r.thi + ')', 'Increase airflow, check water.');
  if (r.co2 !== null && r.co2 > LIMITS.co2.limit) push('warn', 'CO₂ high (' + Math.round(r.co2) + ' ppm)', 'Improve ventilation: open curtains/vents.');
  return out;
}
function fmtAge_(min) {
  if (min < 90) return Math.round(min) + ' min';
  if (min < 48 * 60) return Math.round(min / 60) + ' h';
  return Math.round(min / 1440) + ' days';
}
