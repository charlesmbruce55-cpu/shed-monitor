// QUALITY CONTROL: control charts, capability against the welfare limits, Pareto, correlation.
import * as C from '../core.js';
import { lineChart, fmt, fmtShortDate, esc } from '../charts.js';
import { card, grid, winFrom, selectedNodes, nodeName, nodeColor, empty, inShed } from './common.js';

const VARS = {
  temp_mean: { label: 'Daily mean temperature', unit: '°C', hourly: 'temp', lsl: C.LIMITS.temp.lsl, usl: C.LIMITS.temp.usl, spec: 'comfort 18–24 °C (ISA Brown guide; Hendrix critical temp 18 °C)' },
  temp_max: { label: 'Daily maximum temperature', unit: '°C', hourly: 'temp', lsl: C.LIMITS.temp.lsl, usl: C.LIMITS.temp.usl, spec: 'comfort 18–24 °C (ISA Brown guide; Hendrix critical temp 18 °C)' },
  thi_max: { label: 'Daily maximum THI', unit: 'THI', hourly: 'thi', lsl: null, usl: C.LIMITS.thi.alert, spec: 'upper limit THI 70 (comfort band)' },
  thi_mean: { label: 'Daily mean THI', unit: 'THI', hourly: 'thi', lsl: null, usl: C.LIMITS.thi.alert, spec: 'upper limit THI 70 (comfort band)' },
  heat_load_dh: { label: 'Daily heat load', unit: 'THI-h', hourly: 'thi', lsl: null, usl: C.LIMITS.thi.alert, spec: 'upper limit THI 70 (comfort band)' },
  co2_mean: { label: 'Daily mean CO₂', unit: 'ppm', hourly: 'co2', lsl: null, usl: C.LIMITS.co2.isa, spec: 'upper limit 2,500 ppm (ISA Brown guide; Red Tractor/EU legal-style limit 3,000)', vent: true },
  wind_mean: { label: 'Daily mean airflow', unit: 'm/s', hourly: 'wind', lsl: C.LIMITS.wind.target, usl: null, spec: 'lower limit 1.8 m/s in hot hours (Hy-Line)', vent: true, hotOnly: true }
};
let varKey = 'thi_max', nodeSel = null, paretoBy = 'node';

export function render(root, ctx) {
  const from = winFrom(ctx);
  const nodes = selectedNodes(ctx, inShed);             // QC is about the shed, so an outside node is left out
  if (!nodes.length) { empty(root); return; }
  const V = VARS[varKey];
  const pool = V.vent ? nodes.filter((n) => n.type === 'vent') : nodes;
  if (!pool.length) { varKey = 'thi_max'; return render(root, ctx); }
  if (!pool.some((n) => n.node === nodeSel)) nodeSel = pool[0].node;

  const bar = document.createElement('div'); bar.className = 'row';
  bar.innerHTML = `<label>Measure <select id="qv">${Object.keys(VARS).map((k) => `<option value="${k}" ${k === varKey ? 'selected' : ''}>${VARS[k].label}</option>`).join('')}</select></label>
    <label>Node <select id="qn">${pool.map((n) => `<option value="${n.node}" ${n.node === nodeSel ? 'selected' : ''}>${esc(nodeName(ctx, n.node))}</option>`).join('')}</select></label>
    <span class="muted" style="font-size:12.5px">Spec: ${esc(V.spec)}</span>`;
  root.appendChild(bar);
  bar.querySelector('#qv').addEventListener('change', (e) => { varKey = e.target.value; ctx.rerender(); });
  bar.querySelector('#qn').addEventListener('change', (e) => { nodeSel = +e.target.value; ctx.rerender(); });

  const g = grid(root);
  // ---- I-MR chart on daily values ----
  const daily = ctx.store.dailyCurrent(C.farmDate(from), ctx.now).filter((d) => d.node === nodeSel);
  const today = C.farmDate(ctx.now);
  const pts = daily.filter((d) => d.farm_date < today && d[varKey] !== null && (d.completeness_pct === null || d.completeness_pct >= 50)).sort((a, b) => (a.farm_date < b.farm_date ? -1 : 1));
  const vals = pts.map((d) => d[varKey]);
  const imr = C.imrChart(vals);
  const xs = pts.map((d) => C.farmDayStartMs(d.farm_date) + 12 * C.HOUR_MS);
  const b1 = card(g, { title: `Control chart (individuals): ${V.label}`, sub: `${nodeName(ctx, nodeSel)} · complete days only (≥ 50 % of readings; today excluded) · red dots = out-of-control signals`, wide: true,
    csv: () => ({ header: ['farm_date', varKey, 'moving_range', 'CL', 'UCL', 'LCL', 'signal'], rows: pts.map((d, i) => [d.farm_date, vals[i], i ? +Math.abs(vals[i] - vals[i - 1]).toFixed(4) : '', imr ? +imr.cl.toFixed(4) : '', imr ? +imr.ucl.toFixed(4) : '', imr ? +imr.lcl.toFixed(4) : '', imr ? imr.signals.filter((s) => s.i === i).map((s) => 'rule ' + s.rule).join(' ') : '']) }) });
  if (imr) {
    const sig = new Set(imr.signals.map((s) => s.i));
    lineChart(b1, { xs, xDays: true, height: 260, unit: V.unit, decimals: varKey.startsWith('co2') ? 0 : 2,
      series: [{ label: V.label, color: nodeColor(ctx, nodeSel), values: vals, points: true, pointSize: 6 },
               { label: 'signal', color: '#c62828', values: vals.map((v, i) => (sig.has(i) ? v : null)), points: true, pointSize: 10, width: 0 }],
      hlines: [{ y: imr.cl, color: '#333', label: 'CL ' + fmt(imr.cl, 2), dash: false }, { y: imr.ucl, color: '#c62828', label: 'UCL ' + fmt(imr.ucl, 2), keepInView: true }, { y: imr.lcl, color: '#c62828', label: 'LCL ' + fmt(imr.lcl, 2), keepInView: true }] });
    b1.insertAdjacentHTML('beforeend', `<p class="note">${imr.signals.length ? `<b>${imr.signals.length} signal${imr.signals.length > 1 ? 's' : ''}</b>: ${imr.signals.map((s) => `${fmtShortDate(pts[s.i].farm_date)} (rule ${s.rule}${s.rule === 1 ? ': beyond 3σ' : ': 9 days on one side'})`).join(', ')}.` : 'No out-of-control signals: day-to-day variation looks like common-cause noise.'} σ̂ = MR̄/1.128 = ${fmt(imr.sigma, 3)} ${V.unit}.</p>`);
    const mrv = vals.map((v, i) => (i ? Math.abs(v - vals[i - 1]) : null));
    const b1b = card(g, { title: 'Moving-range chart', sub: 'day-to-day change · UCL = 3.267 × MR̄', wide: true });
    lineChart(b1b, { xs, xDays: true, height: 170, unit: V.unit, decimals: 2, yMin: 0, series: [{ label: 'moving range', color: '#555', values: mrv, points: true }],
      hlines: [{ y: imr.mrBar, color: '#333', label: 'MR̄ ' + fmt(imr.mrBar, 2), dash: false }, { y: imr.mrUcl, color: '#c62828', label: 'UCL ' + fmt(imr.mrUcl, 2), keepInView: true }] });
  } else empty(b1, 'Needs at least 3 complete days for this node.');

  // ---- capability on hourly means ----
  const hourly = ctx.store.hourlySince(from).filter((b) => b.node === nodeSel);
  const hv = hourly.filter((b) => b.v[V.hourly].n && (!V.hotOnly || (b.v.thi.n && b.v.thi.mean >= C.LIMITS.thi.alert))).map((b) => b.v[V.hourly].mean);
  const cap = C.capability(hv, V.lsl, V.usl);
  const b2 = card(g, { title: 'Process performance against the welfare limit', sub: `${nodeName(ctx, nodeSel)} · hourly means of ${V.hourly}${V.hotOnly ? ' (hot hours only, THI ≥ 70)' : ''} · ${V.spec}`,
    csv: () => ({ header: ['value'], rows: hv.map((v) => [+v.toFixed(4)]) }) });
  if (cap) {
    const pk = cap.ppk;
    const verdict = pk === null ? '' : pk >= 1.33 ? 'comfortably inside the limit' : pk >= 1 ? 'just inside the limit' : pk >= 0 ? 'regularly outside the limit' : 'centred outside the limit';
    b2.innerHTML = `<div class="kpis" style="margin-bottom:8px">
      <div class="kpi ${pk >= 1.33 ? 'good' : pk >= 1 ? 'warn' : 'bad'}"><div class="k-label">Ppk</div><div class="k-val">${fmt(pk, 2)}</div><div class="k-note">${verdict}</div></div>
      <div class="kpi"><div class="k-label">Outside the limit</div><div class="k-val">${fmt(cap.pctOut, 1)}<small>% of hours</small></div></div>
      <div class="kpi"><div class="k-label">Mean ± SD</div><div class="k-val">${fmt(cap.mean, V.unit === 'ppm' ? 0 : 1)}<small>± ${fmt(cap.sd, V.unit === 'ppm' ? 0 : 2)} ${V.unit}</small></div><div class="k-note">n = ${cap.n} hours${cap.pp !== null ? ` · Pp = ${fmt(cap.pp, 2)}` : ''}</div></div></div><div class="hist"></div>`;
    histogram(b2.querySelector('.hist'), hv, V, nodeColor(ctx, nodeSel));
  } else empty(b2, 'Not enough hourly data yet.');

  // ---- Pareto of heat breaches ----
  const hb = ctx.store.hourlySince(from).filter((b) => ctx.state.nodes.has(b.node));
  const b3 = card(g, { title: 'Pareto: where and when the shed breaches comfort', sub: 'hours with THI ≥ 70 (alert or worse), largest first, with the cumulative share', png: false,
    csv: () => { const p = pareto(ctx, hb); return { header: ['group', 'hours', 'cumulative_pct'], rows: p.map((r) => [r.label, +r.hours.toFixed(2), +r.cum.toFixed(1)]) }; } });
  const drawPareto = () => {
    const p = pareto(ctx, hb);
    const max = p.length ? p[0].hours : 1;
    const btns = [['node', 'by node'], ['hour', 'by hour of day'], ['date', 'by day']].map(([k, l]) => `<button data-p="${k}" aria-pressed="${k === paretoBy}">${l}</button>`).join('');
    b3.innerHTML = `<div class="row"><div class="seg">${btns}</div></div>` + (p.length ? '<div class="pareto">' + p.slice(0, 16).map((r) => `<div class="prow"><span>${esc(r.label)}</span><div class="pbar" style="width:${(100 * r.hours / max).toFixed(1)}%"></div><span class="pcum">${r.hours.toFixed(1)} h · ${r.cum.toFixed(0)}%</span></div>`).join('') + '</div>' : '<p class="empty">No hours above THI 70 in this window.</p>');
    b3.querySelector('.seg').addEventListener('click', (e) => { const k = e.target.dataset.p; if (k) { paretoBy = k; drawPareto(); } });
  };
  drawPareto();

  // ---- correlation matrix ----
  const keys = [['temp', 'Temp'], ['rh', 'RH'], ['thi', 'THI'], ['lux', 'Light'], ['co2', 'CO₂'], ['wind', 'Airflow'], ['hpa', 'Pressure']];
  const b4 = card(g, { title: 'Correlation between measurements', sub: 'Pearson r on hourly means, selected nodes pooled · +1 move together, −1 opposite', png: false,
    csv: () => ({ header: ['var'].concat(keys.map((k) => k[0])), rows: keys.map(([a]) => [a].concat(keys.map(([b]) => { const r = corr(hb, a, b); return r.r === null ? '' : +r.r.toFixed(3); }))) }) });
  let h = `<div class="tablewrap"><div class="corr" style="grid-template-columns: 70px repeat(${keys.length}, minmax(52px, 1fr)); min-width: 480px"><div></div>` + keys.map((k) => `<div class="h">${k[1]}</div>`).join('');
  keys.forEach(([a, la]) => {
    h += `<div class="h" style="text-align:right">${la}</div>`;
    keys.forEach(([b]) => { const r = corr(hb, a, b); const bg = r.r === null ? '#f3f3f3' : r.r >= 0 ? `rgba(198,40,40,${Math.abs(r.r) * 0.75})` : `rgba(33,102,172,${Math.abs(r.r) * 0.75})`; h += `<div class="c" style="background:${bg};color:${r.r !== null && Math.abs(r.r) > 0.6 ? '#fff' : '#222'}" title="n = ${r.n}">${r.r === null ? '' : r.r.toFixed(2)}</div>`; });
  });
  b4.innerHTML = h + '</div></div>';

  root.insertAdjacentHTML('beforeend', `<p class="note" style="font-size:12.5px;color:var(--muted)">Method: control limits use the individuals/moving-range method (Montgomery): σ̂ = MR̄/d₂ with d₂ = 1.128; signals are rule 1 (a point beyond 3σ̂) and rule 2 (9 points in a row on one side of the centre line). Capability is reported as <b>Pp/Ppk</b> (overall standard deviation of hourly means, no rational subgroups) rather than Cp/Cpk; treat the welfare limits as indicative specification limits.</p>`);
}

function pareto(ctx, hb) {
  const acc = new Map();
  hb.forEach((b) => {
    const h = (b.c.alert + b.c.danger + b.c.emergency) * C.nodeInterval(ctx.store.nodeList(), b.node) / 60;
    if (!h) return;
    const k = paretoBy === 'node' ? nodeName(ctx, b.node) : paretoBy === 'hour' ? String(C.farmHour(b.hour)).padStart(2, '0') + ':00' : fmtShortDate(C.farmDate(b.hour));
    acc.set(k, (acc.get(k) || 0) + h);
  });
  const rows = Array.from(acc.entries()).map(([label, hours]) => ({ label, hours })).sort((a, b) => b.hours - a.hours);
  const tot = rows.reduce((s, r) => s + r.hours, 0); let run = 0;
  rows.forEach((r) => { run += r.hours; r.cum = 100 * run / tot; });
  return rows;
}
function corr(hb, a, b) {
  const xs = [], ys = [];
  hb.forEach((bk) => { if (bk.v[a].n && bk.v[b].n) { xs.push(bk.v[a].mean); ys.push(bk.v[b].mean); } });
  return C.pearson(xs, ys);
}
function histogram(el, vals, V, color) {
  const W = Math.max(300, el.clientWidth || 560), H = 190, m = { l: 40, r: 10, t: 10, b: 32 };
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (V.lsl !== null) lo = Math.min(lo, V.lsl); if (V.usl !== null) hi = Math.max(hi, V.usl);
  const pad = (hi - lo) * 0.05 || 1; lo -= pad; hi += pad;
  const nb = Math.min(30, Math.max(8, Math.round(Math.sqrt(vals.length))));
  const bw = (hi - lo) / nb, counts = new Array(nb).fill(0);
  vals.forEach((v) => { counts[Math.min(nb - 1, Math.floor((v - lo) / bw))]++; });
  const cmax = Math.max(...counts), px = (x) => m.l + (x - lo) / (hi - lo) * (W - m.l - m.r), py = (c) => H - m.b - c / cmax * (H - m.t - m.b);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="system-ui, sans-serif" font-size="11"><rect width="${W}" height="${H}" fill="white"/>`;
  counts.forEach((c, i) => { s += `<rect x="${px(lo + i * bw) + 0.5}" y="${py(c)}" width="${Math.max(1, px(lo + (i + 1) * bw) - px(lo + i * bw) - 1)}" height="${H - m.b - py(c)}" fill="${color}" opacity="0.75"><title>${(lo + i * bw).toFixed(1)}–${(lo + (i + 1) * bw).toFixed(1)}: ${c} h</title></rect>`; });
  [[V.lsl, 'LSL'], [V.usl, 'USL']].forEach(([x, l]) => { if (x === null) return; s += `<line x1="${px(x)}" x2="${px(x)}" y1="${m.t}" y2="${H - m.b}" stroke="#c62828" stroke-width="2" stroke-dasharray="6 4"/><text x="${px(x) + 4}" y="${m.t + 12}" fill="#c62828">${l} ${x}</text>`; });
  for (let i = 0; i <= 5; i++) { const x = lo + (hi - lo) * i / 5; s += `<text x="${px(x)}" y="${H - m.b + 16}" text-anchor="middle" fill="#666">${Math.abs(x) >= 1000 ? Math.round(x).toLocaleString() : x.toFixed(1)}</text>`; }
  s += `<line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="#999"/><text x="${W - m.r}" y="${H - 4}" text-anchor="end" fill="#666">${V.unit} (hourly mean)</text><text x="4" y="${m.t + 8}" fill="#666">hours</text></svg>`;
  el.innerHTML = s;
}
