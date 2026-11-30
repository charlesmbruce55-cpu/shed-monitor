// ======================================================================
//  Sheet-side part of Dashboard.gs (the shared core above is generated)
// ======================================================================
//  WHAT THIS ADDS (nothing here touches doPost, the SECRET or the readings tab):
//   - tabs: nodes, hourly, daily, events, dictionary
//   - buildSummaries(): hourly timer, adds only the NEW readings to the hourly/daily tabs
//   - doGet(): a read-only JSON link for the dashboard and the nightly archive
//   - updateWeather(): hourly outside weather for the farm from Open-Meteo (weather tab)
//
//  ONE-OFF SET-UP (in the Apps Script editor):
//   1. In Code.gs DELETE the old function doGet() { ... } (3 lines) - this file has the new one.
//   2. Select setupDashboard in the function list > Run > allow access.
//      It makes the tabs, starts the hourly timer and builds the summaries from all history.
//   3. Deploy > Manage deployments > (pencil) Edit > Version: NEW VERSION > Deploy.
//      Same web-app URL, so the gateway keeps working.
//
//  OUTSIDE WEATHER (one-off, after the above):
//   4. Add a script file called Private with one line (kept out of GitHub on purpose):
//        const FARM_LOCATION = { lat: -12.34, lon: 56.78 };     // the farm, 2 decimals is plenty
//   5. Select setupWeather > Run > allow "connect to an external service".
//      It makes the weather tab, fetches the last 92 days + 3-day forecast and starts an hourly timer.
//   6. Deploy a new version again (as step 3) so the link has the weather view.
// ======================================================================

const TABS = { READINGS: 'readings', LATEST: 'latest', HOURLY: 'hourly', DAILY: 'daily',
               NODES: 'nodes', EVENTS: 'events', DICT: 'dictionary', WEATHER: 'weather' };
const EVENT_COLUMNS = ['time_utc', 'farm_date', 'node', 'kind', 'note', 'source'];
const API_VERSION = 3;

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
// textCols: columns (1-based) kept as plain text so Sheets doesn't turn "2026-11-29" into a date
function tab_(name, headers, textCols) {
  const ss = ss_();
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (headers && sh.getLastRow() === 0) {
    (textCols || []).forEach(function (c) { sh.getRange(1, c, sh.getMaxRows(), 1).setNumberFormat('@'); });
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
  }
  return sh;
}
const TEXT_COLS = { hourly: [1, 2, 3], daily: [1, 2], events: [1, 2], weather: [1, 2, 4, 13] };
function props_() { return PropertiesService.getScriptProperties(); }
// Write rows from startRow: grows the tab when needed (new tabs have 1,000 rows) and formats the
// text columns of exactly these rows first, so dates stay text beyond the first 1,000 rows too.
function write_(sh, startRow, rows, textCols) {
  if (!rows.length) return;
  const need = startRow + rows.length - 1, max = sh.getMaxRows();
  if (need > max) sh.insertRowsAfter(max, Math.max(need - max, 500));
  (textCols || []).forEach(function (c) { sh.getRange(startRow, c, rows.length, 1).setNumberFormat('@'); });
  sh.getRange(startRow, 1, rows.length, rows[0].length).setValues(rows);
}

// ---------------- one-off set-up ----------------
function setupDashboard() {
  const nodes = tab_(TABS.NODES, NODE_COLUMNS);
  if (nodes.getLastRow() < 2) {
    nodes.getRange(2, 1, DEFAULT_NODES.length, NODE_COLUMNS.length).setValues(
      DEFAULT_NODES.map(function (n) { return NODE_COLUMNS.map(function (c) { return n[c]; }); }));
  }
  tab_(TABS.HOURLY, HOURLY_COLUMNS, TEXT_COLS.hourly);
  tab_(TABS.DAILY, DAILY_COLUMNS, TEXT_COLS.daily);
  tab_(TABS.EVENTS, EVENT_COLUMNS, TEXT_COLS.events);
  writeDictionary_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'buildSummaries') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('buildSummaries').timeBased().everyHours(1).create();
  const res = buildSummaries();
  Logger.log('Set-up done. ' + JSON.stringify(res));
}

// Start the summaries again from the very first reading (e.g. after editing the nodes tab intervals).
// Also run this after deleting rows from the readings tab.
function rebuildSummaries() {
  [TABS.HOURLY, TABS.DAILY].forEach(function (n) {
    const sh = ss_().getSheetByName(n);
    if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent();
  });
  // keep events you typed yourself; the automatic power-cut events are rebuilt
  const es = ss_().getSheetByName(TABS.EVENTS);
  if (es && es.getLastRow() > 1) {
    const keep = es.getRange(2, 1, es.getLastRow() - 1, EVENT_COLUMNS.length).getValues()
      .filter(function (r) { return r[0] !== '' && r[5] !== 'auto'; });
    es.getRange(2, 1, es.getLastRow() - 1, EVENT_COLUMNS.length).clearContent();
    if (keep.length) es.getRange(2, 1, keep.length, EVENT_COLUMNS.length).setValues(keep);
  }
  props_().deleteProperty('lastRow');
  props_().deleteProperty('recentKeys');
  props_().deleteProperty('powerState');
  Logger.log(JSON.stringify(buildSummaries()));
}

// ---------------- summaries ----------------
function readNodes_() {
  const sh = ss_().getSheetByName(TABS.NODES);
  if (!sh || sh.getLastRow() < 2) return DEFAULT_NODES;
  const v = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  const head = v[0].map(String);
  return v.slice(1).filter(function (r) { return r[0] !== ''; }).map(function (r) {
    const o = {}; head.forEach(function (h, i) { o[h] = r[i]; }); return o;
  });
}

// key column (A) of a summary tab -> { key: rowNumber }
function indexOf_(sh) {
  const n = sh.getLastRow();
  const idx = {};
  if (n < 2) return idx;
  sh.getRange(2, 1, n - 1, 1).getValues().forEach(function (r, i) { if (r[0] !== '') idx[String(r[0])] = i + 2; });
  return idx;
}

function buildSummaries() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { skipped: 'busy' };
  try {
    const t0 = Date.now();
    const rd = ss_().getSheetByName(TABS.READINGS);
    if (!rd) return { skipped: 'no readings tab' };
    const p = props_();
    const lastDone = parseInt(p.getProperty('lastRow') || '1', 10);
    const lastRow = rd.getLastRow();
    if (lastRow <= lastDone) { p.setProperty('lastBuild', new Date().toISOString()); return { newRows: 0 }; }

    const width = READING_HEADERS.length;
    const values = rd.getRange(lastDone + 1, 1, lastRow - lastDone, width).getValues();

    // de-duplicate radio retries (same node, same reading time, same boot number)
    let recent = [];
    try { recent = JSON.parse(p.getProperty('recentKeys') || '[]'); } catch (e) { recent = []; }
    const seen = {}; recent.forEach(function (k) { seen[k] = 1; });
    const recs = [];
    values.forEach(function (row) {
      if (row[1] === '' || row[1] === null) return;
      const r = recFromRow(row, true);
      if (!isFinite(r.node) || r.t === null) return;
      const k = recKey(r);
      if (seen[k]) return;
      seen[k] = 1; recent.push(k);
      recs.push(r);
    });
    if (recent.length > 250) recent = recent.slice(recent.length - 250);

    // hourly: merge new buckets into existing rows (late rows from a WiFi outage land in old hours)
    const hs = tab_(TABS.HOURLY, HOURLY_COLUMNS, TEXT_COLS.hourly);
    const hIdx = indexOf_(hs);
    const fresh = bucketize(recs);
    const appendRows = [];
    const touchedDays = {};
    Object.keys(fresh).forEach(function (key) {
      let b = fresh[key];
      const rowNo = hIdx[key];
      if (rowNo) {
        const old = bucketFromRow(hs.getRange(rowNo, 1, 1, HOURLY_COLUMNS.length).getValues()[0], true);
        b = mergeBuckets(old, b);
        hs.getRange(rowNo, 1, 1, HOURLY_COLUMNS.length).setValues([bucketToRow(b)]);
      } else {
        appendRows.push(bucketToRow(b));
      }
      touchedDays[b.node + '|' + farmDate(b.hour)] = 1;
    });
    if (appendRows.length) {
      appendRows.sort(function (a, b) { return a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[4] - b[4]; });
      write_(hs, hs.getLastRow() + 1, appendRows, TEXT_COLS.hourly);
    }

    // daily: recompute each touched node-day from its hourly rows
    const nodes = readNodes_();
    const hIdx2 = indexOf_(hs);
    const byDay = {};
    Object.keys(hIdx2).forEach(function (key) {
      const parts = key.split('|');
      const dk = parts[0] + '|' + farmDate(Date.parse(parts[1]));
      if (touchedDays[dk]) (byDay[dk] = byDay[dk] || []).push(hIdx2[key]);
    });
    const ds = tab_(TABS.DAILY, DAILY_COLUMNS, TEXT_COLS.daily);
    const dIdx = indexOf_(ds);
    const dAppend = [];
    const nowMs = Date.now();
    Object.keys(byDay).forEach(function (dk) {
      const rows = byDay[dk];
      const lo = Math.min.apply(null, rows), hi = Math.max.apply(null, rows);
      const block = hs.getRange(lo, 1, hi - lo + 1, HOURLY_COLUMNS.length).getValues();
      const buckets = rows.map(function (rn) { return bucketFromRow(block[rn - lo], true); });
      const node = parseInt(dk.split('|')[0], 10), date = dk.split('|')[1];
      const drow = dailyRow(node, date, buckets, nodeInterval(nodes, node), nowMs);
      if (dIdx[dk]) ds.getRange(dIdx[dk], 1, 1, DAILY_COLUMNS.length).setValues([drow]);
      else dAppend.push(drow);
    });
    if (dAppend.length) {
      dAppend.sort(function (a, b) { return a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[2] - b[2]; });
      write_(ds, ds.getLastRow() + 1, dAppend, TEXT_COLS.daily);
    }

    // automatic events: power cuts (P flag starts / stops)
    let power = {};
    try { power = JSON.parse(p.getProperty('powerState') || '{}'); } catch (e) { power = {}; }
    const ev = [];
    recs.slice().sort(function (a, b) { return a.t - b.t; }).forEach(function (r) {
      const onBatt = (r.flags || '').indexOf('P') >= 0;
      const was = !!power[r.node];
      if (onBatt !== was) {
        ev.push([isoUtc(r.t), farmDate(r.t), r.node, onBatt ? 'power_cut' : 'power_back',
                 onBatt ? 'Mains off: running on battery' : 'Mains back', 'auto']);
        power[r.node] = onBatt;
      }
    });
    if (ev.length) {
      const es = tab_(TABS.EVENTS, EVENT_COLUMNS, TEXT_COLS.events);
      write_(es, es.getLastRow() + 1, ev, TEXT_COLS.events);
    }

    p.setProperties({ lastRow: String(lastRow), recentKeys: JSON.stringify(recent),
                      powerState: JSON.stringify(power), lastBuild: new Date().toISOString() });
    CacheService.getScriptCache().removeAll(['v_daily', 'v_status', 'v_meta']);
    return { newRows: values.length, used: recs.length, hourlyNew: appendRows.length,
             daysUpdated: Object.keys(byDay).length, events: ev.length, ms: Date.now() - t0 };
  } finally {
    lock.releaseLock();
  }
}

// ---------------- read-only JSON link ----------------
//  ?view=status            latest reading per node + node list + alerts
//  ?view=recent&hours=48   raw readings from the last N hours (max 336)
//  ?view=since&t=ISO       raw readings received after time t (for 1-minute refresh)
//  ?view=hourly&from=YYYY-MM-DD&to=YYYY-MM-DD&cols=a,b   (farm dates; default last 8 days)
//  ?view=daily             all daily rows
//  ?view=raw&from=&to=     raw readings by farm date (for the nightly archive; max 62 days)
//  ?view=weather&from=YYYY-MM-DD&to=   outside weather by farm date (default: last 7 days + forecast)
//  ?view=nodes | events | meta
function doGet(e) {
  const q = (e && e.parameter) || {};
  const view = q.view || 'meta';
  let out;
  try {
    if (view === 'status') out = cached_('v_status', 30, apiStatus_);
    else if (view === 'recent') out = apiRecent_(Math.min(336, Math.max(1, parseFloat(q.hours || '48'))));
    else if (view === 'since') out = apiSince_(q.t);
    else if (view === 'hourly') out = pickCols_(apiHourly_(q.from, q.to), q.cols);
    else if (view === 'daily') out = pickCols_(cached_('v_daily', 300, function () { return tableOf_(TABS.DAILY, DAILY_COLUMNS); }), q.cols);
    else if (view === 'raw') out = apiRaw_(q.from, q.to);
    else if (view === 'nodes') out = { columns: NODE_COLUMNS, rows: readNodes_().map(function (n) { return NODE_COLUMNS.map(function (c) { return n[c]; }); }) };
    else if (view === 'events') out = tableOf_(TABS.EVENTS, EVENT_COLUMNS);
    else if (view === 'weather') out = pickCols_(apiWeather_(q.from, q.to), q.cols);
    else out = cached_('v_meta', 60, apiMeta_);
    out.ok = true;
  } catch (err) {
    out = { ok: false, error: String(err) };
  }
  out.view = view; out.api = API_VERSION; out.generated = new Date().toISOString();
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// ?cols=a,b,c  keeps only those columns (smaller download on a phone)
function pickCols_(t, cols) {
  if (!cols) return t;
  const want = String(cols).split(',');
  const idx = want.map(function (c) { return t.columns.indexOf(c); }).filter(function (i) { return i >= 0; });
  const out = {}; Object.keys(t).forEach(function (k) { out[k] = t[k]; });
  out.columns = idx.map(function (i) { return t.columns[i]; });
  out.rows = t.rows.map(function (r) { return idx.map(function (i) { return r[i]; }); });
  return out;
}
function cached_(key, seconds, fn) {
  const c = CacheService.getScriptCache();
  const hit = c.get(key);
  if (hit) return JSON.parse(hit);
  const val = fn();
  const s = JSON.stringify(val);
  if (s.length < 95000) c.put(key, s, seconds);
  return val;
}

function cell_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return isoUtc(v.getTime());
  return v;
}
function tableOf_(name, columns) {
  const sh = ss_().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return { columns: columns, rows: [] };
  const v = sh.getRange(2, 1, sh.getLastRow() - 1, columns.length).getValues();
  return { columns: columns, rows: v.filter(function (r) { return r[0] !== ''; }).map(function (r) { return r.map(cell_); }) };
}

// Read readings from the bottom up in blocks until stop(row) says enough.
function tail_(stop) {
  const sh = ss_().getSheetByName(TABS.READINGS);
  const out = [];
  if (!sh) return out;
  let end = sh.getLastRow();
  const W = READING_HEADERS.length, BLOCK = 600;
  while (end >= 2) {
    const start = Math.max(2, end - BLOCK + 1);
    const block = sh.getRange(start, 1, end - start + 1, W).getValues();
    let done = false;
    for (let i = block.length - 1; i >= 0; i--) {
      if (block[i][1] === '') continue;
      if (stop(block[i])) { done = true; break; }
      out.push(block[i].map(cell_));
    }
    if (done) break;
    end = start - 1;
  }
  out.reverse();
  return out;
}
function rcvMs_(row) { return toMs(row[0], true) || 0; }

function apiRecent_(hours) {
  const cutoff = Date.now() - hours * HOUR_MS - 2 * HOUR_MS;  // small margin for late rows
  return { columns: READING_HEADERS, rows: tail_(function (row) { return rcvMs_(row) < cutoff; }) };
}
function apiSince_(t) {
  const since = toMs(t, true);
  if (!since) return apiRecent_(1);
  return { columns: READING_HEADERS, rows: tail_(function (row) { return rcvMs_(row) <= since; }) };
}
function apiRaw_(from, to) {
  if (!from || !to) throw new Error('raw needs from and to (YYYY-MM-DD)');
  const a = farmDayStartMs(from), b = farmDayStartMs(to) + DAY_MS;
  if (b - a > 62 * DAY_MS) throw new Error('raw: at most 62 days per request');
  const sh = ss_().getSheetByName(TABS.READINGS);
  const rows = [];
  if (sh && sh.getLastRow() > 1) {
    const v = sh.getRange(2, 1, sh.getLastRow() - 1, READING_HEADERS.length).getValues();
    v.forEach(function (row) {
      if (row[1] === '') return;
      const r = recFromRow(row, true);
      if (r.t >= a && r.t < b) rows.push(row.map(cell_));
    });
  }
  return { columns: READING_HEADERS, rows: rows };
}
function apiHourly_(from, to) {
  const now = Date.now();
  const f = from || farmDate(now - 7 * DAY_MS), t = to || farmDate(now);
  const all = tableOf_(TABS.HOURLY, HOURLY_COLUMNS);
  all.rows = all.rows.filter(function (r) { return String(r[2]) >= f && String(r[2]) <= t; });
  all.from = f; all.to = t;
  return all;
}
function apiStatus_() {
  const sh = ss_().getSheetByName(TABS.LATEST);
  let rows = [];
  if (sh && sh.getLastRow() > 1) {
    rows = sh.getRange(2, 1, sh.getLastRow() - 1, READING_HEADERS.length).getValues()
      .filter(function (r) { return r[1] !== ''; }).map(function (r) { return r.map(cell_); });
  }
  const nodes = readNodes_();
  const now = Date.now();
  const alerts = [];
  rows.forEach(function (row) {
    const r = recFromRow(row, true);
    const meta = nodes.filter(function (n) { return +n.node === r.node; })[0];
    alertsFor(r, meta, now).forEach(function (a) { alerts.push(a); });
  });
  return { columns: READING_HEADERS, rows: rows, nodes: nodes, alerts: alerts,
           lastBuild: props_().getProperty('lastBuild') || '' };
}
function apiMeta_() {
  const rd = ss_().getSheetByName(TABS.READINGS);
  const hs = ss_().getSheetByName(TABS.HOURLY), ds = ss_().getSheetByName(TABS.DAILY);
  const ws = ss_().getSheetByName(TABS.WEATHER);
  return { readings: rd ? rd.getLastRow() - 1 : 0, hourly: hs ? hs.getLastRow() - 1 : 0, daily: ds ? ds.getLastRow() - 1 : 0,
           weather: ws ? ws.getLastRow() - 1 : 0, lastWeather: props_().getProperty('lastWeather') || '',
           lastBuild: props_().getProperty('lastBuild') || '', farmUtcOffsetH: FARM_UTC_OFFSET_H, limits: LIMITS,
           views: ['status', 'recent', 'since', 'hourly', 'daily', 'raw', 'nodes', 'events', 'weather', 'meta'] };
}

// ---------------- data dictionary tab ----------------
function writeDictionary_() {
  const sh = tab_(TABS.DICT, ['tab', 'column', 'meaning', 'unit']);
  const d = [
    ['readings', 'received_utc', 'When the Sheet received the row (Google time)', 'date-time'],
    ['readings', 'reading_utc', 'When the node took the reading (node clock; blank if the clock was lost)', 'date-time'],
    ['readings', 'temp_c / rh_pct / pressure_hpa', 'BME280 air temperature, relative humidity, pressure', 'C / % / hPa'],
    ['readings', 'lux', 'BH1750 light level', 'lux'],
    ['readings', 'wind_ms', 'Rev P air speed, 5-min mean (vent nodes)', 'm/s'],
    ['readings', 'battery_v', '18650 voltage', 'V'],
    ['readings', 'flags', 'B BME missing, L light missing, C clock, S no CO2, A ADS missing, W Rev P no 12 V/warming, Z not zeroed, P on battery', ''],
    ['readings', 'rssi_dbm / snr_db', 'Radio signal at the gateway (closer to 0 = stronger) / signal-to-noise', 'dBm / dB'],
    ['readings', 'thi / thi_band', 'Temperature-humidity index for layers (Zulovich & DeShazer, F scale) and band', ''],
    ['readings', 'co2_ppm', 'SCD41 CO2 (vent nodes)', 'ppm'],
    ['readings', 'wind_gust_ms', 'Strongest 2-s wind sample in the period', 'm/s'],
    ['hourly', 'key / hour_utc / farm_date / farm_hour', 'One row per node per hour; farm time = UTC+2', ''],
    ['hourly', 'rows', 'Readings received in that hour', 'count'],
    ['hourly', 'comfort/alert/danger/emergency', 'Readings in each THI band', 'count'],
    ['hourly', 'thiExcess', 'Sum over readings of (THI - 70) where above 70', 'THI units'],
    ['hourly', 'co2Over', 'Readings with CO2 above 3,000 ppm', 'count'],
    ['hourly', '<var>_n/_mean/_min/_max', 'Count, mean, min, max of each variable in the hour', ''],
    ['daily', 'expected / completeness_pct', 'Readings expected from the node interval / % received', ''],
    ['daily', 'h_comfort ... h_emergency', 'Hours in each THI band (readings x interval)', 'h'],
    ['daily', 'heat_load_dh', 'Degree-hours of THI above 70', 'THI-h'],
    ['daily', 'h_co2_over', 'Hours with CO2 above 3,000 ppm', 'h'],
    ['daily', 'lag_mean_s', 'Mean delay between reading and arrival (large = gateway queue/WiFi outage)', 's'],
    ['nodes', 'x, y', 'Position on the shed plan, 0-1 from the left / from the top', ''],
    ['events', 'kind', 'power_cut, power_back (automatic) or anything you type (note)', ''],
    ['weather', 'hour_utc / farm_date / farm_hour', 'One row per hour of outside weather for the farm (Open-Meteo model, ~10 km grid, CC BY 4.0)', ''],
    ['weather', 'kind', 'past = the model\'s estimate for an hour that has happened; forecast = not yet', ''],
    ['weather', 'temp_c / rh_pct / dew_c', 'Outside air temperature, humidity and dew point at 2 m, at that hour', 'C / % / C'],
    ['weather', 'wind_ms', 'Wind speed at 10 m, at that hour', 'm/s'],
    ['weather', 'cloud_pct / solar_wm2 / rain_mm', 'Cloud cover; sunshine (mean of the hour ending then); rain in that hour', '% / W/m2 / mm'],
    ['weather', 'thi', 'Outside THI, same formula as the shed', ''],
    ['weather', 'fetched_utc', 'When this row was last downloaded', '']
  ];
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 4).clearContent();
  sh.getRange(2, 1, d.length, 4).setValues(d);
}

// ---------------- outside weather (Open-Meteo) ----------------
// The farm's location is kept in a separate script file "Private" (not on GitHub):
//   const FARM_LOCATION = { lat: -12.34, lon: 56.78 };
function farmLocation_() {
  if (typeof FARM_LOCATION !== 'undefined' && FARM_LOCATION && isFinite(FARM_LOCATION.lat) && isFinite(FARM_LOCATION.lon)) return FARM_LOCATION;
  return null;
}
function setupWeather() {
  tab_(TABS.WEATHER, WEATHER_COLUMNS, TEXT_COLS.weather);
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'updateWeather') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('updateWeather').timeBased().everyHours(1).create();
  writeDictionary_();
  const n = updateWeather_(92, 3);
  Logger.log('Weather set-up done: ' + n + ' hours fetched, hourly timer started.');
}
// hourly timer: refresh the last 2 days and the next 3 (run by hand on an empty tab, it does the full set-up)
function updateWeather() {
  const sh = ss_().getSheetByName(TABS.WEATHER);
  if (!sh || sh.getLastRow() < 2) return setupWeather();
  return updateWeather_(2, 3);
}
function updateWeather_(pastDays, forecastDays) {
  const loc = farmLocation_();
  if (!loc) throw new Error('No farm location. Add a script file called Private with: const FARM_LOCATION = { lat: -12.34, lon: 56.78 };');
  const res = UrlFetchApp.fetch(weatherUrl(loc.lat, loc.lon, pastDays, forecastDays), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Open-Meteo answered ' + res.getResponseCode() + ': ' + String(res.getContentText()).slice(0, 200));
  const fresh = weatherRows(JSON.parse(res.getContentText()), Date.now());
  if (!fresh.length) return 0;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return 0;
  try {
    const sh = tab_(TABS.WEATHER, WEATHER_COLUMNS, TEXT_COLS.weather);
    const W = WEATHER_COLUMNS.length, first = fresh[0][0];
    // rows are kept in time order, so only the tail from the first fetched hour is rewritten
    const n = sh.getLastRow();
    let start = n + 1, tail = [];
    if (n >= 2) {
      const keys = sh.getRange(2, 1, n - 1, 1).getValues().map(function (r) { return String(r[0]); });
      let i = keys.length;
      while (i > 0 && (keys[i - 1] === '' || keys[i - 1] >= first)) i--;
      start = i + 2;
      if (start <= n) tail = sh.getRange(start, 1, n - start + 1, W).getValues();
    }
    const merged = {};
    tail.forEach(function (r) { if (r[0] !== '') merged[String(r[0])] = r; });
    fresh.forEach(function (r) { merged[r[0]] = r.map(function (v) { return v === null ? '' : v; }); });
    const out = Object.keys(merged).sort().map(function (k) { return merged[k]; });
    write_(sh, start, out, TEXT_COLS.weather);
    if (start + out.length <= n) sh.getRange(start + out.length, 1, n - start - out.length + 1, W).clearContent();
    props_().setProperty('lastWeather', isoUtc(Date.now()));
  } finally {
    lock.releaseLock();
  }
  try { CacheService.getScriptCache().removeAll(['v_meta']); } catch (e) { /* not important */ }
  return fresh.length;
}
function apiWeather_(from, to) {
  const now = Date.now();
  const f = from || farmDate(now - 7 * DAY_MS), t = to || '9999-12-31';
  const all = tableOf_(TABS.WEATHER, WEATHER_COLUMNS);
  all.rows = all.rows.filter(function (r) { return String(r[1]) >= f && String(r[1]) <= t; });
  all.from = f; all.lastWeather = props_().getProperty('lastWeather') || '';
  return all;
}
