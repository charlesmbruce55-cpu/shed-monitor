// Offline test of the outside-weather part: Sheet side (setupWeather/updateWeather/view) and the
// shed-vs-outside model in core.js.   node tools/test_weather.mjs
import { makeEnv } from './gs_mock.mjs';
import { openMeteoMock } from './synth_weather.mjs';
import * as C from '../v2/js/core.js';

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const now = Date.now();

// ---- no location set: a clear message, no crash, nothing fetched ----
{
  const env = makeEnv(undefined, { location: false });
  let msg = '';
  try { env.api.setupWeather(); } catch (e) { msg = String(e.message || e); }
  ok(/Private/.test(msg) && !env.ctx.__fetched, 'without FARM_LOCATION: explains how to add it, fetches nothing');
}

// ---- running updateWeather first on an empty tab does the full set-up ----
{
  const e2 = makeEnv();
  e2.ctx.__fetch = (url) => openMeteoMock(url, now, 1);
  e2.api.updateWeather();
  ok(/past_days=92/.test(e2.ctx.__fetched[0]) && e2.ctx.__triggers.includes('updateWeather') && e2.sheets.weather.getLastRow() - 1 === 95 * 24, 'updateWeather on an empty tab = full set-up (92 days + timer)');
}

const env = makeEnv();
const { api, ctx, sheets } = env;
let version = 1;
ctx.__fetch = (url) => openMeteoMock(url, now, version);
api.setupWeather();
const url = ctx.__fetched[0];
ok(/latitude=-12\.34&longitude=56\.78/.test(url) && /past_days=92&forecast_days=3/.test(url) && /wind_speed_unit=ms/.test(url) && /timezone=GMT/.test(url), 'set-up asks Open-Meteo for 92 past days + 3 forecast days at the farm');
ok(ctx.__triggers.includes('updateWeather'), 'hourly weather timer created');
const W = sheets.weather;
const rowsOf = () => W.data.slice(1, W.getLastRow());
let rows = rowsOf();
ok(rows.length === 95 * 24, `weather tab: ${rows.length} hours (expected ${95 * 24})`);
const keys = rows.map((r) => r[0]);
ok(keys.every((k, i) => typeof k === 'string' && (i === 0 || k > keys[i - 1])), 'hours are text, unique and in time order');
ok(rows.every((r) => typeof r[1] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r[1]) && typeof r[12] === 'string'), 'farm_date and fetched_utc stay text past row 1,000');
ok(W.autoExpand === 0 && W.getMaxRows() >= rows.length + 1, `tab grown explicitly (${W.getMaxRows()} rows)`);
const past = rows.filter((r) => r[3] === 'past'), fut = rows.filter((r) => r[3] === 'forecast');
ok(past.every((r) => Date.parse(r[0]) <= now) && fut.every((r) => Date.parse(r[0]) > now) && fut.length > 40, `kinds: ${past.length} past, ${fut.length} forecast`);
const r0 = rows[Math.floor(rows.length / 2)];
ok(Math.abs(r0[11] - C.thiOf(r0[4], r0[5])) < 1e-9 && r0[2] === C.farmHour(Date.parse(r0[0])), 'THI and farm hour filled in');

// ---- hourly update with a newer forecast: no duplicates, forecast overwritten, history kept ----
const before = rowsOf().map((r) => r.slice());
version = 2;
api.updateWeather();
ok(/past_days=2&forecast_days=3/.test(ctx.__fetched[ctx.__fetched.length - 1]), 'hourly update fetches 2 past + 3 forecast days');
rows = rowsOf();
ok(rows.length === before.length, `still ${rows.length} rows after the update (no duplicates)`);
const changed = rows.filter((r, i) => r[4] !== before[i][4]);
ok(changed.length > 40 && changed.every((r) => r[3] === 'forecast'), `${changed.length} forecast hours updated, past hours unchanged`);
ok(rows.slice(0, 80 * 24).every((r, i) => r[12] === before[i][12]), 'older history not rewritten');

// ---- the JSON link ----
const get = (q) => JSON.parse(api.doGet({ parameter: q }).getContent());
const wv = get({ view: 'weather' });
ok(wv.ok && wv.columns.join() === C.WEATHER_COLUMNS.join() && wv.rows.length >= 7 * 24 && wv.rows.length <= 12 * 24, `weather view (default last 7 days + forecast): ${wv.rows.length} rows, ${JSON.stringify(wv).length} bytes`);
const wf = get({ view: 'weather', from: C.farmDate(now - 30 * C.DAY_MS), to: C.farmDate(now - 20 * C.DAY_MS) });
ok(wf.ok && wf.rows.length === 11 * 24, `weather view by dates: ${wf.rows.length} rows`);
const meta = get({ view: 'meta' });
ok(meta.weather === rows.length && meta.views.includes('weather') && meta.lastWeather, 'meta reports the weather tab');

// ---- model: recover a known shed response from fake data ----
const wmap = new Map(wv.rows.concat(get({ view: 'weather', from: '2000-01-01' }).rows).map((r) => C.weatherRec(wv.columns, r)).map((w) => [w.t, w]));
const shed = new Map();
let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
for (let H = C.hourStart(now - 20 * C.DAY_MS); H < C.hourStart(now) - C.HOUR_MS; H += C.HOUR_MS) {
  const o2 = C.outsideForHour(wmap, H - 2 * C.HOUR_MS), o0 = C.outsideForHour(wmap, H);
  if (!o2 || !o0) continue;
  const t = 1.5 + 0.9 * o2.temp + 0.8 * o2.solar / 100 - 0.5 * o0.wind + (rnd() - 0.5) * 0.4;
  shed.set(H, { temp: t, dew: o0.dew + 1.2 });
}
const m = C.fitShedModel(shed, wmap);
ok(m.ready && m.lag === 2, `model finds the 2-hour lag (lag ${m.lag}; R² by lag ${m.lags.map((l) => l.r2 && l.r2.toFixed(4)).join(' ')})`);
ok(Math.abs(m.b - 0.9) < 0.05 && Math.abs(m.c - 0.8) < 0.1 && Math.abs(m.d + 0.5) < 0.1, `coefficients a ${m.a.toFixed(2)}, b ${m.b.toFixed(3)} (0.9), c ${m.c.toFixed(3)} (0.8), d ${m.d.toFixed(3)} (-0.5)`);
ok(m.r2 > 0.98 && m.rmse < 0.2 && Math.abs(m.dewOffset - 1.2) < 1e-6, `fit R² ${m.r2.toFixed(4)}, error ±${m.rmse.toFixed(2)} °C, dew offset ${m.dewOffset.toFixed(2)}`);
const fH = C.hourStart(now) + 30 * C.HOUR_MS, p = C.predictShed(m, wmap, fH);
const o2 = C.outsideForHour(wmap, fH - 2 * C.HOUR_MS), o0 = C.outsideForHour(wmap, fH);
ok(p && Math.abs(p.temp - (1.5 + 0.9 * o2.temp + 0.8 * o2.solar / 100 - 0.5 * o0.wind)) < 0.3 && p.rh > 0 && p.thi > 40, `forecast for +30 h: shed ${p.temp.toFixed(1)} °C, RH ${p.rh.toFixed(0)} %, THI ${p.thi}`);
const few = new Map(Array.from(shed.entries()).slice(0, 50));
ok(C.fitShedModel(few, wmap).ready === false, 'fewer than 72 hours: model says it is still learning');

console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
