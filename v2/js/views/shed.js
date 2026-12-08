// ACROSS THE SHED: where are the hot spots, and how even is the shed?
import * as C from '../core.js';
import { lineChart, fmt, scaleColor, textOn, esc } from '../charts.js';
import { card, grid, winFrom, selectedNodes, nodeName, nodeColor, empty, downloadCsv, inShed } from './common.js';
import { drawMap } from './now.js';

let hmMetric = 'thi', mapMetric = 'thi', sortKey = 'pctDanger', sortDir = -1;
const HM = { thi: ['THI', 60, 85, 1], temp: ['°C', 15, 35, 1], rh: ['%', 20, 95, 0], co2: ['ppm', 400, 3000, 0] };

export function render(root, ctx) {
  const from = winFrom(ctx);
  const nodes = selectedNodes(ctx, inShed);              // an outside node is not part of the shed comparison…
  const allNodes = selectedNodes(ctx);                    // …but it still shows on the map
  const inSet = new Set(nodes.map((n) => n.node));
  const hourlyAll = ctx.store.hourlySince(from).filter((b) => ctx.state.nodes.has(b.node));
  const hourly = hourlyAll.filter((b) => inSet.has(b.node));
  const g = grid(root);

  // ---- ranking table ----
  const statsAll = allNodes.map((n) => {
    const bs = hourlyAll.filter((b) => b.node === n.node);
    const sum = (f) => bs.reduce((s, b) => s + f(b), 0);
    const rows = sum((b) => b.c.rows);
    const wmean = (k) => { const nn = sum((b) => b.v[k].n); return nn ? sum((b) => b.v[k].mean * b.v[k].n) / nn : null; };
    const mx = (k) => bs.reduce((m, b) => (b.v[k].n && (m === null || b.v[k].max > m) ? b.v[k].max : m), null);
    const days = new Set(bs.map((b) => C.farmDate(b.hour))).size || 1;
    const iv = C.nodeInterval(ctx.store.nodeList(), n.node) / 60;
    return { node: n.node, name: nodeName(ctx, n.node), position: n.position || '', rows,
      thiMean: wmean('thi'), thiMax: mx('thi'), tempMean: wmean('temp'), tempMax: mx('temp'),
      pctAlert: rows ? 100 * sum((b) => b.c.alert + b.c.danger + b.c.emergency) / rows : null,
      pctDanger: rows ? 100 * sum((b) => b.c.danger + b.c.emergency) / rows : null,
      loadPerDay: sum((b) => b.c.thiExcess) * iv / days, co2Mean: wmean('co2'), windMean: wmean('wind') };
  });
  const stats = statsAll.filter((s) => inSet.has(s.node));
  const cols = [['name', 'Node', null], ['position', 'Position', null], ['thiMean', 'Mean THI', 1], ['thiMax', 'Max THI', 1], ['pctAlert', '% alert+', 1], ['pctDanger', '% danger+', 1],
    ['loadPerDay', 'Heat load / day', 1], ['tempMean', 'Mean °C', 1], ['tempMax', 'Max °C', 1], ['co2Mean', 'Mean CO₂', 0], ['windMean', 'Mean m/s', 2]];
  const tb = card(g, { title: 'Positions ranked', sub: 'worst first by the column you click · Pareto-style view of where the shed fails', wide: true, png: false,
    csv: () => ({ header: cols.map((c) => c[0]), rows: stats.map((s) => cols.map((c) => (s[c[0]] === null ? '' : c[2] === null ? s[c[0]] : +(+s[c[0]]).toFixed(c[2])))) }) });
  const drawTable = () => {
    const rs = stats.slice().sort((a, b) => { const x = a[sortKey], y = b[sortKey]; if (x === null) return 1; if (y === null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * sortDir; });
    tb.innerHTML = `<div class="tablewrap"><table class="t"><thead><tr>${cols.map((c) => `<th class="sort" data-k="${c[0]}">${c[1]}${c[0] === sortKey ? (sortDir < 0 ? ' ▼' : ' ▲') : ''}</th>`).join('')}</tr></thead><tbody>${
      rs.map((s) => `<tr>${cols.map((c) => { const v = s[c[0]]; if (c[0] === 'name') return `<td><span style="color:${nodeColor(ctx, s.node)}">●</span> ${esc(v)}</td>`; if (c[2] === null) return `<td class="left">${esc(v)}</td>`; return `<td>${v === null ? '—' : (c[0] === 'co2Mean' ? Math.round(v).toLocaleString() : fmt(v, c[2]))}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
    tb.querySelector('thead').addEventListener('click', (e) => { const k = e.target.dataset.k; if (!k) return; if (k === sortKey) sortDir = -sortDir; else { sortKey = k; sortDir = -1; } drawTable(); });
  };
  drawTable();

  // ---- map of window averages ----
  const mb = card(g, { title: 'Shed map: window averages', sub: 'mean over the selected window' });
  const avgMap = (m) => { const o = {}; statsAll.forEach((s) => { o[s.node] = m === 'thi' ? s.thiMean : m === 'temp' ? s.tempMean : m === 'co2' ? s.co2Mean : null; }); if (m === 'rh') allNodes.forEach((n) => { const bs = hourlyAll.filter((b) => b.node === n.node && b.v.rh.n); const nn = bs.reduce((a, b) => a + b.v.rh.n, 0); o[n.node] = nn ? bs.reduce((a, b) => a + b.v.rh.mean * b.v.rh.n, 0) / nn : null; }); return o; };
  const redrawMap = () => drawMap(mb, ctx, avgMap(mapMetric), { metric: mapMetric, onMetric: (k) => { mapMetric = k; redrawMap(); } });
  redrawMap();

  // ---- node-to-node spread ----
  const byHour = new Map();
  hourly.forEach((b) => { if (!b.v.temp.n) return; const a = byHour.get(b.hour) || []; a.push(b.v.temp.mean); byHour.set(b.hour, a); });
  const hrs = Array.from(byHour.keys()).sort((a, b) => a - b).filter((h) => byHour.get(h).length >= 2);
  const sb = card(g, { title: 'How even is the shed?', sub: 'difference between the hottest and coolest node each hour (°C) · bigger = hot spots',
    csv: () => ({ header: ['hour_utc', 'spread_c', 'nodes'], rows: hrs.map((h) => { const a = byHour.get(h); return [C.isoUtc(h), +(Math.max(...a) - Math.min(...a)).toFixed(2), a.length]; }) }) });
  if (hrs.length) lineChart(sb, { xs: hrs, series: [{ label: 'spread', color: '#7a5195', values: hrs.map((h) => { const a = byHour.get(h); return Math.max(...a) - Math.min(...a); }), fill: 'rgba(122,81,149,0.12)' }], height: 220, unit: '°C', decimals: 1, yMin: 0 });
  else empty(sb, 'Needs at least two nodes with readings in the same hours.');

  // ---- hottest node share ----
  const hotCount = new Map(nodes.map((n) => [n.node, 0])); let hotTotal = 0;
  const perHour = new Map();
  hourly.forEach((b) => { if (!b.v.temp.n) return; const a = perHour.get(b.hour) || []; a.push(b); perHour.set(b.hour, a); });
  perHour.forEach((a) => { if (a.length < 2) return; const top = a.reduce((m, b) => (b.v.temp.mean > m.v.temp.mean ? b : m)); hotCount.set(top.node, (hotCount.get(top.node) || 0) + 1); hotTotal++; });
  const hb = card(g, { title: 'Which node is hottest most often?', sub: 'share of hours each node had the highest temperature', png: false });
  hb.innerHTML = hotTotal ? '<div class="pareto">' + Array.from(hotCount.entries()).sort((a, b) => b[1] - a[1]).map(([n, c]) => `<div class="prow"><span>${esc(nodeName(ctx, n))}</span><div class="pbar" style="width:${(100 * c / hotTotal).toFixed(1)}%;background:${nodeColor(ctx, n)}"></div><span class="pcum">${(100 * c / hotTotal).toFixed(0)} %</span></div>`).join('') + '</div>' : '<p class="empty">Not enough overlapping data yet.</p>';

  // ---- heatmap node x hour ----
  const hm = card(g, { title: 'Node × hour of day', sub: 'mean over the window for each farm hour · find the hot hours at each position', wide: true, png: false,
    csv: () => { const t = heat(nodes, hourly, hmMetric); return { header: ['node'].concat(t.hours.map((h) => 'h' + h)), rows: t.rows.map((r) => [r.node].concat(r.vals.map((v) => (v === null ? '' : +v.toFixed(2))))) }; } });
  const drawHm = () => {
    const [unit, lo, hi, dec] = HM[hmMetric];
    const t = heat(nodes, hourly, hmMetric);
    const btns = Object.keys(HM).map((k) => `<button data-m="${k}" aria-pressed="${k === hmMetric}">${k === 'thi' ? 'THI' : k === 'temp' ? 'Temp' : k === 'rh' ? 'Humidity' : 'CO₂'}</button>`).join('');
    let h = `<div class="row"><div class="seg">${btns}</div></div><div class="tablewrap"><div class="hm" style="grid-template-columns: 90px repeat(24, minmax(26px, 1fr)); min-width: 720px">`;
    h += '<div></div>' + t.hours.map((x) => `<div class="colh">${String(x).padStart(2, '0')}</div>`).join('');
    t.rows.forEach((r) => {
      h += `<div class="lab">${esc(nodeName(ctx, r.node))}</div>`;
      r.vals.forEach((v, i) => { const bg = scaleColor(v, lo, hi); h += `<div class="c" style="background:${bg};color:${textOn(bg)}" title="${esc(nodeName(ctx, r.node))} ${String(i).padStart(2, '0')}:00 → ${v === null ? 'no data' : (+v).toFixed(dec) + ' ' + unit}">${v === null ? '' : (hmMetric === 'co2' ? Math.round(v / 100) / 10 + 'k' : (+v).toFixed(0))}</div>`; });
    });
    h += `</div></div><div class="scale"><span>${lo}</span><span class="bar"></span><span>${hi} ${unit}</span></div>`;
    hm.innerHTML = h;
    hm.querySelector('.seg').addEventListener('click', (e) => { const k = e.target.dataset.m; if (k) { hmMetric = k; drawHm(); } });
  };
  drawHm();
  void downloadCsv;
}

function heat(nodes, hourly, field) {
  const hours = Array.from({ length: 24 }, (_, i) => i);
  const rows = nodes.map((n) => {
    const acc = hours.map(() => ({ s: 0, n: 0 }));
    hourly.forEach((b) => { if (b.node !== n.node || !b.v[field] || !b.v[field].n) return; const h = C.farmHour(b.hour); acc[h].s += b.v[field].mean; acc[h].n++; });
    return { node: n.node, vals: acc.map((a) => (a.n ? a.s / a.n : null)) };
  }).filter((r) => r.vals.some((v) => v !== null));
  return { hours, rows };
}
