// Offline test of apps-script/Dashboard.gs (+ the real Code.gs doPost) against a mock Google Sheet.
// node tools/test_gs.mjs  (needs test/readings.json from tools/synth.mjs)
import fs from 'fs';
import { makeEnv } from './gs_mock.mjs';

const env = makeEnv();
const { api, ctx, sheets, post } = env;
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const rows = JSON.parse(fs.readFileSync('test/readings.json'));
const half = Math.floor(rows.length * 0.6);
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
const eventsBefore = sheets.events.getLastRow() - 1;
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
const allText = (name, cols) => sheets[name].data.slice(1, sheets[name].getLastRow()).every(r => cols.every(c => typeof r[c] === 'string'));
ok(sheets.hourly.getLastRow() > 1000 && allText('hourly', [0, 1, 2]), `hourly: all ${sheets.hourly.getLastRow() - 1} rows keep key/hour/date as text (past the first 1,000 rows)`);
ok(allText('daily', [0, 1]) && /^\d{4}-\d{2}-\d{2}$/.test(sheets.daily.data[1][1]), 'daily: farm_date stays text on every row');
ok(['hourly', 'daily', 'events'].every(n => sheets[n].autoExpand === 0), 'summary tabs grow explicitly (never write past their last row)');
ok(eventsBefore > 0 && sheets.events.getLastRow() - 1 === eventsBefore, `power-cut events: ${eventsBefore} before rebuild, ${sheets.events.getLastRow() - 1} after (no duplicates)`);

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
