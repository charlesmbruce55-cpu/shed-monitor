// HEAT STRESS: when and where does the shed get dangerous?
import * as C from '../core.js';
import { lineChart, barChart, BAND_COLORS, BAND_FILL, fmt, fmtShortDate } from '../charts.js';
import { card, grid, kpis, timeSeries, seriesCsv, winFrom, dailyFrom, dailyNote, selectedNodes, nodeName, nodeColor, empty, RES_LABEL, farmIso, ZONES, zoneKey, inShed } from './common.js';

export const THI_BANDS = [
  { lo: null, hi: C.LIMITS.thi.alert, color: BAND_FILL.comfort },
  { lo: C.LIMITS.thi.alert, hi: C.LIMITS.thi.danger, color: BAND_FILL.alert },
  { lo: C.LIMITS.thi.danger, hi: C.LIMITS.thi.emergency, color: BAND_FILL.danger },
  { lo: C.LIMITS.thi.emergency, hi: null, color: BAND_FILL.emergency }
];

export function render(root, ctx) {
  const from = winFrom(ctx), fromDate = C.farmDate(from);
  const nodes = selectedNodes(ctx);
  const daily = ctx.store.dailyCurrent(fromDate, ctx.now).filter((d) => ctx.state.nodes.has(d.node));
  const dailyWide = ctx.store.dailyCurrent(C.farmDate(dailyFrom(ctx)), ctx.now).filter((d) => ctx.state.nodes.has(d.node));
  const hourly = ctx.store.hourlySince(from).filter((b) => ctx.state.nodes.has(b.node));
  // headline numbers: nodes inside the shed only (an outside node would skew them)
  const shedSet = new Set(selectedNodes(ctx, inShed).map((n) => n.node));
  const hourlyIn = hourly.filter((b) => shedSet.has(b.node)), dailyIn = daily.filter((d) => shedSet.has(d.node));

  // ---- headline numbers for the window ----
  let tot = 0, dang = 0, emerg = 0, load = 0, maxThi = null, maxAt = null;
  hourlyIn.forEach((b) => { tot += b.c.rows; dang += b.c.danger + b.c.emergency; emerg += b.c.emergency; if (b.v.thi.n && (maxThi === null || b.v.thi.max > maxThi)) { maxThi = b.v.thi.max; maxAt = b; } });
  dailyIn.forEach((d) => { load += d.heat_load_dh || 0; });
  const days = Math.max(1, new Set(dailyIn.map((d) => d.farm_date)).size);
  kpis(root, [
    { label: 'Time in danger or worse', value: tot ? fmt(100 * dang / tot, 1) : '—', unit: '%', cls: dang / Math.max(1, tot) > 0.1 ? 'bad' : dang ? 'warn' : 'good', note: 'share of readings, selected nodes inside the shed' },
    { label: 'Time in emergency', value: tot ? fmt(100 * emerg / tot, 1) : '—', unit: '%', cls: emerg ? 'bad' : 'good' },
    { label: 'Hottest THI', value: fmt(maxThi), unit: maxThi !== null ? C.bandOf(maxThi) : '', note: maxAt ? `${nodeName(ctx, maxAt.node)}, ${farmIso(maxAt.hour)}` : '' },
    { label: 'Heat load per node-day', value: fmt(load / Math.max(1, dailyIn.length), 1), unit: 'THI-h', note: `degree-hours above THI 70 · ${days} day${days > 1 ? 's' : ''}` }
  ]);

  const g = grid(root);
  // ---- THI over time ----
  const ts = timeSeries(ctx, { field: 'thi', stat: 'mean', dailyCol: 'thi_max' });
  const b1 = card(g, { title: 'Heat-stress index (THI)', sub: `${RES_LABEL[ts.res]}${ts.res === 'daily' ? ' (daily maximum)' : ''} · bands: comfort <70, alert 70–75, danger 76–81, emergency >81`, wide: true, csv: seriesCsv(ts, 'THI') });
  if (ts.series.length) lineChart(b1, { xs: ts.xs, xDays: ts.res === 'daily', series: ts.series, bands: THI_BANDS, height: 280, unit: 'THI', hlines: [{ y: 70, color: '#b08900', label: 'alert 70' }] }); else empty(b1);

  // ---- hours in each band per day ----
  const today = C.farmDate(ctx.now);
  const dates = Array.from(new Set(dailyWide.map((d) => d.farm_date))).filter((d) => d < today).sort();
  const b2 = card(g, { title: 'Hours per day in each heat band', sub: 'average over the selected nodes · complete days (today is on the Now page)' + dailyNote(ctx), csv: () => ({ header: ['farm_date', 'comfort_h', 'alert_h', 'danger_h', 'emergency_h'], rows: dates.map((dt) => { const rs = dailyWide.filter((d) => d.farm_date === dt); const a = (k) => rs.reduce((s, d) => s + (d[k] || 0), 0) / Math.max(1, rs.length); return [dt, a('h_comfort'), a('h_alert'), a('h_danger'), a('h_emergency')].map((v, i) => (i ? +v.toFixed(2) : v)); }) }) });
  if (dates.length) {
    const avg = (dt, k) => { const rs = dailyWide.filter((d) => d.farm_date === dt); return rs.reduce((s, d) => s + (d[k] || 0), 0) / Math.max(1, rs.length); };
    barChart(b2, { labels: dates.map(fmtShortDate), stacked: true, unit: 'h', height: 230,
      stacks: [['comfort', 'h_comfort'], ['alert', 'h_alert'], ['danger', 'h_danger'], ['emergency', 'h_emergency']].map(([b, k]) => ({ label: b, color: BAND_COLORS[b], values: dates.map((dt) => avg(dt, k)) })) });
  } else empty(b2);

  // ---- daily maximum THI per node ----
  const ds = timeSeries(ctx, { field: 'thi', dailyCol: 'thi_max', res: 'daily' });
  const b3 = card(g, { title: 'Daily maximum THI', sub: 'one point per node per farm day' + dailyNote(ctx), csv: seriesCsv(ds, 'THI') });
  if (ds.series.length) lineChart(b3, { xs: ds.xs, xDays: true, series: ds.series.map((s) => Object.assign(s, { points: true })), bands: THI_BANDS, height: 230, unit: 'THI' }); else empty(b3);

  // ---- heat load ----
  const hl = timeSeries(ctx, { field: 'thi', dailyCol: 'heat_load_dh', res: 'daily' });
  const b4 = card(g, { title: 'Heat load (degree-hours above THI 70)', sub: 'how much and how long the shed sat above the comfort limit each day' + dailyNote(ctx), csv: seriesCsv(hl, 'THI-h') });
  if (hl.series.length) barChart(b4, { labels: hl.xs.map((t) => fmtShortDate(C.farmDate(t))), stacked: false, unit: 'THI-h', height: 230, stacks: hl.series.map((s) => ({ label: s.label, color: s.color, values: s.values })) }); else empty(b4);

  // ---- average day ----
  const prof = colorProfile(ctx, profile(hourly, nodes, 'thi'));
  const b5 = card(g, { title: 'The average day (THI by hour)', sub: 'mean of each farm hour across the window · when does it get dangerous?', csv: () => ({ header: ['farm_hour'].concat(prof.series.map((s) => s.label)), rows: prof.xs.map((h, i) => [h].concat(prof.series.map((s) => (s.values[i] === null ? '' : +s.values[i].toFixed(2))))) }) });
  if (prof.series.length) lineChart(b5, { xs: prof.xs, xTime: false, xIncrs: [1, 2, 3, 4, 6], xFmt: (v) => String(v).padStart(2, '0') + ':00', series: prof.series.map((s) => Object.assign(s, { points: true })), bands: THI_BANDS, height: 230, unit: 'THI' }); else empty(b5);

  // ---- temperature, humidity, light ----
  [['temp', 'Temperature', '°C', 'temp_max', []],
   ['rh', 'Relative humidity', '%', 'rh_mean', []],
   ['lux', 'Light', 'lux', 'lux_max', [{ y: C.LIMITS.lux.target, color: '#0b6e5a', label: '40 lux (ISA, open-sided)' }]]].forEach(([f, title, unit, dcol, hl2]) => {
    const t2 = timeSeries(ctx, { field: f, stat: 'mean', dailyCol: dcol });
    const b = card(g, { title, sub: RES_LABEL[t2.res] + (t2.res === 'daily' ? ` (${dcol.replace('_', ' ')})` : ''), csv: seriesCsv(t2, unit), note: ZONES[f] ? zoneKey(f) : '' });
    if (t2.series.length) lineChart(b, { xs: t2.xs, series: t2.series, height: 220, unit, decimals: f === 'lux' ? 0 : 1, hlines: hl2, bands: ZONES[f] }); else empty(b);
  });
}

// mean of a variable for each farm hour (0-23), per node
export function profile(hourly, nodes, field, stat) {
  const xs = Array.from({ length: 24 }, (_, i) => i);
  const series = nodes.map((n) => {
    const acc = xs.map(() => ({ s: 0, n: 0 }));
    hourly.forEach((b) => { if (b.node !== n.node) return; const v = b.v[field]; if (!v || !v.n) return; const val = v[stat || 'mean']; if (val === null) return; const h = C.farmHour(b.hour); acc[h].s += val; acc[h].n++; });
    return { label: n.name || 'Node ' + n.node, color: null, node: n.node, values: acc.map((a) => (a.n ? a.s / a.n : null)) };
  }).filter((s) => s.values.some((v) => v !== null));
  return { xs, series };
}
export function colorProfile(ctx, prof) { prof.series.forEach((s) => { s.color = nodeColor(ctx, s.node); s.label = nodeName(ctx, s.node); }); return prof; }
