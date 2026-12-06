// AIR & CO2 (ventilation nodes): is the shed breathing, and is there enough airflow when it's hot?
import * as C from '../core.js';
import { lineChart, scatter, barChart, fmt, fmtShortDate } from '../charts.js';
import { card, grid, kpis, timeSeries, seriesCsv, winFrom, dailyFrom, dailyNote, selectedNodes, nodeName, nodeColor, empty, RES_LABEL, isVent, ZONES, zoneKey } from './common.js';
import { profile, colorProfile } from './heat.js';

export function render(root, ctx) {
  const from = winFrom(ctx);
  const vents = selectedNodes(ctx, isVent);
  if (!vents.length) { root.insertAdjacentHTML('beforeend', '<p class="empty">Select a ventilation node (1 or 2) in the node buttons above to see CO₂ and airflow.</p>'); return; }
  const ventSet = new Set(vents.map((n) => n.node));
  const hourly = ctx.store.hourlySince(from).filter((b) => ventSet.has(b.node));

  // ---- headline numbers ----
  let co2s = 0, co2n = 0, over = 0, rows = 0, hotH = 0, hotWindy = 0, windS = 0, windN = 0;
  hourly.forEach((b) => {
    if (b.v.co2.n) { co2s += b.v.co2.mean * b.v.co2.n; co2n += b.v.co2.n; }
    over += b.c.co2Over; rows += b.c.rows;
    if (b.v.wind.n) { windS += b.v.wind.mean * b.v.wind.n; windN += b.v.wind.n; }
    if (b.v.thi.n && b.v.thi.mean >= C.LIMITS.thi.alert && b.v.wind.n) { hotH++; if (b.v.wind.mean >= C.LIMITS.wind.target) hotWindy++; }
  });
  const co2m = co2n ? co2s / co2n : null;
  kpis(root, [
    { label: 'Mean CO₂', value: co2m === null ? '—' : Math.round(co2m).toLocaleString(), unit: 'ppm', note: co2m === null ? '' : `${Math.round(co2m - C.LIMITS.co2.baseline)} ppm above outdoor air (~425)` },
    { label: 'Time above 3,000 ppm', value: rows ? fmt(100 * over / rows, 1) : '—', unit: '%', cls: over ? 'warn' : 'good', note: 'welfare limit at bird height' },
    { label: 'Mean airflow', value: windN ? fmt(windS / windN, 2) : '—', unit: 'm/s', note: 'target in hot weather: 1.8–2.0 m/s' },
    { label: 'Hot hours with enough airflow', value: hotH ? fmt(100 * hotWindy / hotH, 0) : '—', unit: '%', cls: hotH && hotWindy / hotH < 0.5 ? 'bad' : hotH ? 'warn' : '', note: hotH ? `${hotWindy} of ${hotH} hours with THI ≥ 70 had ≥ 1.8 m/s` : 'no hot hours in this window' }
  ]);

  const g = grid(root);
  // ---- CO2 over time ----
  const co2 = timeSeries(ctx, { field: 'co2', stat: 'mean', dailyCol: 'co2_mean', nodes: vents });
  const b1 = card(g, { title: 'CO₂', sub: `${RES_LABEL[co2.res]} · red line: 3,000 ppm welfare limit · ISA Brown guide max 2,500 ppm · grey: outdoor air`, wide: true, csv: seriesCsv(co2, 'ppm'), note: zoneKey('co2') });
  if (co2.series.length) lineChart(b1, { xs: co2.xs, series: co2.series, height: 260, unit: 'ppm', decimals: 0, yMin: 0, bands: ZONES.co2,
    hlines: [{ y: C.LIMITS.co2.limit, color: '#c62828', label: '3,000 ppm limit', keepInView: true }, { y: C.LIMITS.co2.baseline, color: '#888', label: 'outdoor ~425' }] }); else empty(b1);

  // ---- airflow mean + gust ----
  const wm = timeSeries(ctx, { field: 'wind', stat: 'mean', dailyCol: 'wind_mean', nodes: vents });
  const wg = timeSeries(ctx, { field: 'gust', stat: 'max', dailyCol: 'gust_max', nodes: vents });
  const b2 = card(g, { title: 'Airflow at the Rev P', sub: `${RES_LABEL[wm.res]} · solid = mean, dotted = strongest gust · green band: 1.8–2.0 m/s target`, wide: true,
    csv: () => { const a = seriesCsv(wm, 'mean m/s')(), b = seriesCsv(wg, 'gust m/s')(); return { header: a.header.concat(b.header.slice(2)), rows: a.rows.map((r, i) => r.concat((b.rows[i] || []).slice(2))) }; } });
  if (wm.series.length) {
    const gmap = new Map(); wg.series.forEach((s) => { const m = new Map(); wg.xs.forEach((t, i) => m.set(t, s.values[i])); gmap.set(s.node, m); });
    const series = [];
    wm.series.forEach((s) => {
      series.push(s);
      const gm = gmap.get(s.node);
      if (gm) series.push({ label: s.label + ' gust', color: s.color, dash: [3, 4], width: 1.2, values: wm.xs.map((t) => (gm.has(t) ? gm.get(t) : (wm.res === 'raw' ? undefined : null))) });
    });
    lineChart(b2, { xs: wm.xs, series, height: 250, unit: 'm/s', decimals: 2, yMin: 0, bands: [{ lo: C.LIMITS.wind.target, hi: C.LIMITS.wind.good, color: 'rgba(46,158,91,0.14)' }] });
  } else empty(b2, 'No airflow readings yet (the Rev P needs its 12 V supply and its zero-wind value).');

  // ---- CO2 vs airflow ----
  const b3 = card(g, { title: 'CO₂ against airflow', sub: 'one dot per node-hour · more air should mean less CO₂',
    csv: () => ({ header: ['node', 'hour_utc', 'wind_mean_ms', 'co2_mean_ppm', 'thi_mean'], rows: hourly.filter((b) => b.v.wind.n && b.v.co2.n).map((b) => [b.node, C.isoUtc(b.hour), +b.v.wind.mean.toFixed(3), Math.round(b.v.co2.mean), b.v.thi.n ? +b.v.thi.mean.toFixed(1) : '']) }) });
  scatter(b3, { height: 260, xLabel: 'mean airflow (m/s)', yLabel: 'mean CO₂ (ppm)',
    series: vents.map((n) => { const bs = hourly.filter((b) => b.node === n.node && b.v.wind.n && b.v.co2.n); return { label: nodeName(ctx, n.node), color: nodeColor(ctx, n.node), xs: bs.map((b) => b.v.wind.mean), ys: bs.map((b) => b.v.co2.mean) }; }),
    hlines: [{ y: C.LIMITS.co2.limit, color: '#c62828', label: '3,000 ppm' }], vlines: [{ x: C.LIMITS.wind.target, color: '#2e9e5b', label: '1.8 m/s' }] });

  // ---- average day: CO2 and airflow ----
  const pc = colorProfile(ctx, profile(hourly, vents, 'co2'));
  const b4 = card(g, { title: 'The average day: CO₂ and airflow', sub: 'mean of each farm hour · solid = CO₂ (left axis, ppm) · dashed = airflow (right axis, m/s)',
    csv: () => { const pw = profile(hourly, vents, 'wind'); return { header: ['farm_hour'].concat(pc.series.map((s) => s.label + ' co2_ppm'), pw.series.map((s) => 'node ' + s.node + ' wind_ms')), rows: pc.xs.map((h, i) => [h].concat(pc.series.map((s) => (s.values[i] === null ? '' : Math.round(s.values[i]))), pw.series.map((s) => (s.values[i] === null ? '' : +s.values[i].toFixed(3))))) }; } });
  if (pc.series.length) {
    const pw = colorProfile(ctx, profile(hourly, vents, 'wind'));
    const series = pc.series.map((s) => Object.assign(s, { label: s.label + ' CO₂', points: true }))
      .concat(pw.series.map((s) => ({ label: s.label + ' airflow', color: s.color, dash: [6, 4], scale: 'y2', unit: 'm/s', decimals: 2, values: s.values })));
    lineChart(b4, { xs: pc.xs, xTime: false, xIncrs: [1, 2, 3, 4, 6], xFmt: (v) => String(v).padStart(2, '0') + ':00', series, height: 240, unit: 'ppm', decimals: 0, yMin: 0, y2Min: 0 });
  } else empty(b4);

  // ---- daily hours above 3,000 ----
  const dd = ctx.store.dailyCurrent(C.farmDate(dailyFrom(ctx)), ctx.now).filter((d) => ventSet.has(d.node));
  const dates = Array.from(new Set(dd.map((d) => d.farm_date))).filter((d) => d < C.farmDate(ctx.now)).sort();
  const b5 = card(g, { title: 'Hours per day above 3,000 ppm', sub: 'per ventilation node · complete days' + dailyNote(ctx), csv: () => ({ header: ['farm_date'].concat(vents.map((n) => nodeName(ctx, n.node))), rows: dates.map((dt) => [dt].concat(vents.map((n) => { const r = dd.find((d) => d.farm_date === dt && d.node === n.node); return r ? r.h_co2_over : ''; }))) }) });
  if (dates.length) barChart(b5, { labels: dates.map(fmtShortDate), stacked: false, unit: 'h', height: 220, stacks: vents.map((n) => ({ label: nodeName(ctx, n.node), color: nodeColor(ctx, n.node), values: dates.map((dt) => { const r = dd.find((d) => d.farm_date === dt && d.node === n.node); return r ? r.h_co2_over || 0 : null; }) })) });
  else empty(b5);
}
