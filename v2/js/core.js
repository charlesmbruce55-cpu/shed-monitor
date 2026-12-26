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
  // Breed: ISA Brown (Hendrix Genetics). Sources and reasoning: research/literature/isa-brown-thresholds.md
  temp: { lsl: 18, usl: 24, stress: 27, severe: 32, emergency: 35 }, // 18 = critical temp (Hendrix); ISA target <=24.4 C; >27 C appetite falls (ISA guide); >32 C serious; >35 C prostration
  rh:   { lsl: 40, usl: 70 },
  co2:  { limit: 3000, isa: 2500, baseline: 425 },    // 3000 = Red Tractor EW.HF.2.d / EU 2007/43 (legal-style limit, used by the Sheet); 2500 = ISA guide maximum; outdoor ~425
  wind: { target: 1.8, good: 2.0 },                   // m/s at bird level in hot weather (Hy-Line)
  lux:  { target: 40, low: 5, high: 50 },              // ISA Brown guide: keep ~40 lux in open-sided houses (5-10 lux only in dark houses)
  batt: { low: 3.5, critical: 3.4 },
  rssi: { weak: -115 }
};

// Default node list; the "nodes" tab in the Sheet overrides it (positions, names).
export const DEFAULT_NODES = [
  // positions from Dad's sketch of House 1 (8 Dec 2026). x = along the house (0 = end the air comes in, 1 = end it flows to),
  // y = across (0 = the row-1 wall, 1 = the far wall). Type 'outside' = hung outside the shed (a measured outside reference).
  { node: 1, name: 'Vent 1', type: 'vent',  interval_min: 5,  position: 'Side aisle by the far wall (next to row 4), about halfway along', x: 0.54, y: 0.94, tier: '', note: '' },
  { node: 2, name: 'Vent 2', type: 'vent',  interval_min: 5,  position: 'Centre aisle (rows 2–3), about halfway along',                 x: 0.55, y: 0.495, tier: '', note: '' },
  { node: 3, name: 'Node 3 (outside)', type: 'outside', interval_min: 10, position: 'Outside the shed, by the corner at the downwind end (for now)', x: null, y: null, tier: '', note: '' },
  { node: 4, name: 'Node 4', type: 'basic', interval_min: 10, position: 'Centre aisle (rows 2–3), near the downwind end',             x: 0.90, y: 0.495, tier: '', note: '' },
  { node: 5, name: 'Node 5', type: 'basic', interval_min: 10, position: 'Centre aisle (rows 2–3), about two-thirds along',            x: 0.71, y: 0.495, tier: '', note: '' }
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

// Readings outside this range are sensor faults, not weather (Zimbabwe layer shed, °C).
export const PLAUSIBLE = { temp: [-10, 60] };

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
  return cleanRec({
    node: node, t: t, recv: recv, read: read,
    temp: temp, rh: rh, hpa: numOrNull(g(5)), lux: numOrNull(g(6)), wind: numOrNull(g(7)),
    batt: numOrNull(g(8)), boot: numOrNull(g(9)), flags: String(g(10) || '').replace(/[^A-Z]/g, ''),
    sdOk: String(g(11) || '').toLowerCase() !== 'no',
    rssi: numOrNull(g(12)), snr: numOrNull(g(13)), thi: thi, band: bandOf(thi),
    co2: numOrNull(g(16)), scdT: numOrNull(g(17)), scdRh: numOrNull(g(18)), windV: numOrNull(g(19)),
    gust: numOrNull(g(20)), revpT: numOrNull(g(21)),
    lag: (read !== null && recv !== null && read > 1600000000000) ? (recv - read) / 1000 : null
  });
}
// A corrupted BME280 read (seen on Vent 2, 15 Dec 14:40 farm: 182.7 °C, 100 %RH) is impossible in a layer shed:
// drop its temperature, humidity and THI and mark the reading X, so it can't distort maxima, means or alarms.
// Also applied to readings already saved in the browser before this rule existed.
export function cleanRec(r) {
  if (r && r.temp !== null && r.temp !== undefined && (r.temp < PLAUSIBLE.temp[0] || r.temp > PLAUSIBLE.temp[1])) {
    r.temp = null; r.rh = null; r.thi = null; r.band = bandOf(null);
    if ((r.flags || '').indexOf('X') < 0) r.flags = (r.flags || '') + 'X';
  }
  return r;
}
// Server hourly summaries made before the rule: an hour whose temperature range is impossible loses its T/RH/THI stats.
export function cleanBucket(b) {
  const t = b && b.v && b.v.temp;
  if (t && t.n && ((t.max !== null && t.max > PLAUSIBLE.temp[1]) || (t.min !== null && t.min < PLAUSIBLE.temp[0]))) {
    ['temp', 'rh', 'thi'].forEach(function (k) { b.v[k] = { n: 0, mean: 0, min: null, max: null }; });
  }
  return b;
}
// A reading without its own time (node clock lost) is keyed by arrival, because retimeBursts may move its t.
export function recKey(r) { return r.node + '|' + (r.read === null && r.recv ? r.recv : r.t) + '|' + (r.boot === null ? '' : r.boot); }
// After an outage the gateway sends its saved readings in one burst. A node that has lost its clock is timed by arrival,
// so count back from the next reading with the node's reading counter instead (same rule as load_raw in tools/daily_check.py).
export function retimeBursts(recs) {
  const by = {};
  recs.forEach(function (r) { if (r.read === null && r.recv && r.boot !== null) (by[r.node] = by[r.node] || []).push(r); });
  Object.keys(by).forEach(function (n) {
    const step = (+n === 1 || +n === 2 ? 5 : 10) * 60000;
    const g = by[n].sort(function (a, b) { return a.recv - b.recv || a.boot - b.boot; });
    let moved = false;
    for (let i = g.length - 1; i >= 0; i--) {
      g[i].t = g[i].recv;
      if (i === g.length - 1) continue;
      const gap = g[i + 1].recv - g[i].recv, d = g[i + 1].boot - g[i].boot;
      moved = gap < 0.8 * step && d >= 0 && d < 2000 && (d * step > gap + 90000 || (d === 0 && moved));
      if (moved) g[i].t = g[i + 1].t - step * d;
    }
  });
  return recs;
}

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
  if (/[BLAZX]/.test(f)) b.c.flagOther++;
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

// ---------- outside weather (Open-Meteo: free for non-commercial use, data CC BY 4.0) ----------
// One row per UTC hour. Temperature, humidity, dew point and wind are the values AT that hour;
// solar radiation and rain are the totals/means of the hour ENDING then (Open-Meteo convention).
export const WEATHER_COLUMNS = ['hour_utc', 'farm_date', 'farm_hour', 'kind', 'temp_c', 'rh_pct', 'dew_c', 'wind_ms',
  'cloud_pct', 'solar_wm2', 'rain_mm', 'thi', 'fetched_utc'];
export const WEATHER_HOURLY = 'temperature_2m,relative_humidity_2m,dew_point_2m,wind_speed_10m,cloud_cover,shortwave_radiation,precipitation';
export const SHED_MODEL_MIN_HOURS = 72;
export function weatherUrl(lat, lon, pastDays, forecastDays) {
  return 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&hourly=' + WEATHER_HOURLY +
    '&wind_speed_unit=ms&timezone=GMT&past_days=' + pastDays + '&forecast_days=' + forecastDays;
}
// Open-Meteo JSON -> weather rows (WEATHER_COLUMNS order). Hours up to now are 'past', later ones 'forecast'.
export function weatherRows(json, nowMs) {
  const h = json && json.hourly;
  if (!h || !h.time) return [];
  const col = function (k, i) { return h[k] ? numOrNull(h[k][i]) : null; };
  const out = [], fetched = isoUtc(nowMs);
  for (let i = 0; i < h.time.length; i++) {
    const ms = Date.parse(String(h.time[i]).slice(0, 16) + ':00Z');
    if (!isFinite(ms)) continue;
    const t = col('temperature_2m', i), rh = col('relative_humidity_2m', i);
    out.push([isoUtc(ms), farmDate(ms), farmHour(ms), ms <= nowMs ? 'past' : 'forecast', t, rh, col('dew_point_2m', i),
      col('wind_speed_10m', i), col('cloud_cover', i), col('shortwave_radiation', i), col('precipitation', i), thiOf(t, rh), fetched]);
  }
  return out;
}
// one weather row (any source: Sheet values, API JSON) -> object
export function weatherRec(cols, row) {
  const g = function (c) { const i = cols.indexOf(c); return i < 0 ? null : row[i]; };
  const t = toMs(g('hour_utc'), true);
  if (t === null) return null;
  return { t: t, kind: String(g('kind') || ''), temp: numOrNull(g('temp_c')), rh: numOrNull(g('rh_pct')), dew: numOrNull(g('dew_c')),
    wind: numOrNull(g('wind_ms')), cloud: numOrNull(g('cloud_pct')), solar: numOrNull(g('solar_wm2')), rain: numOrNull(g('rain_mm')) };
}
// Outside conditions matched to a shed hourly bucket [H, H+1): average of the values at H and H+1,
// and the solar/rain of the hour ending at H+1. wmap: Map(ms -> weatherRec).
export function outsideForHour(wmap, H) {
  const a = wmap.get(H), b = wmap.get(H + HOUR_MS);
  if (!a || !b || a.temp === null || b.temp === null) return null;
  const avg = function (k) { return a[k] === null || b[k] === null ? null : (a[k] + b[k]) / 2; };
  return { temp: avg('temp'), rh: avg('rh'), dew: avg('dew'), wind: avg('wind'), solar: b.solar, rain: b.rain,
    past: a.kind === 'past' && b.kind === 'past' };
}
// Magnus formula (Alduchov & Eskridge 1996 constants)
export function dewPoint(t, rh) {
  if (t === null || rh === null || rh <= 0) return null;
  const g = Math.log(rh / 100) + 17.625 * t / (243.04 + t);
  return 243.04 * g / (17.625 - g);
}
export function rhFromDew(t, dew) {
  if (t === null || dew === null) return null;
  return Math.max(1, Math.min(100, 100 * Math.exp(17.625 * dew / (243.04 + dew) - 17.625 * t / (243.04 + t))));
}
// Ordinary least squares, y = X b (X rows include the leading 1). Small ridge term keeps it solvable.
export function ols(X, y) {
  const k = X[0].length, n = X.length;
  if (n <= k) return null;
  const A = [], v = [];
  for (let i = 0; i < k; i++) { A.push(new Array(k).fill(0)); v.push(0); }
  for (let r = 0; r < n; r++) for (let i = 0; i < k; i++) { v[i] += X[r][i] * y[r]; for (let j = 0; j < k; j++) A[i][j] += X[r][i] * X[r][j]; }
  for (let i = 1; i < k; i++) A[i][i] += 1e-6 * (A[i][i] || 1);
  for (let c = 0; c < k; c++) {                              // Gauss-Jordan with partial pivoting
    let p = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null;
    let t = A[c]; A[c] = A[p]; A[p] = t; t = v[c]; v[c] = v[p]; v[p] = t;
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let j = c; j < k; j++) A[r][j] -= f * A[c][j];
      v[r] -= f * v[c];
    }
  }
  const b = v.map(function (x, i) { return x / A[i][i]; });
  const my = mean(y);
  let ssr = 0, sst = 0;
  for (let r = 0; r < n; r++) { let f = 0; for (let i = 0; i < k; i++) f += X[r][i] * b[i]; ssr += (y[r] - f) * (y[r] - f); sst += (y[r] - my) * (y[r] - my); }
  return { b: b, n: n, r2: sst ? 1 - ssr / sst : null, rmse: Math.sqrt(ssr / n) };
}
// Learn how the shed's temperature follows the outside weather.
//   shed: Map(H -> { temp, dew }) shed-average hourly means; wmap: Map(ms -> weatherRec)
//   shed T(H) = a + b * outside T(H - lag) + c * sun(H - lag)/100 + d * wind(H)
// Each lag from 0 to maxLag hours is fitted; the one that explains the shed best (highest R²) is kept.
export function fitShedModel(shed, wmap, opts) {
  opts = opts || {};
  const maxLag = opts.maxLag === undefined ? 4 : opts.maxLag;
  const Hs = Array.from(shed.keys()).sort(function (a, b) { return a - b; });
  const outCache = new Map();
  const out = function (H) { if (!outCache.has(H)) outCache.set(H, outsideForHour(wmap, H)); return outCache.get(H); };
  const lags = [];
  let best = null;
  for (let L = 0; L <= maxLag; L++) {
    const X = [], y = [], dd = [], used = [];
    Hs.forEach(function (H) {
      const o = out(H - L * HOUR_MS), o0 = out(H), s = shed.get(H);
      if (!o || !o0 || !o.past || !o0.past || s.temp === null || o.temp === null || o.solar === null || o0.wind === null) return;
      X.push([1, o.temp, o.solar / 100, o0.wind]); y.push(s.temp); used.push(H);
      if (s.dew !== null && o0.dew !== null) dd.push(s.dew - o0.dew);
    });
    const f = y.length >= SHED_MODEL_MIN_HOURS ? ols(X, y) : null;
    lags.push({ lag: L, n: y.length, r2: f ? f.r2 : null, rmse: f ? f.rmse : null });
    if (f && (!best || f.r2 > best.f.r2 + 1e-4)) best = { L: L, f: f, dd: dd, used: used };
  }
  if (!best) return { ready: false, n: Math.max.apply(null, lags.map(function (l) { return l.n; })), lag: null, lags: lags, minHours: SHED_MODEL_MIN_HOURS };
  const f = best.f;
  return { ready: true, n: f.n, lag: best.L, lags: lags, minHours: SHED_MODEL_MIN_HOURS, a: f.b[0], b: f.b[1], c: f.b[2], d: f.b[3],
    r2: f.r2, rmse: f.rmse, dewOffset: best.dd.length ? mean(best.dd) : 0, from: best.used[0], to: best.used[best.used.length - 1] };
}
// Predicted shed-average conditions for hour bucket H (works for forecast hours too).
export function predictShed(m, wmap, H) {
  if (!m || !m.ready) return null;
  const o = outsideForHour(wmap, H - m.lag * HOUR_MS), o0 = outsideForHour(wmap, H);
  if (!o || !o0 || o.temp === null || o.solar === null || o0.wind === null) return null;
  const temp = m.a + m.b * o.temp + m.c * o.solar / 100 + m.d * o0.wind;
  const rh = o0.dew === null ? null : rhFromDew(temp, o0.dew + m.dewOffset);
  return { temp: temp, rh: rh, thi: rh === null ? null : thiOf(temp, rh), outside: o0 };
}
