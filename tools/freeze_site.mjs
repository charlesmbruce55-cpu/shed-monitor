// Make the fixed copy of a finished shed's data, so its page no longer needs the Google Sheet.
//   node tools/freeze_site.mjs layer        (reads data/, writes v2/<site.frozen>)
// Uses the dashboard's own summary code (v2/js/core.js), so the figures are worked out in exactly the same way.
import fs from 'fs';
import path from 'path';
import * as C from '../v2/js/core.js';
import { parseCSV, siteRange } from '../v2/js/data.js';

const cfg = JSON.parse(fs.readFileSync('v2/config.json'));
const site = cfg.sites.find((s) => s.id === (process.argv[2] || 'layer'));
if (!site || !site.frozen || !site.endDate) throw new Error('That site has no "frozen" path and end date in v2/config.json');
const { from, to } = siteRange(site);
const read = (f) => { const r = parseCSV(fs.readFileSync(f, 'utf8')).filter((x) => x.length > 1); return { cols: r[0], rows: r.slice(1) }; };

const recs = [], seen = new Set(), rawRows = [];
fs.readdirSync('data/raw').sort().forEach((f) => {
  const { cols, rows } = read(path.join('data/raw', f));
  const pos = C.READING_HEADERS.map((h) => cols.indexOf(h));
  rows.forEach((r) => {
    const row = pos.map((p) => r[p]), rec = C.recFromRow(row, true), k = C.recKey(rec);
    if (rec.t < from || rec.t > to || seen.has(k)) return;
    seen.add(k); recs.push(rec); rawRows.push({ t: rec.t, row });
  });
});
const buckets = C.bucketize(recs), byDay = {};
Object.values(buckets).forEach((b) => { const k = b.node + '|' + C.farmDate(b.hour); (byDay[k] = byDay[k] || []).push(b); });
const daily = Object.keys(byDay).map((k) => { const [n, d] = k.split('|'); return C.dailyRow(+n, d, byDay[k], C.nodeInterval(site.nodes, +n), to); })
  .sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[2] - b[2]));
const inRange = (x) => { const t = C.toMs(x, true); return t >= from - C.DAY_MS && t <= to + C.HOUR_MS; };
const wx = read('data/weather.csv'), ev = read('data/events.csv');
const out = {
  site: site.id, startDate: site.startDate, endDate: site.endDate, madeFrom: 'data/ archive', readings: recs.length,
  hourly: { columns: C.HOURLY_COLUMNS, rows: Object.values(buckets).sort((a, b) => a.hour - b.hour || a.node - b.node).map(C.bucketToRow) },
  daily: { columns: C.DAILY_COLUMNS, rows: daily },
  recent: rawRows.filter((r) => r.t >= to - 50 * C.HOUR_MS).sort((a, b) => a.t - b.t).map((r) => r.row),
  latest: Array.from(new Set(recs.map((r) => r.node))).sort().map((n) => rawRows.filter((r) => +r.row[1] === n).sort((a, b) => b.t - a.t)[0].row),
  weather: { columns: wx.cols, rows: wx.rows.filter((r) => inRange(r[0])).map((r) => r.map((v, i) => (wx.cols[i] === 'kind' ? 'past' : v))) },
  events: { columns: ev.cols, rows: ev.rows.filter((r) => { const t = C.toMs(r[0], true); return t >= from && t <= to; }) }
};
const file = path.join('v2', site.frozen);
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify(out));
console.log(`${file}: ${recs.length} readings, ${out.hourly.rows.length} node-hours, ${daily.length} node-days, ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
