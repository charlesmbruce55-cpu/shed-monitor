// Test server: serves the site and answers like the Sheet's live link, from the real archive in data/.
//   node tools/replay_api.mjs [port] [now, e.g. 2027-01-10T12:00Z]
// With a "now" later than the archive it adds MADE-UP chick readings up to then, only to test the brooder pages.
import http from 'http'; import fs from 'fs'; import path from 'path';
import * as C from '../v2/js/core.js'; import * as K from '../v2/js/chick.js'; import { parseCSV } from '../v2/js/data.js';
const port = +(process.argv[2] || 8765), NOW = process.argv[3] ? Date.parse(process.argv[3]) : Date.now();
const read = (f) => { const r = parseCSV(fs.readFileSync(f, 'utf8')).filter((x) => x.length > 1); return { columns: r[0], rows: r.slice(1) }; };
const raw = []; fs.readdirSync('data/raw').forEach((f) => { raw.push(...read('data/raw/' + f).rows); });
const last = Math.max(...raw.map((r) => Date.parse(r[0])));
const cfg = { chicksDay1: '2026-12-24' }, off = { 1: 0.3, 2: -0.8, 4: 0.9, 5: -1.4 };
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
for (let t = Math.ceil(last / 300000) * 300000; t < NOW; t += 300000) {
  const h = C.farmHour(t), out = 23 + 6 * Math.sin((h - 9) / 24 * 6.283), tg = K.targetAt(cfg, t).mid;
  [1, 2, 3, 4, 5].forEach((n) => {
    if (n > 2 && t % 600000) return; if (n === 2 && t < Date.parse('2026-12-25T08:00Z')) return; if (n === 5 && rnd() > 0.38) return;
    const T = n === 3 ? out + rnd() : tg + off[n] + 0.09 * (out - 23) + rnd(), rh = n === 3 ? 75 : 58 + 6 * rnd(), v = n < 3;
    raw.push([new Date(t + 40000).toISOString(), n, new Date(t).toISOString(), T.toFixed(2), rh.toFixed(1), 855, 3, v ? (0.05 + 0.03 * rnd()).toFixed(3) : '', v ? 4.2 : 3.95, 9, '', 'yes', Math.round(-108 + 8 * rnd() - (n === 5 ? 9 : 0)), 3, '', '', v ? Math.round(1500 + 900 * Math.cos((h - 3) / 24 * 6.283) + 80 * rnd()) : '', '', '', '', v ? 0.1 : '', '', '']);
  });
}
const recs = raw.map((r) => C.recFromRow(r, true)), bk = C.bucketize(recs), buckets = Object.values(bk);
const byDay = {}; buckets.forEach((b) => { const k = b.node + '|' + C.farmDate(b.hour); (byDay[k] = byDay[k] || []).push(b); });
const daily = Object.keys(byDay).map((k) => { const [n, d] = k.split('|'); return C.dailyRow(+n, d, byDay[k], C.nodeInterval(null, +n), NOW); });
const J = (columns, rows, x) => Object.assign({ ok: true, columns, rows }, x);
const api = (q) => {
  if (q.view === 'status') return J(C.READING_HEADERS, [1, 2, 3, 4, 5].map((n) => { let i = -1; recs.forEach((r, j) => { if (r.node === n && (i < 0 || r.recv > recs[i].recv)) i = j; }); return raw[i]; }));
  if (q.view === 'recent') return J(C.READING_HEADERS, raw.filter((r) => Date.parse(r[0]) > NOW - q.hours * C.HOUR_MS));
  if (q.view === 'since') return J(C.READING_HEADERS, raw.filter((r) => Date.parse(r[0]) > Date.parse(q.t)));
  if (q.view === 'hourly') { const cols = q.cols.split(','), ix = cols.map((c) => C.HOURLY_COLUMNS.indexOf(c)); return J(cols, buckets.filter((b) => { const d = C.farmDate(b.hour); return d >= q.from && d <= q.to; }).map((b) => { const r = C.bucketToRow(b); return ix.map((i) => r[i]); })); }
  if (q.view === 'daily') return J(C.DAILY_COLUMNS, daily);
  if (q.view === 'events' || q.view === 'weather') { const t = read(`data/${q.view}.csv`); return J(t.columns, q.from ? t.rows.filter((r) => r[1] >= q.from) : t.rows); }
  return { ok: false, error: 'unknown view' };
};
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(api(Object.fromEntries(u.searchParams)))); }
  let p = path.join(process.cwd(), decodeURIComponent(u.pathname)); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
}).listen(port, () => console.log('replay on http://localhost:' + port));
