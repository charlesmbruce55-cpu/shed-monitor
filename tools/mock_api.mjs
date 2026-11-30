// Local test server: serves the site and a mock of the Sheet's JSON link at /api (real Dashboard.gs code).
// node tools/mock_api.mjs [port]   (needs test/readings.json + test/Code.gs.test.js)
import http from 'http';
import fs from 'fs';
import path from 'path';
import { makeEnv } from './gs_mock.mjs';
import { openMeteoMock } from './synth_weather.mjs';

const port = +(process.argv[2] || 8765);
const env = makeEnv();
const rows = JSON.parse(fs.readFileSync('test/readings.json'));
env.post(rows);
env.api.setupDashboard();
env.ctx.__fetch = (url) => openMeteoMock(url, Date.now());
env.api.setupWeather();
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.csv': 'text/csv', '.svg': 'image/svg+xml' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api') {
    const q = Object.fromEntries(u.searchParams.entries());
    const out = env.api.doGet({ parameter: q }).getContent();
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    return res.end(out);
  }
  let p = path.join(process.cwd(), decodeURIComponent(u.pathname));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(port, () => console.log('mock server on http://localhost:' + port));
