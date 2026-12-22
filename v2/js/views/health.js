// SYSTEM HEALTH: is the data complete and trustworthy? Batteries, signal, gaps, delays, flags.
import * as C from '../core.js';
import { lineChart, barChart, fmt, fmtAge, fmtDateTime, fmtShortDate, esc, scaleColor } from '../charts.js';
import { card, grid, timeSeries, seriesCsv, winFrom, dailyFrom, selectedNodes, nodeName, nodeColor, empty, RES_LABEL, ZONES } from './common.js';

export function render(root, ctx) {
  const { store, now } = ctx;
  const from = winFrom(ctx), fromDate = C.farmDate(dailyFrom(ctx));
  const nodes = selectedNodes(ctx);
  const latest = store.latest();
  const daily = store.dailyCurrent(fromDate, now).filter((d) => ctx.state.nodes.has(d.node));
  const g = grid(root);

  // ---- node table ----
  const today = C.farmDate(now);
  const rowsT = nodes.map((n) => {
    const r = latest.get(n.node);
    const dToday = daily.find((d) => d.node === n.node && d.farm_date === today);
    const bdays = daily.filter((d) => d.node === n.node && d.batt_min !== null && d.farm_date < today).slice(-7);
    const lr = C.linreg(bdays.map((d, i) => i), bdays.map((d) => d.batt_min));
    const slope = lr ? lr.b : null;                                  // V per day
    const daysLeft = n.type !== 'vent' && r && r.batt !== null && slope !== null && slope < -0.0005 ? (r.batt - C.LIMITS.batt.critical) / -slope : null;
    const comp = daily.filter((d) => d.node === n.node && d.farm_date < today);
    const compMean = comp.length ? comp.reduce((s, d) => s + (d.completeness_pct || 0), 0) / comp.length : null;
    return { n, r, dToday, slope, daysLeft, compMean };
  });
  const tb = card(g, { title: 'Nodes at a glance', sub: 'last reading, completeness, battery trend and radio', wide: true, png: false,
    csv: () => ({ header: ['node', 'last_reading_utc', 'interval_min', 'completeness_today_pct', 'completeness_window_pct', 'battery_v', 'battery_trend_v_per_day', 'days_to_3v4', 'rssi_dbm', 'snr_db', 'flags'],
      rows: rowsT.map((x) => [x.n.node, x.r ? C.isoUtc(x.r.recv || x.r.t) : '', x.n.interval_min, x.dToday ? x.dToday.completeness_pct : '', x.compMean === null ? '' : +x.compMean.toFixed(1), x.r ? x.r.batt : '', x.slope === null ? '' : +x.slope.toFixed(4), x.daysLeft === null ? '' : Math.round(x.daysLeft), x.r ? x.r.rssi : '', x.r ? x.r.snr : '', x.r ? x.r.flags : '']) }) });
  tb.innerHTML = `<div class="tablewrap"><table class="t"><thead><tr><th>Node</th><th>Last reading</th><th>Every</th><th>Today</th><th>Window</th><th>Battery</th><th>Trend</th><th>Days to 3.4 V</th><th>Signal</th><th>SNR</th><th>Flags</th></tr></thead><tbody>${rowsT.map((x) => {
    const r = x.r, age = r ? now - (r.recv || r.t) : null, stale = r && age > (3 * (+x.n.interval_min || 10) + 10) * 60000;
    return `<tr><td><span style="color:${nodeColor(ctx, x.n.node)}">●</span> ${esc(nodeName(ctx, x.n.node))}</td>
      <td style="${stale ? 'color:var(--bad);font-weight:600' : ''}" title="${r ? esc(fmtDateTime(r.recv || r.t)) : ''}">${r ? fmtAge(r.recv || r.t, now) : '—'}</td>
      <td>${x.n.interval_min} min</td><td>${x.dToday && x.dToday.completeness_pct !== null ? fmt(x.dToday.completeness_pct, 0) + ' %' : '—'}</td>
      <td>${x.compMean === null ? '—' : fmt(x.compMean, 0) + ' %'}</td>
      <td>${r && r.batt !== null ? fmt(r.batt, 2) + ' V' : '—'}${x.n.type === 'vent' ? ' <span class="badge">mains</span>' : ''}</td>
      <td>${x.slope === null ? '—' : (x.slope >= 0 ? '+' : '') + fmt(x.slope * 1000, 1) + ' mV/day'}</td>
      <td>${x.n.type === 'vent' ? 'n/a' : (r && r.batt !== null && r.batt <= C.LIMITS.batt.critical) ? '<b style="color:var(--bad)">now</b>' : x.daysLeft === null ? 'steady' : Math.round(x.daysLeft) + ' days'}</td>
      <td>${r && r.rssi !== null ? Math.round(r.rssi) + ' dBm' : '—'}</td><td>${r && r.snr !== null ? fmt(r.snr, 1) + ' dB' : '—'}</td><td>${r && r.flags ? esc(r.flags) : '<span class="muted">none</span>'}</td></tr>`;
  }).join('')}</tbody></table></div>`;

  // ---- completeness grid ----
  const dates = Array.from(new Set(daily.map((d) => d.farm_date))).sort().slice(-45);
  const cb = card(g, { title: 'Readings received (% of expected)', sub: 'each square = one node-day · green 100 %, red = missing data · today is partial', wide: true, png: false,
    csv: () => ({ header: ['node'].concat(dates), rows: nodes.map((n) => [n.node].concat(dates.map((dt) => { const d = daily.find((x) => x.node === n.node && x.farm_date === dt); return d ? d.completeness_pct : 0; }))) }) });
  if (dates.length) {
    let h = `<div class="tablewrap"><div class="hm" style="grid-template-columns: 90px repeat(${dates.length}, minmax(22px, 1fr)); min-width:${120 + dates.length * 24}px"><div></div>`;
    h += dates.map((dt, i) => `<div class="colh">${i % 3 === 0 ? fmtShortDate(dt).split(' ')[0] : ''}</div>`).join('');
    nodes.forEach((n) => {
      h += `<div class="lab">${esc(nodeName(ctx, n.node))}</div>`;
      dates.forEach((dt) => { const d = daily.find((x) => x.node === n.node && x.farm_date === dt); const v = d ? d.completeness_pct : 0; const bg = v >= 98 ? '#2e9e5b' : v >= 90 ? '#8cc084' : v >= 60 ? '#e6c229' : v > 0 ? '#e8710a' : '#c62828';
        h += `<div class="c" style="background:${bg}" title="${esc(nodeName(ctx, n.node))} ${dt}: ${d ? d.rows + ' of ' + d.expected + ' readings' : 'no readings'}"></div>`; });
    });
    cb.innerHTML = h + '</div></div><div class="mini-legend"><span><i style="background:#2e9e5b"></i>≥ 98 %</span><span><i style="background:#8cc084"></i>90–98 %</span><span><i style="background:#e6c229"></i>60–90 %</span><span><i style="background:#e8710a"></i>&lt; 60 %</span><span><i style="background:#c62828"></i>none</span></div>';
  } else empty(cb);

  // ---- battery, signal, delay ----
  const bt = timeSeries(ctx, { field: 'batt', stat: 'min', dailyCol: 'batt_min' });
  const b1 = card(g, { title: 'Battery voltage', sub: RES_LABEL[bt.res] + ' (lowest) · basic nodes run on the 18650; vent nodes only use it in power cuts', csv: seriesCsv(bt, 'V') });
  if (bt.series.length) lineChart(b1, { xs: bt.xs, series: bt.series, height: 220, unit: 'V', decimals: 2, bands: ZONES.batt, hlines: [{ y: C.LIMITS.batt.low, color: '#e8710a', label: 'low 3.5 V' }, { y: C.LIMITS.batt.critical, color: '#c62828', label: 'protect 3.4 V' }] }); else empty(b1);
  const rs = timeSeries(ctx, { field: 'rssi', stat: 'mean', dailyCol: 'rssi_mean' });
  const b2 = card(g, { title: 'Radio signal at the gateway', sub: RES_LABEL[rs.res] + ' · closer to 0 = stronger; below about −115 dBm gets unreliable' + (ctx.store.cfg.profile === 'chick' ? '. In House 1 these nodes read −71 to −90' : ''), csv: seriesCsv(rs, 'dBm') });
  if (rs.series.length) lineChart(b2, { xs: rs.xs, series: rs.series, height: 220, unit: 'dBm', decimals: 0, bands: ZONES.rssi, hlines: [{ y: C.LIMITS.rssi.weak, color: '#c62828', label: 'weak −115' }] }); else empty(b2);
  const lg = timeSeries(ctx, { field: 'lag', stat: 'mean', dailyCol: 'lag_mean_s' });
  lg.series.forEach((s) => { s.values = s.values.map((v) => (v === null || v === undefined ? v : v / 60)); });
  const b3 = card(g, { title: 'Delay from reading to Sheet', sub: 'minutes · normally under a minute; a jump means the office WiFi was down and the gateway queued readings', csv: seriesCsv(lg, 'min') });
  if (lg.series.length) lineChart(b3, { xs: lg.xs, series: lg.series, height: 200, unit: 'min', decimals: 1, yMin: 0 }); else empty(b3, 'Needs readings with a valid node clock.');

  // ---- flags per day ----
  const fl = [['flag_P', 'P on battery (power cut)', '#e8710a'], ['flag_W', 'W Rev P no 12 V / warming', '#d9a400'], ['flag_S', 'S no CO₂ reading', '#c62828'], ['flag_C', 'C clock problem', '#7a5195'], ['flag_other', 'B/L/A/Z sensor flags', '#555'], ['sd_fail', 'SD card failed', '#000']];
  const b4 = card(g, { title: 'Flags per day', sub: 'readings carrying each warning flag, all selected nodes',
    csv: () => ({ header: ['farm_date'].concat(fl.map((f) => f[0])), rows: dates.map((dt) => [dt].concat(fl.map((f) => daily.filter((d) => d.farm_date === dt).reduce((s, d) => s + (d[f[0]] || 0), 0)))) }) });
  if (dates.length) barChart(b4, { labels: dates.map(fmtShortDate), stacked: true, height: 210, decimals: 0, stacks: fl.map(([k, l, c]) => ({ label: l, color: c, values: dates.map((dt) => daily.filter((d) => d.farm_date === dt).reduce((s, d) => s + (d[k] || 0), 0)) })) });
  else empty(b4);

  // ---- events ----
  const ev = store.events.filter((e) => e.t >= from).sort((a, b) => b.t - a.t).slice(0, 60);
  const b5 = card(g, { title: 'Events', sub: 'automatic power cuts plus any notes typed into the events tab', png: false,
    csv: () => ({ header: ['time_utc', 'node', 'kind', 'note', 'source'], rows: ev.map((e) => [C.isoUtc(e.t), e.node || '', e.kind, e.note, e.source]) }) });
  b5.innerHTML = ev.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Farm time</th><th>Node</th><th>Event</th><th>Note</th></tr></thead><tbody>${ev.map((e) => `<tr><td>${esc(fmtDateTime(e.t))}</td><td>${e.node ? esc(nodeName(ctx, e.node)) : '—'}</td><td>${esc(e.kind)}</td><td class="left">${esc(e.note || '')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">No events in this window.</p>';
  void scaleColor;
}
