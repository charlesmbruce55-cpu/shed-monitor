// Mock Google Sheet + Apps Script services, loaded with the real Code.gs and Dashboard.gs.
import fs from 'fs';
import vm from 'vm';
export function makeEnv(codePath) {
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
  let code = fs.readFileSync(codePath || 'test/Code.gs.test.js', 'utf8').replace(/function doGet\(\)\s*\{[\s\S]*?\n\}/, '');   // step 1 of the set-up
  vm.runInContext(code + '\n' + fs.readFileSync('apps-script/Dashboard.gs', 'utf8') +
    '\n;globalThis.__api={doPost,doGet,setupDashboard,buildSummaries,rebuildSummaries,recFromRow,READING_HEADERS,HOURLY_COLUMNS,DAILY_COLUMNS};', ctx);
  const api = ctx.__api;
  let fails = 0;
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
  
  
  function line(r) {
    const unix = r[2] ? Math.round(Date.parse(r[2]) / 1000) : 0;
    const f = r[10] || '', sd = r[11] === 'yes' ? 1 : 0;
    const n = v => v === '' || v === null ? 'nan' : v;
    const base = [r[1], unix, n(r[3]), n(r[4]), n(r[5]), n(r[6]), n(r[7]), n(r[8])];
    const vent = r[16] !== '' ? [n(r[16]), n(r[17]), n(r[18]), n(r[19]), n(r[20]), n(r[21]), 'nan'] : [];
    return base.concat(vent, [r[9], f, sd, r[12], r[13]]).join(',');
  }
  function post(batch) {
    for (let i = 0; i < batch.length; i += 25) {
      const chunk = batch.slice(i, i + 25);
      const recvMs = Date.parse(chunk[chunk.length - 1][0]);
      vm.runInContext(`(function(){ const R=Date; Date = function(...a){ return a.length? new R(...a) : new R(${recvMs}); }; Date.now=()=>R.now(); Date.parse=R.parse; Date.UTC=R.UTC; Date.prototype=R.prototype; globalThis.__R=R; })()`, ctx);
      const out = api.doPost({ parameter: { key: 'test-secret' }, postData: { contents: chunk.map(line).join('\n') } });
      vm.runInContext('Date = globalThis.__R;', ctx);
      if (!/^OK/.test(out.getContent())) throw new Error('doPost said ' + out.getContent());
    }
  }
  return { api, ctx, sheets, store, post, line, resetCache: () => { cache = {}; } };
}
