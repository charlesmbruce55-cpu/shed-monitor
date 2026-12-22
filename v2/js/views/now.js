// NOW: is everything OK? One glance for Charles and Dad.
import * as C from '../core.js';
import { fmt, fmtAge, fmtDateTime, fmtTime, esc, scaleColor, textOn } from '../charts.js';
import { card, grid, nodeColor, nodeName, startMs, isOutside } from './common.js';

let mapMetric = 'thi';

export function render(root, ctx) {
  const { store, now } = ctx;
  const nodes = store.nodeList();
  const start = startMs(ctx);
  // readings from before the installation (UK bench tests) don't count as "latest"
  const latest = new Map(Array.from(store.latest()).filter(([, r]) => (r.recv || r.t) >= start));
  const outside = new Set(nodes.filter(isOutside).map((n) => n.node));
  // heat and CO₂ warnings are about the birds, so they don't apply to a node hung outside the shed
  const alerts = store.alerts(now, start).filter((a) => !(outside.has(a.node) && /^(Heat stress|CO₂ high)/.test(a.title)));
  const bad = alerts.filter((a) => a.level === 'bad').length, warn = alerts.filter((a) => a.level === 'warn').length;

  // ---- banner ----
  const worst = Array.from(latest.values()).filter((r) => !outside.has(r.node)).reduce((w, r) => (r.band && C.BANDS.indexOf(r.band) > C.BANDS.indexOf(w || 'comfort') ? r.band : w), null);
  const cls = bad ? 'bad' : warn ? 'warn' : 'ok';
  const head = bad || warn ? `${bad + warn} thing${bad + warn > 1 ? 's' : ''} need${bad + warn > 1 ? '' : 's'} attention` : 'All good';
  const sub = latest.size ? `${latest.size} of ${nodes.length} nodes reporting · shed heat now: ${worst ? worst : '—'}` : 'Waiting for the first readings';
  if (store.frozen) root.insertAdjacentHTML('beforeend', '<p class="note">This page shows the last readings before the sensors were moved.</p>');
  else root.insertAdjacentHTML('beforeend', `<div class="banner ${cls}"><div><b>${head}</b><span>${esc(sub)}</span></div></div>`);

  // ---- node tiles ----
  const tiles = document.createElement('div'); tiles.className = 'tiles'; root.appendChild(tiles);
  nodes.forEach((n) => {
    const r = latest.get(n.node);
    const color = nodeColor(ctx, n.node);
    if (!r) { tiles.insertAdjacentHTML('beforeend', `<div class="tile" style="--c:${color}"><div class="t-head"><span class="t-name">${esc(nodeName(ctx, n.node))}</span><span class="t-age stale">${start ? 'not installed yet' : 'no data yet'}</span></div><div class="pos">${esc(n.position || '')}</div></div>`); return; }
    const age = now - (r.recv || r.t);
    const stale = age > (3 * (+n.interval_min || 10) + 10) * 60000;
    const rows = [['Temperature', fmt(r.temp) + ' °C'], ['Humidity', fmt(r.rh, 0) + ' %']];
    if (n.type === 'vent') {
      rows.push(['CO₂', r.co2 === null ? '—' : Math.round(r.co2).toLocaleString() + ' ppm']);
      rows.push(['Airflow', r.wind === null ? ((r.flags || '').indexOf('W') >= 0 ? 'no 12 V' : '—') : fmt(r.wind, 2) + ' m/s']);
      rows.push(['Power', (r.flags || '').indexOf('P') >= 0 ? '<b style="color:var(--danger)">battery (cut)</b>' : 'mains']);
    } else {
      rows.push(['Light', r.lux === null ? '—' : Math.round(r.lux).toLocaleString() + ' lux']);
      rows.push(['Battery', fmt(r.batt, 2) + ' V']);
    }
    rows.push(['Signal', r.rssi === null ? '—' : Math.round(r.rssi) + ' dBm']);
    tiles.insertAdjacentHTML('beforeend', `<div class="tile" style="--c:${color}">
      <div class="t-head"><span class="t-name">${esc(nodeName(ctx, n.node))}</span><span class="t-age ${stale ? 'stale' : ''}" title="${esc(fmtDateTime(r.recv || r.t))}">${store.frozen ? fmtTime(r.t) : fmtAge(r.recv || r.t, now)}</span></div>
      <div class="pos">${esc(n.position || '')}</div>
      <div class="t-big"><b>${fmt(r.thi)}</b><span class="muted">THI</span>${r.band ? `<span class="pill ${r.band}">${r.band}</span>` : ''}</div>
      <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
    </div>`);
  });

  const g = grid(root);
  // ---- attention list ----
  if (!store.frozen) card(g, { title: 'Needs attention', sub: 'Same wording as Dad’s card', png: false }).innerHTML = alerts.length ? '<ul class="alerts">' + alerts.map((a) => `<li class="${a.level}"><span class="ic"></span><div><b>${esc(nodeName(ctx, a.node))}:</b> ${esc(a.title)}</div><div class="fix">${esc(a.fix)}</div></li>`).join('') + '</ul>'
    : '<p class="empty">Nothing to do. Every node is reporting and inside its limits.</p>';

  // ---- shed map ----
  const mb = card(g, { title: 'Shed map', sub: 'Latest reading at each node. Positions and layout come from <i>config.json</i>.' });
  drawMap(mb, ctx, latest);

  // ---- today so far ----
  const today = C.farmDate(now);
  const todays = store.dailyCurrent(today, now).filter((d) => d.farm_date === today);
  const tb = card(g, { title: store.frozen ? 'The last day (22 Dec, to 12:30)' : 'Today so far', sub: 'Farm day from 00:00 (UTC+2)', wide: true, png: false,
    csv: () => ({ header: ['node', 'max_thi', 'h_danger_plus', 'max_temp', 'min_temp', 'max_co2', 'mean_wind', 'completeness_pct'],
      rows: todays.map((d) => [d.node, d.thi_max, (d.h_danger || 0) + (d.h_emergency || 0), d.temp_max, d.temp_min, d.co2_max, d.wind_mean, d.completeness_pct]) }) });
  if (!todays.length) tb.innerHTML = '<p class="empty">No readings yet today.</p>';
  else tb.innerHTML = `<div class="tablewrap"><table class="t"><thead><tr><th>Node</th><th>Max THI</th><th>Hours danger+</th><th>Max °C</th><th>Min °C</th><th>Max CO₂</th><th>Mean airflow</th><th>Readings</th></tr></thead><tbody>${
    todays.map((d) => `<tr><td><span style="color:${nodeColor(ctx, d.node)}">●</span> ${esc(nodeName(ctx, d.node))}</td><td>${fmt(d.thi_max)} ${d.thi_max !== null ? `<span class="pill ${C.bandOf(d.thi_max)}">${C.bandOf(d.thi_max)}</span>` : ''}</td><td>${fmt((d.h_danger || 0) + (d.h_emergency || 0))}</td><td>${fmt(d.temp_max)}</td><td>${fmt(d.temp_min)}</td><td>${d.co2_max === null ? '—' : Math.round(d.co2_max).toLocaleString()}</td><td>${d.wind_mean === null ? '—' : fmt(d.wind_mean, 2) + ' m/s'}</td><td>${d.completeness_pct === null ? '—' : fmt(d.completeness_pct, 0) + ' %'}</td></tr>`).join('')
  }</tbody></table></div>`;
}

function metricOf(r, m) {
  if (!r) return null;
  return m === 'thi' ? r.thi : m === 'temp' ? r.temp : m === 'co2' ? r.co2 : m === 'rh' ? r.rh : null;
}
const RANGES = { thi: [60, 85], temp: [15, 35], co2: [400, 3000], rh: [20, 95] };
const UNITS = { thi: 'THI', temp: '°C', co2: 'ppm', rh: '%' };

export function drawMap(body, ctx, valueByNode, opts) {
  opts = opts || {};
  const metric = opts.metric || mapMetric;
  const nodes = ctx.store.nodeList();
  const house = ctx.store.cfg.house || null;          // layout of the house (config.json): cage rows, airflow
  const [lo, hi] = (opts.ranges && opts.ranges[metric]) || RANGES[metric];
  const W = 640, H = house ? 320 : 300, m = 22;
  // the shed itself; with a house layout a column on the right holds the nodes hung outside
  const sx0 = m, sx1 = house ? 512 : W - m, sy0 = house ? 40 : m, sy1 = house ? 262 : H - m;
  const outs = house ? nodes.filter(isOutside) : [];
  const ins = nodes.filter((n) => !outs.includes(n));
  const has = (v) => v !== null && v !== undefined && v !== '';
  const placed = ins.map((n, i) => ({ n, cx: sx0 + (has(n.x) ? +n.x : (i + 0.5) / ins.length) * (sx1 - sx0), cy: sy0 + (has(n.y) ? +n.y : 0.5) * (sy1 - sy0) }))
    .concat(outs.map((n, i) => ({ n, cx: 582, cy: sy0 + 48 + i * 82 })));
  const r = house ? 23 : 32;
  let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family="system-ui, sans-serif" role="img" aria-label="Shed map">`;
  s += `<rect width="${W}" height="${H}" fill="white"/>`;
  s += `<rect x="${sx0}" y="${sy0}" width="${sx1 - sx0}" height="${sy1 - sy0}" rx="6" fill="#faf9f5" stroke="#b9b5aa" stroke-width="2"/>`;
  if (house) {
    const L = (u) => sx0 + u * (sx1 - sx0), A = (v) => sy0 + v * (sy1 - sy0);
    const [f0, f1] = house.rowsAlong || [0.05, 0.95];
    (house.rows || []).forEach(([a, b], i) => {
      s += `<rect x="${L(f0)}" y="${A(a)}" width="${L(f1) - L(f0)}" height="${A(b) - A(a)}" rx="2" fill="#e4e0d6" stroke="#cfc9bb"/>`;
      if (house.sections) {                              // each side of a cage row is one egg-record section
        const mid = (A(a) + A(b)) / 2;
        s += `<line x1="${L(f0)}" x2="${L(f1)}" y1="${mid}" y2="${mid}" stroke="#cfc9bb" stroke-dasharray="4 3"/>`;
        s += `<text x="${L(f0) + 6}" y="${(A(a) + mid) / 2 + 4}" font-size="10.5" font-weight="700" fill="#5f5a4e">S${2 * i + 1}</text>`;
        s += `<text x="${L(f0) + 6}" y="${(mid + A(b)) / 2 + 4}" font-size="10.5" font-weight="700" fill="#5f5a4e">S${2 * i + 2}</text>`;
        s += `<text x="${L(f0) + 32}" y="${mid + 4}" font-size="10" fill="#7d776a" stroke="#e4e0d6" stroke-width="3" paint-order="stroke">Row ${i + 1}</text>`;
      } else {
        s += `<text x="${L(f0) + 6}" y="${(A(a) + A(b)) / 2 + 4}" font-size="11" fill="#7d776a">Row ${i + 1}</text>`;
      }
    });
    s += `<text x="${sx0}" y="16" font-size="13" font-weight="700" fill="#333">${esc(house.name || 'Shed')}</text>`;
    if (house.note) s += `<text x="${sx0}" y="31" font-size="11.5" fill="#666">${esc(house.note)}</text>`;
    if (house.airflow) {                                // arrow along the length of the shed
      const ax0 = L(0.04), ax1 = L(0.3), ay = sy1 + 24;
      s += `<line x1="${ax0}" y1="${ay}" x2="${ax1}" y2="${ay}" stroke="#2e7d6b" stroke-width="2"/><path d="M${ax1} ${ay} l-9 -5 v10 z" fill="#2e7d6b"/>`;
      s += `<text x="${(ax0 + ax1) / 2}" y="${ay + 18}" text-anchor="middle" font-size="12" fill="#2e7d6b">${esc(house.airflow)}</text>`;
    }
    if (outs.length) s += `<text x="582" y="${sy0 + 10}" text-anchor="middle" font-size="12" font-weight="700" fill="#555">Outside</text>`;
  }
  placed.forEach((p) => {
    const v = valueByNode instanceof Map ? metricOf(valueByNode.get(p.n.node), metric) : (valueByNode[p.n.node] !== undefined ? valueByNode[p.n.node] : null);
    const fill = scaleColor(v, lo, hi), cx = p.cx, cy = p.cy;
    const label = v === null ? '—' : metric === 'co2' ? Math.round(v) : (+v).toFixed(1);
    const short = house ? String(p.n.name || 'Node ' + p.n.node).replace(/\s*\(.*\)\s*$/, '') : nodeName(ctx, p.n.node);
    s += `<g><circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${nodeColor(ctx, p.n.node)}" stroke-width="4"><title>${esc(nodeName(ctx, p.n.node))}${p.n.position ? ' · ' + esc(p.n.position) : ''}: ${label} ${UNITS[metric]}</title></circle>`;
    s += `<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="${house ? 14 : 16}" font-weight="700" fill="${textOn(fill)}">${label}</text>`;
    s += `<text x="${cx}" y="${cy + r + 15}" text-anchor="middle" font-size="${house ? 12 : 14}" fill="#333" stroke="white" stroke-width="4" paint-order="stroke">${esc(short)}</text></g>`;
  });
  s += '</svg>';
  const btns = (opts.metrics || ['thi', 'temp', 'rh', 'co2']).map((k) => `<button data-m="${k}" aria-pressed="${k === metric}">${k === 'thi' ? 'THI' : k === 'temp' ? 'Temp' : k === 'rh' ? 'Humidity' : 'CO₂'}</button>`).join('');
  body.innerHTML = `<div class="row"><div class="seg">${btns}</div>${opts.caption ? `<span class="muted" style="font-size:12.5px">${opts.caption}</span>` : ''}</div><div class="shedmap">${s}</div>
    <div class="scale"><span>${lo}</span><span class="bar"></span><span>${hi} ${UNITS[metric]}</span></div>`;
  body.querySelector('.seg').addEventListener('click', (e) => {
    const k = e.target.dataset && e.target.dataset.m; if (!k) return;
    if (opts.onMetric) opts.onMetric(k); else { mapMetric = k; drawMap(body, ctx, valueByNode, opts); }
  });
}
