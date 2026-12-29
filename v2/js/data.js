// Data layer: talks to the Sheet's read-only JSON link (API mode) or, until that is set up,
// reads the published CSV (CSV mode). Keeps what it has downloaded in the browser (IndexedDB)
// so a refresh only fetches what is new.
import * as C from './core.js';

const LS_KEY = 'shedmon2_config';
const HOURLY_COLS = ['key', 'hour_utc', 'node'].concat(C.HOURLY_COUNTERS,
  ['temp_n', 'temp_mean', 'temp_min', 'temp_max', 'rh_n', 'rh_mean', 'rh_min', 'rh_max', 'thi_n', 'thi_mean', 'thi_max',
   'hpa_n', 'hpa_mean', 'lux_n', 'lux_mean', 'lux_max', 'co2_n', 'co2_mean', 'co2_max', 'wind_n', 'wind_mean', 'wind_max',
   'gust_n', 'gust_max', 'batt_n', 'batt_mean', 'batt_min', 'rssi_n', 'rssi_mean', 'rssi_min', 'snr_n', 'snr_mean', 'lag_n', 'lag_mean']);
const RAW_KEEP_H = 50;

// ---------- config ----------
export async function loadConfig() {
  let base = {};
  try { base = await (await fetch('config.json', { cache: 'no-store' })).json(); } catch (e) { base = {}; }
  let local = {};
  try { local = JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch (e) { local = {}; }
  Object.keys(local).forEach((k) => { if (local[k] === '' || local[k] === null) delete local[k]; });   // blank = use the site's setting
  // only the data links can be changed in the browser; each shed's dates, layout and limits always come from config.json
  const links = {}; ['apiUrl', 'csvUrl'].forEach((k) => { if (local[k]) links[k] = local[k]; });
  return Object.assign({ apiUrl: '', csvUrl: '', sites: [] }, base, links);
}
// ---------- sheds ("sites" in config.json): where the sensors were, and when ----------
export function farmTextMs(txt) {                      // "YYYY-MM-DD" or "YYYY-MM-DD HH:MM" (farm time) -> ms, or null
  const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(String(txt || '').trim());
  return m ? C.farmDayStartMs(m[1]) + ((+m[2] || 0) * 60 + (+m[3] || 0)) * 60000 : null;
}
export function siteRange(site) {
  const a = farmTextMs(site.startDate), b = farmTextMs(site.endDate);
  return { from: a === null ? 0 : a, to: b === null ? Infinity : b + 59999 };
}
export function makeStore(cfg, site) {
  const c = Object.assign({}, cfg, site);
  return site.frozen ? new FrozenStore(c) : new Store(c);
}
export function saveConfig(over) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(over)); } catch (e) { /* private mode */ }
}

// ---------- tiny IndexedDB key-value store ----------
function idb() {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open('shedmon2', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('kv');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (e) { resolve(null); }
  });
}
async function kvGet(key) {
  const db = await idb(); if (!db) return null;
  return new Promise((res) => { try { const r = db.transaction('kv').objectStore('kv').get(key); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); } catch (e) { res(null); } });
}
async function kvSet(key, val) {
  const db = await idb(); if (!db) return;
  return new Promise((res) => { try { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(val, key); tx.oncomplete = () => res(); tx.onerror = () => res(); } catch (e) { res(); } });
}

// ---------- helpers ----------
export function parseCSV(text) {
  const rows = []; let i = 0, field = '', row = [], q = false;
  const t = text.replace(/\r\n?/g, '\n');
  while (i < t.length) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { field += '"'; i++; } else q = false; } else field += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
    i++;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}
function bucketFromNamed(cols, row) {
  const ix = {}; cols.forEach((c, i) => { ix[c] = i; });
  const g = (c) => (ix[c] === undefined ? null : C.numOrNull(row[ix[c]]));
  const b = C.newBucket(+row[ix.node], C.toMs(row[ix.hour_utc], true));
  C.HOURLY_COUNTERS.forEach((k) => { b.c[k] = g(k) || 0; });
  C.HOURLY_VARS.forEach((v) => {
    const n = g(v + '_n') || 0;
    b.v[v] = { n, mean: n ? g(v + '_mean') : 0, min: n ? g(v + '_min') : null, max: n ? g(v + '_max') : null };
  });
  return b;
}
function objFromRow(cols, row) { const o = {}; cols.forEach((c, i) => { o[c] = row[i]; }); return o; }
function dailyObj(cols, row) {
  const o = objFromRow(cols, row);
  C.DAILY_COLUMNS.forEach((c) => { if (c !== 'key' && c !== 'farm_date') o[c] = C.numOrNull(o[c]); });
  o.farm_date = String(o.farm_date).slice(0, 10);
  // server daily rows made before the PLAUSIBLE rule: an impossible max/min can't be repaired here, so hide it
  if ((o.temp_max !== null && o.temp_max > C.PLAUSIBLE.temp[1]) || (o.temp_min !== null && o.temp_min < C.PLAUSIBLE.temp[0])) {
    Object.keys(o).forEach((k) => { if (/^(temp|rh|thi)_/.test(k)) o[k] = null; });
  }
  return o;
}
function powerEvents(recs) {
  const state = {}, out = [];
  recs.slice().sort((a, b) => a.t - b.t).forEach((r) => {
    const on = (r.flags || '').indexOf('P') >= 0;
    if (on !== !!state[r.node]) {
      out.push({ t: r.t, node: r.node, kind: on ? 'power_cut' : 'power_back', note: on ? 'Mains off: running on battery' : 'Mains back', source: 'auto' });
      state[r.node] = on;
    }
  });
  return out;
}

// ---------- the store ----------
export class Store {
  constructor(cfg) {
    this.cfg = cfg;
    this.mode = cfg.apiUrl ? 'api' : (cfg.csvUrl ? 'csv' : 'none');
    this.nodes = (cfg.nodes || C.DEFAULT_NODES).slice();   // the shed's own list; the Sheet's nodes tab is not used
    this.range = siteRange(cfg);
    this.frozen = false;
    this.raw = [];                 // recent readings (API: ~48 h; CSV: everything)
    this.rawKeys = new Set();
    this.hourly = new Map();       // key -> bucket (server summaries)
    this.hourlyFrom = null;        // earliest farm date loaded
    this.daily = [];               // daily objects
    this.events = [];
    this.statusRecs = [];          // latest reading per node
    this.weather = new Map();      // hour ms -> outside weather (API mode only)
    this.weatherFrom = null; this.lastWeather = ''; this.weatherError = '';
    this.lastBuild = '';
    this.lastOk = 0; this.lastError = '';
    this.t = { status: 0, hourly: 0, daily: 0, events: 0, csv: 0, weather: 0 };
    this.bytes = 0;
  }

  // ----- API calls -----
  async api(params) {
    const url = this.cfg.apiUrl + (this.cfg.apiUrl.indexOf('?') >= 0 ? '&' : '?') + new URLSearchParams(params).toString();
    const res = await fetch(url, { cache: 'no-store', redirect: 'follow' });
    const text = await res.text();
    this.bytes += text.length;
    let j;
    try { j = JSON.parse(text); } catch (e) { throw new Error('The API link did not return data (is it the /exec link, deployed as a new version?)'); }
    if (!j.ok) throw new Error(j.error || 'API error');
    return j;
  }

  async restore() {
    const c = await kvGet('cache');
    if (!c || c.apiUrl !== this.cfg.apiUrl || c.mode !== this.mode || c.v !== 2) return false;
    this.raw = (c.raw || []).map(C.cleanRec); this.rawKeys = new Set(this.raw.map(C.recKey));
    this.hourly = new Map((c.hourly || []).map((b) => [b.node + '|' + C.isoUtc(b.hour), C.cleanBucket(b)]));
    this.hourlyFrom = c.hourlyFrom || null;
    this.daily = (c.daily || []).map((o) => ((o.temp_max > C.PLAUSIBLE.temp[1] || o.temp_min < C.PLAUSIBLE.temp[0]) ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, /^(temp|rh|thi)_/.test(k) ? null : v])) : o)); this.events = c.events || [];
    this.statusRecs = c.statusRecs || []; this.lastBuild = c.lastBuild || '';
    this.lastOk = c.lastOk || 0;
    this.weather = new Map((c.weather || []).map((w) => [w.t, w])); this.weatherFrom = c.weatherFrom || null; this.lastWeather = c.lastWeather || '';
    this.clip();
    return true;
  }
  async persist() {
    await kvSet('cache', { v: 2, apiUrl: this.cfg.apiUrl, mode: this.mode, nodes: this.nodes, raw: this.raw,
      hourly: Array.from(this.hourly.values()), hourlyFrom: this.hourlyFrom, daily: this.daily, events: this.events,
      statusRecs: this.statusRecs, lastBuild: this.lastBuild, lastOk: this.lastOk,
      weather: Array.from(this.weather.values()), weatherFrom: this.weatherFrom, lastWeather: this.lastWeather });
  }

  addRaw(recs) {
    let added = 0;
    recs.forEach((r) => {
      if (!isFinite(r.node) || r.t === null) return;
      const k = C.recKey(r);
      if (this.rawKeys.has(k)) return;
      this.rawKeys.add(k); this.raw.push(r); added++;
    });
    if (added) { C.retimeBursts(this.raw); this.raw.sort((a, b) => a.t - b.t); }
    return added;
  }

  // Keep only what was measured in this shed: the Sheet holds the readings of every shed the sensors have been in.
  clip() {
    const { from, to } = this.range, ok = (t) => t !== null && t >= from && t <= to;
    const day0 = C.farmDate(from);
    this.raw = this.raw.filter((r) => ok(r.t)); this.rawKeys = new Set(this.raw.map(C.recKey));
    this.hourly.forEach((b, k) => { if (b.hour < C.hourStart(from) || b.hour > to) this.hourly.delete(k); });
    if (from) this.daily = this.daily.filter((d) => d.farm_date > day0 || (d.farm_date === day0 && this.frozen));  // the moving day is part one shed, part the other
    this.events = this.events.filter((e) => ok(e.t));
    this.statusRecs = this.statusRecs.filter((r) => ok(r.t));
  }

  // Refresh what's due. needFromDate = earliest farm date the current view wants hourly data for.
  async refresh(needFromDate, force) {
    const now = Date.now();
    try {
      if (this.mode === 'api') await this.refreshApi(now, needFromDate, force);
      else if (this.mode === 'csv') await this.refreshCsv(now, force);
      this.clip();
      this.lastOk = now; this.lastError = ''; this.live = true;   // live = fetched since the page was opened, not just the saved copy
      this.persist();
    } catch (e) {
      this.lastError = e.message || String(e);
      throw e;
    }
  }

  async refreshApi(now, needFromDate, force) {
    const jobs = [];
    jobs.push(this.api({ view: 'status' }).then((j) => {
      this.statusRecs = j.rows.map((r) => C.recFromRow(r, true));
      this.lastBuild = j.lastBuild || '';
      this.t.status = now;
    }));
    // raw: last 48 h once, then only rows newer than the newest we have
    const newest = this.raw.reduce((m, r) => Math.max(m, r.recv || 0), 0);
    if (!this.raw.length || now - newest > 40 * C.HOUR_MS) {
      jobs.push(this.api({ view: 'recent', hours: 48 }).then((j) => { this.raw = []; this.rawKeys = new Set(); this.addRaw(j.rows.map((r) => C.recFromRow(r, true))); }));
    } else {
      jobs.push(this.api({ view: 'since', t: C.isoUtc(newest) }).then((j) => { this.addRaw(j.rows.map((r) => C.recFromRow(r, true))); }));
    }
    // hourly: back-fill to the needed date once, then just the last 2 days every 10 min
    const today = C.farmDate(now);
    const need = needFromDate || C.farmDate(now - 8 * C.DAY_MS);
    const fetchHourly = (from, to) => this.api({ view: 'hourly', from, to, cols: HOURLY_COLS.join(',') }).then((j) => {
      j.rows.forEach((r) => { const b = C.cleanBucket(bucketFromNamed(j.columns, r)); this.hourly.set(b.node + '|' + C.isoUtc(b.hour), b); });
    });
    if (!this.hourlyFrom || need < this.hourlyFrom) {
      jobs.push(fetchHourly(need, this.hourlyFrom || today).then(() => { this.hourlyFrom = need; this.t.hourly = now; }));
    } else if (force || now - this.t.hourly > 10 * 60000) {
      jobs.push(fetchHourly(C.farmDate(now - 2 * C.DAY_MS), today).then(() => { this.t.hourly = now; }));
    }
    if (force || now - this.t.daily > 15 * 60000 || !this.daily.length) jobs.push(this.api({ view: 'daily' }).then((j) => {
      this.daily = j.rows.map((r) => dailyObj(j.columns, r));
      this.t.daily = now;
    }));
    if (force || now - this.t.events > 30 * 60000) jobs.push(this.api({ view: 'events' }).then((j) => {
      this.t.events = now;
      this.events = j.rows.map((r) => { const o = objFromRow(j.columns, r); return { t: C.toMs(o.time_utc, true), node: +o.node || null, kind: o.kind, note: o.note, source: o.source }; });
    }));
    // outside weather: back-fill once, then the last 3 days + forecast every 20 min. A failure here
    // (e.g. the weather view not deployed yet) must not stop the rest of the dashboard.
    const fetchWeather = (from) => this.api({ view: 'weather', from }).then((j) => {
      j.rows.forEach((r) => { const w = C.weatherRec(j.columns, r); if (w) this.weather.set(w.t, w); });
      this.lastWeather = j.lastWeather || ''; this.weatherError = ''; return true;
    }).catch((e) => { this.weatherError = e.message || String(e); return false; });
    if (!this.weatherFrom || need < this.weatherFrom) {
      jobs.push(fetchWeather(need).then((good) => { if (good) this.weatherFrom = need; this.t.weather = now; }));
    } else if (force || now - this.t.weather > 20 * 60000) {
      jobs.push(fetchWeather(C.farmDate(now - 3 * C.DAY_MS)).then(() => { this.t.weather = now; }));
    }
    await Promise.all(jobs);
    const cutoff = now - RAW_KEEP_H * C.HOUR_MS;
    this.raw = this.raw.filter((r) => r.t >= cutoff);
    this.rawKeys = new Set(this.raw.map(C.recKey));
  }

  async refreshCsv(now, force) {
    if (!force && now - this.t.csv < 4 * 60000 && this.raw.length) return;
    const res = await fetch(this.cfg.csvUrl, { cache: 'no-store' });
    const text = await res.text();
    this.bytes += text.length;
    const rows = parseCSV(text);
    if (!rows.length) throw new Error('The published CSV is empty');
    const head = rows[0].map((h) => h.trim());
    const pos = C.READING_HEADERS.map((h) => head.indexOf(h));
    if (pos[1] < 0) throw new Error('That CSV does not look like the readings tab');
    const body = rows.slice(1).filter((r) => r.length > 2 && r[pos[1]] !== '');
    const dayFirst = C.guessDayFirst(body.slice(-500).map((r) => r[pos[0]]));
    this.raw = []; this.rawKeys = new Set();
    this.addRaw(body.map((r) => C.recFromRow(pos.map((p) => (p >= 0 ? r[p] : '')), dayFirst)));
    // everything else is worked out here in the browser
    const buckets = C.bucketize(this.raw);
    this.hourly = new Map(Object.keys(buckets).map((k) => [k, buckets[k]]));
    this.hourlyFrom = this.raw.length ? C.farmDate(this.raw[0].t) : null;
    this.daily = dailyFromBuckets(Array.from(this.hourly.values()), this.nodes, now);
    const last = {};
    this.raw.forEach((r) => { if (!last[r.node] || r.recv > last[r.node].recv) last[r.node] = r; });
    this.statusRecs = Object.values(last);
    this.events = powerEvents(this.raw);
    this.t.csv = now;
  }

  // ----- what the pages use -----
  nodeList() {
    const known = new Map(this.nodes.map((n) => [+n.node, n]));
    this.statusRecs.forEach((r) => { if (!this.cfg.nodes && !known.has(r.node) && r.node < 18) known.set(r.node, { node: r.node, name: 'Node ' + r.node, type: r.co2 !== null ? 'vent' : 'basic', interval_min: 10, position: '', x: null, y: null }); });
    return Array.from(known.values()).sort((a, b) => a.node - b.node);
  }
  meta(node) { return this.nodeList().find((n) => n.node === +node) || null; }
  latest() {
    const m = new Map();
    this.statusRecs.forEach((r) => m.set(r.node, r));
    this.raw.forEach((r) => { const x = m.get(r.node); if (!x || (r.recv || r.t) > (x.recv || x.t)) m.set(r.node, r); });
    return m;
  }
  // since: the installation time; a node whose newest reading is older than that is "not installed yet"
  alerts(now, since) {
    const out = [];
    this.latest().forEach((r, node) => {
      const m = this.meta(node);
      if (!m) return;
      if (m.waiting) return;                              // not switched on yet, and we know why
      if (since && (r.recv || r.t) < since) { out.push({ level: 'info', node: +node, title: 'Not installed yet', fix: 'Waiting for its first reading from the shed.' }); return; }
      C.alertsFor(r, m, now).forEach((a) => out.push(a));
    });
    const order = { bad: 0, warn: 1, info: 2 };
    return out.sort((a, b) => order[a.level] - order[b.level] || a.node - b.node);
  }
  rawSince(fromMs) { return this.raw.filter((r) => r.t >= fromMs); }
  // hourly buckets from fromMs; hours fully covered by the raw readings are recomputed here so the
  // newest hours are always current (the Sheet's summaries only update once an hour)
  hourlySince(fromMs) {
    const out = new Map();
    this.hourly.forEach((b, k) => { if (b.hour >= fromMs - C.HOUR_MS) out.set(k, b); });
    if (this.mode === 'api' && this.raw.length) {
      const firstFull = C.hourStart(this.raw[0].t) + C.HOUR_MS;
      const fresh = C.bucketize(this.raw.filter((r) => r.t >= firstFull));
      Object.keys(fresh).forEach((k) => { if (fresh[k].hour >= fromMs - C.HOUR_MS) out.set(k, fresh[k]); });
    }
    return Array.from(out.values()).filter((b) => b.hour >= C.hourStart(fromMs)).sort((a, b) => a.hour - b.hour || a.node - b.node);
  }
  // daily rows, with yesterday and today recomputed from the freshest hourly data
  dailyCurrent(fromDate, now) {
    now = now || Date.now();
    const yday = C.farmDate(now - C.DAY_MS);
    const old = this.daily.filter((d) => d.farm_date >= fromDate && (this.mode !== 'api' || d.farm_date < yday));
    if (this.mode !== 'api') return this.dailySince(fromDate);
    const fresh = dailyFromBuckets(this.hourlySince(C.farmDayStartMs(yday)), this.nodeList(), now).filter((d) => d.farm_date >= fromDate);
    // the day the sensors arrived counts from the moment they were switched on, not from midnight
    const day0 = C.farmDate(this.range.from);
    if (this.range.from) fresh.forEach((d) => {
      if (d.farm_date !== day0) return;
      const span = Math.min(now, C.farmDayStartMs(day0) + C.DAY_MS) - this.range.from, iv = C.nodeInterval(this.nodeList(), d.node);
      d.expected = Math.max(1, Math.floor(span / (iv * 60000))); d.completeness_pct = Math.min(100, Math.round(1000 * d.rows / d.expected) / 10);
    });
    return old.concat(fresh).sort((a, b) => (a.farm_date < b.farm_date ? -1 : a.farm_date > b.farm_date ? 1 : a.node - b.node));
  }
  dailySince(fromDate) { return this.daily.filter((d) => d.farm_date >= fromDate).sort((a, b) => (a.farm_date < b.farm_date ? -1 : a.farm_date > b.farm_date ? 1 : a.node - b.node)); }
  firstTime() {
    let t = Infinity;
    this.daily.forEach((d) => { t = Math.min(t, C.farmDayStartMs(d.farm_date)); });
    this.hourly.forEach((b) => { t = Math.min(t, b.hour); });
    if (this.raw.length) t = Math.min(t, this.raw[0].t);
    return isFinite(t) ? t : Date.now() - C.DAY_MS;
  }
}

// A finished shed: everything comes from one fixed file in the repo (tools/freeze_site.mjs), so it never changes.
export class FrozenStore extends Store {
  constructor(cfg) { super(cfg); this.mode = 'api'; this.frozen = true; }
  async restore() { return false; }
  async persist() { /* nothing to save */ }
  alerts() { return []; }
  async refresh() {
    if (this.lastOk) return;
    try {
      const res = await fetch(this.cfg.frozen);
      if (!res.ok) throw new Error('the saved copy did not load (' + res.status + ')');
      const text = await res.text(), j = JSON.parse(text);
      this.bytes += text.length;
      this.readings = j.readings;
      this.addRaw(j.recent.map((r) => C.recFromRow(r, true)));
      this.statusRecs = j.latest.map((r) => C.recFromRow(r, true));
      j.hourly.rows.forEach((r) => { const b = C.bucketFromRow(r, true); this.hourly.set(b.node + '|' + C.isoUtc(b.hour), b); });
      this.hourlyFrom = j.startDate.slice(0, 10);
      this.daily = j.daily.rows.map((r) => dailyObj(j.daily.columns, r));
      this.events = j.events.rows.map((r) => { const o = objFromRow(j.events.columns, r); return { t: C.toMs(o.time_utc, true), node: +o.node || null, kind: o.kind, note: o.note, source: o.source }; });
      j.weather.rows.forEach((r) => { const w = C.weatherRec(j.weather.columns, r); if (w) this.weather.set(w.t, w); });
      this.clip();
      this.lastOk = Date.now(); this.lastError = '';
    } catch (e) { this.lastError = e.message || String(e); throw e; }
  }
}

export function dailyFromBuckets(buckets, nodes, now) {
  const groups = {};
  buckets.forEach((b) => { const k = b.node + '|' + C.farmDate(b.hour); (groups[k] = groups[k] || []).push(b); });
  return Object.keys(groups).map((k) => {
    const [node, date] = k.split('|');
    return dailyObj(C.DAILY_COLUMNS, C.dailyRow(+node, date, groups[k], C.nodeInterval(nodes, +node), now));
  });
}
