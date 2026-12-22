// DATA: where the numbers come from, downloads, the data dictionary and settings.
import * as C from '../core.js';
import { esc, fmtDateTime } from '../charts.js';
import { card, grid, downloadCsv } from './common.js';
import { saveConfig } from '../data.js';

const DICT = [
  ['received_utc', 'When the Sheet received the row (Google time)'],
  ['reading_utc', 'When the node took the reading (node clock; blank if its clock was lost — flag C)'],
  ['temp_c, rh_pct, pressure_hpa', 'BME280 air temperature (°C), relative humidity (%), pressure (hPa)'],
  ['lux', 'BH1750 light (lux)'],
  ['wind_ms, wind_gust_ms', 'Rev P airflow: mean of 2-s samples, and the strongest sample (m/s) — vent nodes'],
  ['co2_ppm', 'SCD41 CO₂ (ppm), outdoor air ≈ 425 — vent nodes'],
  ['battery_v', '18650 voltage (V)'],
  ['rssi_dbm, snr_db', 'Radio signal at the gateway (closer to 0 = stronger), signal-to-noise'],
  ['thi, thi_band', 'Temperature-humidity index for layers (Zulovich & DeShazer, °F scale): comfort <70, alert 70–75, danger 76–81, emergency >81'],
  ['flags', 'B BME280 missing · L light missing · C clock · S no CO₂ · A ADS1115 missing · W Rev P no 12 V/warming · Z not zeroed · P on battery'],
  ['hourly tab', 'One row per node per hour: readings, readings per THI band, (THI − 70) summed, CO₂ readings above 3,000, and n/mean/min/max of each measurement'],
  ['daily tab', 'One row per node per farm day: completeness, min/mean/max, hours per THI band, heat load (degree-hours above THI 70), hours above 3,000 ppm, battery, signal, delay, flag counts'],
  ['weather tab', 'One row per hour of outside weather for the farm from Open-Meteo (a weather model, ~10 km grid, CC BY 4.0): temperature, humidity, dew point, wind, cloud, sunshine (W/m²), rain; kind = past or forecast'],
  ['farm time', 'Zimbabwe, UTC+2 (no daylight saving). Days run 00:00–24:00 farm time.']
];

export function render(root, ctx) {
  const { store, now } = ctx;
  const g = grid(root);

  // ---- source ----
  const sb = card(g, { title: 'Where the data comes from', png: false });
  const mode = store.mode === 'api' ? '<span class="badge">live link (fast)</span>' : store.mode === 'csv' ? '<span class="badge" style="background:#fff4d6;color:#7a5600">published CSV (slow: downloads everything)</span>' : 'not set';
  if (store.frozen) sb.innerHTML = `<p>A fixed copy of House 1, saved in the repo when the sensors moved out: <b>${(store.readings || 0).toLocaleString()} readings</b>, ${esc(store.cfg.startDate)} to ${esc(store.cfg.endDate)} farm time. It doesn’t change and doesn’t need the Google Sheet.</p><p><a href="${esc(store.cfg.frozen)}" download>Download the copy (JSON)</a></p>`;
  else { sb.innerHTML = `<p>Source: ${mode}</p>
    <p class="muted" style="font-size:13px">Readings in memory: ${store.raw.length.toLocaleString()} · hourly rows: ${store.hourly.size.toLocaleString()} · daily rows: ${store.daily.length.toLocaleString()} · downloaded this visit: ${(store.bytes / 1024).toFixed(0)} KB
    ${store.lastBuild ? `<br>Sheet summaries last built: ${esc(fmtDateTime(Date.parse(store.lastBuild)))} farm time` : ''}${store.lastError ? `<br><b style="color:var(--bad)">Last error: ${esc(store.lastError)}</b>` : ''}</p>
    <label style="font-size:13px">Live link (the Sheet's web-app <code>/exec</code> URL, after <i>Dashboard.gs</i> is set up)<input type="url" id="api" value="${esc(store.cfg.apiUrl)}" placeholder="https://script.google.com/macros/s/…/exec"></label>
    <label style="font-size:13px;display:block;margin-top:8px">Published CSV of the readings tab (fallback)<input type="url" id="csv" value="${esc(store.cfg.csvUrl)}"></label>
    <div class="row" style="margin-top:10px"><button class="btn primary" id="save">Save &amp; reload</button><button class="btn" id="test">Test the live link</button><button class="btn" id="clear">Clear cached data</button><span id="msg" class="muted" style="font-size:13px"></span></div>`;
  sb.querySelector('#save').addEventListener('click', () => {
    saveConfig({ apiUrl: sb.querySelector('#api').value.trim(), csvUrl: sb.querySelector('#csv').value.trim() });
    indexedDB.deleteDatabase('shedmon2'); location.reload();
  });
  sb.querySelector('#clear').addEventListener('click', () => { indexedDB.deleteDatabase('shedmon2'); location.reload(); });
  sb.querySelector('#test').addEventListener('click', async () => {
    const url = sb.querySelector('#api').value.trim(), msg = sb.querySelector('#msg');
    if (!url) { msg.textContent = 'Paste the /exec link first.'; return; }
    msg.textContent = 'Testing…';
    try { const j = await (await fetch(url + (url.includes('?') ? '&' : '?') + 'view=meta')).json(); msg.innerHTML = j.ok ? `<b style="color:var(--ok)">Works</b>: ${j.readings} readings, ${j.daily} daily rows, summaries built ${j.lastBuild ? esc(fmtDateTime(Date.parse(j.lastBuild))) : 'never — run setupDashboard'}` : 'Reached the Sheet but it said: ' + esc(j.error); }
    catch (e) { msg.textContent = 'Could not read it: check it is the /exec link and that Dashboard.gs is deployed as a new version.'; }
  });
  }

  // ---- downloads ----
  const db = card(g, { title: 'Download', sub: 'CSV files open in Excel, Google Sheets, Python or R', png: false });
  db.innerHTML = `<div class="row"><button class="btn" data-d="daily">Daily summary (all days)</button><button class="btn" data-d="hourly">Hourly summary (loaded range)</button><button class="btn" data-d="raw">Recent readings</button><button class="btn" data-d="events">Events</button><button class="btn" data-d="nodes">Nodes</button></div>
    <p class="note">The full history is also saved every night as monthly CSV files in the <a href="${esc(store.cfg.archiveUrl || 'https://github.com/charlesmbruce55-cpu/shed-monitor/tree/main/data')}" target="_blank" rel="noopener">GitHub archive</a> — the best source for the dissertation analysis.</p>`;
  db.addEventListener('click', (e) => {
    const k = e.target.dataset && e.target.dataset.d; if (!k) return;
    const stamp = C.farmDate(now);
    if (k === 'daily') downloadCsv(C.DAILY_COLUMNS.slice(1), store.dailyCurrent('0000', now).map((d) => C.DAILY_COLUMNS.slice(1).map((c) => (d[c] === null || d[c] === undefined ? '' : d[c]))), `shed-daily-${stamp}.csv`);
    if (k === 'hourly') { const bs = store.hourlySince(0); downloadCsv(C.HOURLY_COLUMNS.slice(1), bs.map((b) => C.bucketToRow(b).slice(1)), `shed-hourly-${stamp}.csv`); }
    if (k === 'raw') downloadCsv(['received_utc', 'reading_utc', 'node', 'temp_c', 'rh_pct', 'pressure_hpa', 'lux', 'wind_ms', 'wind_gust_ms', 'battery_v', 'co2_ppm', 'scd_temp_c', 'scd_rh_pct', 'wind_v', 'revp_temp_c', 'rssi_dbm', 'snr_db', 'thi', 'thi_band', 'flags', 'sd_ok'],
      store.raw.map((r) => [C.isoUtc(r.recv), C.isoUtc(r.read), r.node, r.temp, r.rh, r.hpa, r.lux, r.wind, r.gust, r.batt, r.co2, r.scdT, r.scdRh, r.windV, r.revpT, r.rssi, r.snr, r.thi, r.band, r.flags, r.sdOk ? 'yes' : 'NO'].map((v) => (v === null ? '' : v))), `shed-readings-${stamp}.csv`);
    if (k === 'events') downloadCsv(['time_utc', 'node', 'kind', 'note', 'source'], store.events.map((x) => [C.isoUtc(x.t), x.node || '', x.kind, x.note, x.source]), `shed-events-${stamp}.csv`);
    if (k === 'nodes') downloadCsv(C.NODE_COLUMNS, store.nodeList().map((n) => C.NODE_COLUMNS.map((c) => (n[c] === null || n[c] === undefined ? '' : n[c]))), 'shed-nodes.csv');
  });

  // ---- for analysis ----
  const ab = card(g, { title: 'For analysis (and for Claude)', png: false, wide: true });
  ab.innerHTML = `<p style="margin-top:0">The Sheet now keeps small summary tabs next to the raw readings, all with the same meaning as on this dashboard:</p>
    <ul style="margin:0 0 6px;padding-left:20px;font-size:13.5px"><li><b>daily</b> — one row per node per day: the quickest way to analyse or to ask Claude about the data.</li><li><b>hourly</b> — one row per node per hour: diurnal patterns, control charts, correlations.</li><li><b>nodes</b> — names, intervals and positions (edit x/y, 0–1, to place nodes on the shed map).</li><li><b>events</b> — power cuts (automatic) and your own notes (type a row: time, node, kind, note).</li></ul>
    ${store.cfg.apiUrl ? `<p style="font-size:13px">Direct links: <a href="${esc(store.cfg.apiUrl)}?view=daily" target="_blank" rel="noopener">daily</a> · <a href="${esc(store.cfg.apiUrl)}?view=status" target="_blank" rel="noopener">status</a> · <a href="${esc(store.cfg.apiUrl)}?view=meta" target="_blank" rel="noopener">meta</a></p>` : ''}`;

  // ---- dictionary ----
  const dd = card(g, { title: 'Data dictionary', png: false, wide: true, csv: () => ({ header: ['field', 'meaning'], rows: DICT }) });
  dd.innerHTML = `<div class="tablewrap"><table class="t"><thead><tr><th>Field</th><th style="text-align:left">Meaning</th></tr></thead><tbody>${DICT.map(([a, b]) => `<tr><td><code>${esc(a)}</code></td><td class="left">${esc(b)}</td></tr>`).join('')}</tbody></table></div>
    <p class="note">${store.cfg.profile === 'chick' ? 'Limits used for chicks: target temperature by age (see the Warmth page), humidity 55–70 %, CO₂ under 2,500 ppm and never above 3,000 ppm, air speed under 0.15 m/s for young chicks. The layer limits below apply to the Layer shed page only. ' : ''}Limits used: THI bands ${C.LIMITS.thi.alert}/${C.LIMITS.thi.danger}/${C.LIMITS.thi.emergency}; breed ISA Brown; temperature comfort ${C.LIMITS.temp.lsl}–${C.LIMITS.temp.usl} °C, heat stress from ${C.LIMITS.temp.stress} °C, danger from ${C.LIMITS.temp.severe} °C, emergency from ${C.LIMITS.temp.emergency} °C; CO₂ ≤ ${C.LIMITS.co2.isa.toLocaleString()} ppm (ISA guide) and ≤ ${C.LIMITS.co2.limit.toLocaleString()} ppm (Red Tractor / EU); light ~${C.LIMITS.lux.target} lux in an open-sided house (ISA), outdoor ~${C.LIMITS.co2.baseline}; airflow target ${C.LIMITS.wind.target}–${C.LIMITS.wind.good} m/s in hot weather (Hy-Line); battery low ${C.LIMITS.batt.low} V, protect ${C.LIMITS.batt.critical} V.</p>`;
}
