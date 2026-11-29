// Synthetic 30-day dataset in the exact shape of the Sheet's readings tab (for testing only).
// Usage: node tools/synth.mjs [days=30] [endIso=now]  -> writes test/readings.csv and test/readings.json
import { thiOf, bandOf, READING_HEADERS } from '../v2/js/core.js';
import fs from 'fs';

const days = +(process.argv[2] || 30);
const end = process.argv[3] ? Date.parse(process.argv[3]) : Date.now();
const start = end - days * 86400000;
let seed = 42; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

const nodes = [
  { node: 1, vent: true, int: 5, tOff: 0.8, rssi: -72 },
  { node: 2, vent: true, int: 5, tOff: -0.4, rssi: -88 },
  { node: 3, vent: false, int: 10, tOff: 1.6, rssi: -95, batt0: 4.12 },
  { node: 4, vent: false, int: 10, tOff: 0.2, rssi: -81, batt0: 4.08 },
  { node: 5, vent: false, int: 10, tOff: -0.9, rssi: -108, batt0: 4.15 }
];
const farmHour = ms => ((ms / 3600000 + 2) % 24 + 24) % 24;
const dayIdx = ms => Math.floor((ms + 2 * 3600000) / 86400000);
// load shedding: most days 18:00-22:00 farm time
const powerCut = ms => { const h = farmHour(ms), d = dayIdx(ms); return d % 3 !== 0 && h >= 18 && h < 22; };
// WiFi outage at the office: one 9-hour outage 10 days before the end (rows arrive late)
const wifiOutStart = end - 10 * 86400000, wifiOutEnd = wifiOutStart + 9 * 3600000;
const rows = [];
for (const n of nodes) {
  let batt = n.batt0 || 4.1, boot = 0;
  for (let t = Math.ceil(start / (n.int * 60000)) * n.int * 60000; t <= end; t += n.int * 60000) {
    // gaps: node 5 off for 5 h on day -6; node 3 lost 2% at random
    if (n.node === 5 && t > end - 6 * 86400000 && t < end - 6 * 86400000 + 5 * 3600000) continue;
    if (rnd() < 0.02) continue;
    const h = farmHour(t), d = dayIdx(t);
    const hot = d % 7 === 3 || d % 7 === 4 ? 3.5 : 0;                // a couple of heatwave days a week
    const diurnal = Math.sin((h - 9) / 24 * 2 * Math.PI);           // peak ~15:00
    let temp = 24 + 6.5 * diurnal + hot + n.tOff + 0.4 * gauss();
    let rh = Math.min(98, Math.max(18, 58 - 18 * diurnal - hot * 2 + 3 * gauss()));
    const lux = h >= 6 && h < 19 ? Math.max(0, 900 * Math.sin((h - 6) / 13 * Math.PI) + 80 * gauss()) : Math.max(0, 0.5 + gauss() * 0.3);
    const thi = thiOf(+temp.toFixed(2), +rh.toFixed(2));
    let flags = '';
    let co2 = '', scdT = '', scdRh = '', windV = '', wind = '', gust = '', revpT = '';
    const pc = n.vent && powerCut(t);
    if (n.vent) {
      const windy = 1.1 + 0.8 * Math.max(0, diurnal) + 0.35 * gauss();
      const w = Math.max(0.05, windy * (n.node === 2 ? 0.55 : 1));
      const night = h < 6 || h >= 19 ? 1 : 0;
      co2 = Math.round(Math.max(410, 480 + night * (n.node === 2 ? 1900 : 900) / (0.4 + w) + 60 * gauss() + (rnd() < 0.004 ? 1800 : 0)));
      scdT = +(temp + 0.6 + 0.2 * gauss()).toFixed(2); scdRh = +(rh - 2 + gauss()).toFixed(2);
      if (pc) { flags += 'PW'; wind = ''; gust = ''; windV = ''; revpT = ''; batt -= 0.004; }
      else { wind = +w.toFixed(3); gust = +(w * (1.6 + 0.3 * rnd())).toFixed(3); windV = +(1.2 + 0.18 * Math.cbrt(w)).toFixed(4); revpT = +(temp + 0.3).toFixed(2); batt = Math.min(4.15, batt + 0.01); }
    } else {
      batt -= 0.0021 * n.int / 1440;                                  // ~2 mV a day
    }
    let reading = t;
    if (n.node === 4 && t > end - 3 * 86400000 && t < end - 2.5 * 86400000) { flags += 'C'; reading = null; }
    let recv = t + (n.vent ? 3000 : 6000) + Math.round(rnd() * 4000);
    if (t >= wifiOutStart && t < wifiOutEnd) recv = wifiOutEnd + Math.round(rnd() * 600000);
    boot++;
    const sd = n.node === 3 && d % 11 === 5 && h === 3 ? 'NO' : 'yes';
    rows.push([new Date(recv), n.node, reading ? new Date(reading) : '', +temp.toFixed(2), +rh.toFixed(2),
      +(860 + 2 * Math.sin(d) + 0.3 * gauss()).toFixed(2), +lux.toFixed(1), wind, +batt.toFixed(3), boot, flags, sd,
      Math.round(n.rssi + 3 * gauss()), +(8 - (n.rssi + 120) / -10 + gauss()).toFixed(1), thi, bandOf(thi) === 'emergency' ? 'EMERGENCY' : bandOf(thi),
      co2, scdT, scdRh, windV, gust, revpT, '']);
    // a radio retry duplicate now and then
    if (rnd() < 0.003) rows.push(rows[rows.length - 1].slice());
  }
}
rows.sort((a, b) => a[0] - b[0]);
fs.mkdirSync('test', { recursive: true });
// CSV in the Sheet's UK display format (dd/mm/yyyy hh:mm:ss), like "publish to web"
const fmt = d => { if (!(d instanceof Date)) return ''; const p = x => String(x).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`; };
const csv = [READING_HEADERS.join(',')].concat(rows.map(r => r.map((v, i) => (i === 0 || i === 2) ? fmt(v) : v).join(','))).join('\n');
fs.writeFileSync('test/readings.csv', csv);
fs.writeFileSync('test/readings.json', JSON.stringify(rows.map(r => r.map(v => v instanceof Date ? v.toISOString() : v))));
console.log('rows', rows.length, 'from', new Date(start).toISOString(), 'to', new Date(end).toISOString(), 'csv bytes', csv.length);
