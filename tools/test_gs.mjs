// Offline test of apps-script/Dashboard.gs (+ the real Code.gs doPost) against a mock Google Sheet.
// node tools/test_gs.mjs  (needs test/readings.json from tools/synth.mjs)
import fs from 'fs';
import vm from 'vm';

// ---------- mock Apps Script services ----------
class Range {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() { const out = []; for (let i = 0; i < this.nr; i++) { const row = this.sh.data[this.r - 1 + i] || []; const o = []; for (let j = 0; j < this.nc; j++) { const v = row[this.c - 1 + j]; o.push(v === undefined ? '' : v); } out.push(o); } return out; }
  setValues(v) {
    if (v.length !== this.nr || v[0].length !== this.nc) throw new Error(`setValues size ${v.length}x${v[0].length} != ${this.nr}x${this.nc}`);
    for (let i = 0; i < this.nr; i++) { const rr = this.r - 1 + i; this.sh.data[rr] = this.sh.data[rr] || [];
      for (let j = 0; j < this.nc; j++) { let x = v[i][j];
        // emulate Sheets: date-looking text becomes a Date unless the column is plain text
        if (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !this.sh.text.has(this.c + j)) x = new Date(x + 'T00:00:00Z');
        this.sh.data[rr][this.c - 1 + j] = x; } }
    this.sh.writes++;
    return this;
  }
  clearContent() { for (let i = 0; i < this.nr; i++) { const row = this.sh.data[this.r - 1 + i]; if (row) for (let j = 0; j < this.nc; j++) row[this.c - 1 + j] = ''; } return this; }
  setNumberFormat(f) { if (f === '@') for (let j = 0; j < this.nc; j++) this.sh.text.add(this.c + j); return this; }
}
class Sheet {
  constructor(name) { this.name = name; this.data = []; this.text = new Set(); this.writes = 0; }
  getRange(r, c, nr = 1, nc = 1) { if (r < 1 || c < 1 || nr < 1 || nc < 1) throw new Error(`bad range ${r},${c},${nr},${nc} on ${this.name}`); return new Range(this, r, c, nr, nc); }
  getLastRow() { let n = this.data.length; while (n > 0 && (!this.data[n - 1] || this.data[n - 1].every(v => v === '' || v === undefined))) n--; return n; }
  getLastColumn() { return Math.max(0, ...this.data.map(r => (r || []).length)); }
  getMaxRows() { return 1000; }
  setFrozenRows() {}
  appendRow(r) { this.data[this.getLastRow()] = r.slice(); }
}
const sheets = {};
const store = {};
let cache = {};
const ctx = {
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = new Sheet(n)) }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => store[k] ?? null, setProperty: (k, v) => { store[k] = String(v); },
    setProperties: o => { for (const k in o) { if (String(o[k]).length > 9000) throw new Error('property too big: ' + k); store[k] = String(o[k]); } }, deleteProperty: k => { delete store[k]; } }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, removeAll: ks => ks.forEach(k => delete cache[k]) }) },
  ScriptApp: { getProjectTriggers: () => [], deleteTrigger() {}, newTrigger: h => ({ timeBased: () => ({ everyHours: () => ({ create: () => { ctx.__trigger = h; } }) }) }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ s, setMimeType() { return this; }, getContent() { return s; } }) },
  Logger: { log: m => console.log('  [Logger]', m) },
  console, Date, Math, JSON, Object, String, Number, parseInt, parseFloat, isFinite, Array, Error
};
vm.createContext(ctx);
let code = fs.readFileSync('test/Code.gs.test.js', 'utf8').replace(/function doGet\(\)\s*\{[\s\S]*?\n\}/, '');   // step 1 of the set-up
vm.runInContext(code + '\n' + fs.readFileSync('apps-script/Dashboard.gs', 'utf8') +
  '\n;globalThis.__api={doPost,doGet,setupDashboard,buildSummaries,rebuildSummaries,recFromRow,READING_HEADERS,HOURLY_COLUMNS,DAILY_COLUMNS};', ctx);
const api = ctx.__api;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// ---------- feed the readings in through the real doPost, in batches, like the gateway ----------
const rows = JSON.parse(fs.readFileSync('test/readings.json'));
function line(r) {                    // rebuild the gateway's text line from a readings row
  const unix = r[2] ? Math.round(Date.parse(r[2]) / 1000) : 0;
  const f = r[10] || '', sd = r[11] === 'yes' ? 1 : 0;
  const n = v => v === '' || v === null ? 'nan' : v;
  const base = [r[1], unix, n(r[3]), n(r[4]), n(r[5]), n(r[6]), n(r[7]), n(r[8])];
  const vent = r[16] !== '' ? [n(r[16]), n(r[17]), n(r[18]), n(r[19]), n(r[20]), n(r[21]), 'nan'] : [];
  return base.concat(vent, [r[9], f, sd, r[12], r[13]]).join(',');
}
const half = Math.floor(rows.length * 0.6);
function post(batch) {
  for (let i = 0; i < batch.length; i += 25) {
    const chunk = batch.slice(i, i + 25);
    const recvMs = Date.parse(chunk[chunk.length - 1][0]);
    vm.runInContext(`(function(){ const R=Date; Date = function(...a){ return a.length? new R(...a) : new R(${recvMs}); }; Date.now=()=>${recvMs}; Date.parse=R.parse; Date.UTC=R.UTC; Date.prototype=R.prototype; globalThis.__R=R; })()`, ctx);
    const out = api.doPost({ parameter: { key: 'test-secret' }, postData: { contents: chunk.map(line).join('\n') } });
    vm.runInContext('Date = globalThis.__R;', ctx);
    if (!/^OK/.test(out.getContent())) throw new Error('doPost said ' + out.getContent());
  }
}
console.log('posting', half, 'rows (first 60%)...');
post(rows.slice(0, half));
ok(sheets.readings.getLastRow() - 1 === half, `readings tab has ${sheets.readings.getLastRow() - 1} rows`);
console.log('setupDashboard...');
api.setupDashboard();
ok(ctx.__trigger === 'buildSummaries', 'hourly trigger created');
const h1 = sheets.hourly.getLastRow() - 1, d1 = sheets.daily.getLastRow() - 1;
console.log('posting the remaining rows, then buildSummaries again (incremental)...');
post(rows.slice(half));
const res = api.buildSummaries();
console.log('  incremental result', JSON.stringify(res));

// ---------- compare the incremental result with a from-scratch rebuild ----------
const snapshot = name => sheets[name].data.slice(1, sheets[name].getLastRow()).map(r => r.map(v => v instanceof Date ? v.toISOString() : v));
const incH = snapshot('hourly'), incD = snapshot('daily');
api.rebuildSummaries();
const fullH = snapshot('hourly'), fullD = snapshot('daily');
const byKey = rs => Object.fromEntries(rs.map(r => [r[0], r]));
const close = (a, b) => (a === '' && b === '') || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-3 * Math.max(1, Math.abs(b))) || String(a) === String(b);
function compare(a, b, name, skipCols = []) {
  const A = byKey(a), B = byKey(b); let diff = 0, shown = 0;
  for (const k in B) { if (!A[k]) { diff++; if (shown++ < 3) console.log('  missing', name, k); continue; }
    B[k].forEach((v, j) => { if (!skipCols.includes(j) && !close(A[k][j], v)) { diff++; if (shown++ < 5) console.log('  diff', name, k, j, A[k][j], v); } }); }
  return diff;
}
ok(Object.keys(byKey(incH)).length === Object.keys(byKey(fullH)).length, `hourly rows: incremental ${incH.length} vs rebuild ${fullH.length}`);
ok(compare(incH, fullH, 'hourly') === 0, 'hourly identical (incremental = rebuild), incl. late rows from the WiFi outage');
// "expected"/"completeness" for today depend on the build time, so skip cols 4,5
ok(compare(incD, fullD, 'daily', [4, 5]) === 0, 'daily identical (incremental = rebuild)');

// ---------- independent check of a few numbers straight from the raw rows ----------
const recs = []; const seen = new Set();
for (const r of rows) { const rec = api.recFromRow(r.map((v, i) => (i === 0 || i === 2) && v ? new Date(v) : v), true);
  const k = rec.node + '|' + rec.t + '|' + rec.boot; if (seen.has(k)) continue; seen.add(k); recs.push(rec); }
const D = byKey(fullD);
const pickDay = Object.keys(D).find(k => k.startsWith('1|')) && Object.keys(D).filter(k => k.startsWith('1|'))[10];
const [nd, date] = pickDay.split('|');
const dayRecs = recs.filter(r => r.node === +nd && new Date(r.t + 2 * 3600000).toISOString().slice(0, 10) === date);
const tmax = Math.max(...dayRecs.map(r => r.temp)), co2max = Math.max(...dayRecs.filter(r => r.co2 !== null).map(r => r.co2));
const col = n => api.DAILY_COLUMNS.indexOf(n);
ok(D[pickDay][col('rows')] === dayRecs.length, `${pickDay}: rows ${D[pickDay][col('rows')]} = raw ${dayRecs.length} (duplicates removed)`);
ok(Math.abs(D[pickDay][col('temp_max')] - tmax) < 1e-6, `${pickDay}: temp_max ${D[pickDay][col('temp_max')]} = raw ${tmax}`);
ok(Math.abs(D[pickDay][col('co2_max')] - co2max) < 1e-6, `${pickDay}: co2_max ${D[pickDay][col('co2_max')]} = raw ${co2max}`);
const hDanger = dayRecs.filter(r => r.band === 'danger').length * 5 / 60;
ok(Math.abs(D[pickDay][col('h_danger')] - hDanger) < 1e-3, `${pickDay}: hours in danger ${D[pickDay][col('h_danger')]} = raw ${hDanger.toFixed(3)}`);
ok(typeof sheets.daily.data[1][1] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sheets.daily.data[1][1]), 'farm_date stays text (not turned into a date)');
ok(sheets.events.getLastRow() - 1 === 80, `power-cut events after rebuild: ${sheets.events.getLastRow() - 1} (no duplicates)`);

// ---------- the JSON link ----------
const get = q => JSON.parse(api.doGet({ parameter: q }).getContent());
const st = get({ view: 'status' });
ok(st.ok && st.rows.length === 5, `status: ${st.rows.length} nodes, ${st.alerts.length} alerts`);
const rec = get({ view: 'recent', hours: '24' });
ok(rec.ok && rec.rows.length > 500 && rec.rows.length < 2500, `recent 24 h: ${rec.rows.length} rows, ${JSON.stringify(rec).length} bytes`);
const lastT = rec.rows[rec.rows.length - 40][0];
const since = get({ view: 'since', t: lastT });
const expectSince = rec.rows.filter(r => Date.parse(r[0]) > Date.parse(lastT)).length;
ok(since.ok && since.rows.length === expectSince, `since: ${since.rows.length} new rows after ${lastT} (expected ${expectSince})`);
const hc = get({ view: 'hourly', cols: 'hour_utc,node,rows,temp_mean,thi_max' });
ok(hc.ok && hc.columns.length === 5 && hc.rows[0].length === 5, `hourly with cols: ${JSON.stringify(hc).length} bytes`);
const hr = get({ view: 'hourly' });
ok(hr.ok && hr.rows.length > 500, `hourly (default 8 days): ${hr.rows.length} rows, ${JSON.stringify(hr).length} bytes`);
const dl = get({ view: 'daily' });
ok(dl.ok && dl.rows.length >= 150, `daily: ${dl.rows.length} rows, ${JSON.stringify(dl).length} bytes`);
const raw = get({ view: 'raw', from: dl.rows[0][1], to: dl.rows[40][1] });
ok(raw.ok && raw.rows.length > 1000, `raw by date range: ${raw.rows.length} rows`);
ok(get({ view: 'meta' }).ok && get({ view: 'nodes' }).rows.length === 5 && get({ view: 'events' }).ok, 'meta / nodes / events views');
ok(get({ view: 'raw' }).ok === false, 'bad request returns ok:false instead of crashing');
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
