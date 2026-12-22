// Chart helpers: uPlot for time lines, small SVG/canvas drawings for bars, scatter, heatmaps.
/* global uPlot */
import { FARM_UTC_OFFSET_H, HOUR_MS } from './core.js';

export const NODE_COLORS = ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00', '#7F6A00', '#000000'];
export const BAND_COLORS = { comfort: '#2e9e5b', alert: '#d9a400', danger: '#e8710a', emergency: '#c62828' };
export const BAND_FILL = { comfort: 'rgba(46,158,91,0.07)', alert: 'rgba(217,164,0,0.10)', danger: 'rgba(232,113,10,0.11)', emergency: 'rgba(198,40,40,0.11)' };

const live = new Set();
export function destroyAll() { live.forEach((u) => { try { u.destroy(); } catch (e) { /* gone */ } }); live.clear(); }

// ---- farm-time formatting ----
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n) => (n < 10 ? '0' : '') + n;
export function farm(ms) { return new Date(ms + FARM_UTC_OFFSET_H * HOUR_MS); }
export function fmtTime(ms) { const d = farm(ms); return p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); }
export function fmtDay(ms) { const d = farm(ms); return DOW[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()]; }
export function fmtDateTime(ms) { return ms ? fmtDay(ms) + ' ' + fmtTime(ms) : '—'; }
export function fmtShortDate(dateStr) { const p = dateStr.split('-'); return +p[2] + ' ' + MON[+p[1] - 1]; }
export function fmtAge(ms, now) {
  if (!ms) return '—';
  const s = Math.max(0, ((now || Date.now()) - ms) / 1000);
  if (s < 90) return Math.round(s) + ' s ago';
  if (s < 5400) return Math.round(s / 60) + ' min ago';
  if (s < 172800) return Math.round(s / 3600) + ' h ago';
  return Math.round(s / 86400) + ' days ago';
}
export const fmt = (v, d = 1) => (v === null || v === undefined || !isFinite(v) ? '—' : (+v).toFixed(d));

function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }

function timeLabel(ms, incrSec) {
  const d = farm(ms);
  if (incrSec >= 86399 || (d.getUTCHours() === 0 && d.getUTCMinutes() === 0)) return d.getUTCDate() + ' ' + MON[d.getUTCMonth()];
  return p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes());
}
// nice round tick step for 0..max with about n ticks
export function niceStep(range, n) {
  const raw = range / (n || 4), p = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

// ---- time / line chart (uPlot) ----
// opts: { xs: [ms], series: [{label, color, values, width, dash, points, fill}], height, unit, decimals,
//         bands: [{lo, hi, color}], hlines: [{y, color, label, dash}], yMin, yMax, xTime(default true),
//         xFmt(fn for non-time x) }
// notes typed into the events tab of the Sheet, drawn as dashed purple lines on time charts
let NOTE_MARKERS = [];
export function setNoteMarkers(list) {
  NOTE_MARKERS = (list || []).map((e) => ({ x: e.t, color: '#7a3fa0', label: String(e.label || '').slice(0, 28) }));
}

export function lineChart(el, opts) {
  el.innerHTML = '';
  const xTime = opts.xTime !== false;
  const xs = xTime ? opts.xs.map((t) => t / 1000) : opts.xs;
  const data = [xs].concat(opts.series.map((s) => s.values));
  const dec = opts.decimals === undefined ? 1 : opts.decimals;
  const grid = { stroke: cssVar('--grid') || '#eee', width: 1 };
  const axisStroke = cssVar('--muted') || '#666';
  const bandHook = (u) => {
    const ctx = u.ctx, { left, top, width, height } = u.bbox;
    ctx.save();
    ctx.beginPath(); ctx.rect(left, top, width, height); ctx.clip();
    (opts.bands || []).forEach((b) => {
      const y1 = u.valToPos(b.hi === null ? u.scales.y.max : Math.min(b.hi, u.scales.y.max), 'y', true);
      const y0 = u.valToPos(b.lo === null ? u.scales.y.min : Math.max(b.lo, u.scales.y.min), 'y', true);
      if (y0 > y1) { ctx.fillStyle = b.color; ctx.fillRect(left, y1, width, y0 - y1); }
    });
    (opts.hlines || []).forEach((h) => {
      if (h.y < u.scales.y.min || h.y > u.scales.y.max) return;
      const y = Math.round(u.valToPos(h.y, 'y', true)) + 0.5;
      ctx.strokeStyle = h.color || '#c62828'; ctx.lineWidth = 1.5 * devicePixelRatio;
      ctx.setLineDash(h.dash === false ? [] : [6 * devicePixelRatio, 4 * devicePixelRatio]);
      ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(left + width, y); ctx.stroke();
      if (h.label) { ctx.setLineDash([]); ctx.fillStyle = h.color || '#c62828'; ctx.font = `${11 * devicePixelRatio}px system-ui, sans-serif`; ctx.textAlign = 'right'; ctx.fillText(h.label, left + width - 4 * devicePixelRatio, y - top < 16 * devicePixelRatio ? y + 13 * devicePixelRatio : y - 4 * devicePixelRatio); }
    });
    // notes from the Sheet's events tab (e.g. "sprinklers on") on every chart with a time axis
    const notes = xTime && opts.notes !== false ? NOTE_MARKERS : [];
    (opts.vlines || []).concat(notes).forEach((v) => {
      const xv = xTime ? v.x / 1000 : v.x;
      if (xv < u.scales.x.min || xv > u.scales.x.max) return;
      const x = Math.round(u.valToPos(xv, 'x', true)) + 0.5;
      ctx.strokeStyle = v.color || '#666'; ctx.lineWidth = 1.2 * devicePixelRatio;
      ctx.setLineDash([3 * devicePixelRatio, 3 * devicePixelRatio]);
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + height); ctx.stroke();
      if (v.label) { ctx.setLineDash([]); ctx.fillStyle = v.color || '#666'; ctx.font = `${11 * devicePixelRatio}px system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.fillText(v.label, x + 4 * devicePixelRatio, top + 12 * devicePixelRatio); }
    });
    ctx.restore();
  };
  const width = Math.max(260, el.clientWidth || 600);
  const yr = (u, mn, mx) => {
    let lo = opts.yMin !== undefined ? opts.yMin : mn, hi = opts.yMax !== undefined ? opts.yMax : mx;
    (opts.hlines || []).forEach((h) => { if (h.keepInView) { lo = Math.min(lo, h.y); hi = Math.max(hi, h.y); } });
    if (lo === null || hi === null || !isFinite(lo) || !isFinite(hi)) return [0, 1];
    if (lo === hi) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.06;
    return [opts.yMin !== undefined ? lo : lo - pad, opts.yMax !== undefined ? hi : hi + pad];
  };
  const hasY2 = opts.series.some((s) => s.scale === 'y2');
  const scales = { x: { time: xTime }, y: { range: yr } };
  if (hasY2) scales.y2 = { range: (u, mn, mx) => [opts.y2Min !== undefined ? opts.y2Min : mn, mx === mn ? mx + 1 : mx + (mx - mn) * 0.06] };
  const u = new uPlot({
    width, height: opts.height || 240,
    tzDate: xTime ? (ts) => uPlot.tzDate(new Date(ts * 1000), 'Africa/Harare') : undefined,
    scales,
    legend: { show: opts.legend !== false, live: true },
    cursor: { points: { size: 6 }, drag: { x: true, y: false } },
    axes: [
      Object.assign({ stroke: axisStroke, grid, ticks: grid,
        values: xTime ? (u, splits, ai, space, incr) => splits.map((sp) => timeLabel(sp * 1000, incr)) : (u, vals) => vals.map(opts.xFmt || ((v) => v)) },
        opts.xDays ? { incrs: [86400, 172800, 259200, 604800, 1209600, 2592000] } : {},
        opts.xIncrs ? { incrs: opts.xIncrs } : {}),
      { stroke: axisStroke, grid, ticks: grid, size: 46, values: (u, vals) => vals.map((v) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : +v.toFixed(Math.max(0, dec - 1)))) }
    ].concat(hasY2 ? [{ scale: 'y2', side: 1, stroke: axisStroke, grid: { show: false }, ticks: grid, size: 42, values: (u, vals) => vals.map((v) => +v.toFixed(2)) }] : []),
    series: [{ value: xTime ? (u, v) => (v === null ? '—' : fmtDateTime(v * 1000)) : (u, v) => (v === null ? '—' : (opts.xFmt ? opts.xFmt(v) : v)) }].concat(opts.series.map((s) => ({
      label: s.label, stroke: s.color, width: s.width || 1.6, dash: s.dash, fill: s.fill, scale: s.scale || 'y',
      spanGaps: !!s.spanGaps,
      points: { show: s.points === undefined ? 'auto' : s.points, size: s.pointSize || 4, fill: s.color },
      paths: s.bars ? uPlot.paths.bars({ size: [0.7, 40] }) : undefined,
      value: (u, v) => (v === null || v === undefined ? '—' : (+v).toFixed(s.decimals !== undefined ? s.decimals : dec) + ((s.unit || opts.unit) ? ' ' + (s.unit || opts.unit) : ''))
    }))),
    // opts.between = [index of the upper series, index of the lower one, fill]: shade between two lines
    bands: opts.between ? [{ series: [opts.between[0] + 1, opts.between[1] + 1], fill: opts.between[2] }] : [],
    hooks: { drawClear: [bandHook] }
  }, data, el);
  live.add(u);
  el.classList.add('chart-el');
  if (!opts.__keep) el.__baseH = opts.height || 240;
  el.__resize = (h) => u.setSize({ width: el.clientWidth || u.width, height: h || el.__baseH });
  u.__ro = new ResizeObserver(() => { const w = el.clientWidth; if (w && Math.abs(w - u.width) > 4) u.setSize({ width: w, height: u.height }); });
  u.__ro.observe(el);
  return u;
}

// ---- SVG bar chart (stacked or grouped) ----
// opts: { labels: [..], stacks: [{label, color, values}], stacked: true, height, unit, decimals, lines: [{y, color, label}] }
export function barChart(el, opts) {
  el.innerHTML = '';
  const W = Math.max(300, el.clientWidth || 600), H = opts.height || 220;
  const m = { l: 44, r: 10, t: 20, b: 38 };
  const n = opts.labels.length, k = opts.stacks.length;
  const totals = opts.labels.map((_, i) => (opts.stacked ? opts.stacks.reduce((s, st) => s + (st.values[i] || 0), 0) : Math.max(0, ...opts.stacks.map((st) => st.values[i] || 0))));
  let ymax = Math.max(1e-9, ...totals, ...(opts.lines || []).map((l) => l.y));
  if (opts.yMax) ymax = opts.yMax;
  const tstep = niceStep(ymax, 4), nice = Math.ceil(ymax / tstep - 1e-9) * tstep || tstep;
  const pw = W - m.l - m.r, ph = H - m.t - m.b, bw = pw / Math.max(1, n);
  const y = (v) => m.t + ph - (v / nice) * ph;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="system-ui, sans-serif" font-size="11">`;
  s += `<rect width="${W}" height="${H}" fill="white"/>`;
  for (let v = 0; v <= nice + 1e-9; v += tstep) { const yy = y(v); s += `<line x1="${m.l}" x2="${W - m.r}" y1="${yy}" y2="${yy}" stroke="#eee"/><text x="${m.l - 6}" y="${yy + 4}" text-anchor="end" fill="#666">${+v.toFixed(tstep < 1 ? 1 : 0)}</text>`; }
  const step = Math.ceil(n / Math.max(1, Math.floor(pw / 46)));
  opts.labels.forEach((lab, i) => {
    const x0 = m.l + i * bw;
    if (opts.stacked) {
      let acc = 0;
      opts.stacks.forEach((st) => { const v = st.values[i] || 0; if (v > 0) { s += `<rect x="${x0 + bw * 0.12}" y="${y(acc + v)}" width="${bw * 0.76}" height="${y(acc) - y(acc + v)}" fill="${st.color}"><title>${esc(lab)} · ${esc(st.label)}: ${(+v).toFixed(opts.decimals === undefined ? 1 : opts.decimals)}${opts.unit ? ' ' + opts.unit : ''}</title></rect>`; } acc += v; });
    } else {
      const gw = bw * 0.8 / k;
      opts.stacks.forEach((st, j) => { const v = st.values[i]; if (v === null || v === undefined) return; s += `<rect x="${x0 + bw * 0.1 + j * gw}" y="${y(Math.max(0, v))}" width="${Math.max(1, gw - 1)}" height="${y(0) - y(Math.max(0, v))}" fill="${st.color}"><title>${esc(lab)} · ${esc(st.label)}: ${(+v).toFixed(opts.decimals === undefined ? 1 : opts.decimals)}${opts.unit ? ' ' + opts.unit : ''}</title></rect>`; });
    }
    if (i % step === 0) s += `<text x="${x0 + bw / 2}" y="${H - m.b + 14}" text-anchor="middle" fill="#666">${esc(lab)}</text>`;
  });
  (opts.lines || []).forEach((l) => { const yy = y(l.y); s += `<line x1="${m.l}" x2="${W - m.r}" y1="${yy}" y2="${yy}" stroke="${l.color}" stroke-dasharray="6 4" stroke-width="1.5"/><text x="${W - m.r - 4}" y="${yy - 4}" text-anchor="end" fill="${l.color}">${esc(l.label || '')}</text>`; });
  s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(0)}" y2="${y(0)}" stroke="#999"/>`;
  if (opts.unit) s += `<text x="${m.l - 6}" y="11" text-anchor="end" fill="#666">${esc(opts.unit)}</text>`;
  s += '</svg>';
  el.innerHTML = s + legendHtml(opts.stacks);
  resizable(el, barChart, opts, H);
}
// lets the card's Expand button redraw a chart taller (and wider) and back again
function resizable(el, draw, opts, h) {
  el.classList.add('chart-el');
  if (!opts.__keep) el.__baseH = h;
  el.__resize = (nh) => draw(el, Object.assign({}, opts, { height: nh || el.__baseH, __keep: true }));
}
export function legendHtml(items) {
  return '<div class="mini-legend">' + items.map((i) => `<span><i style="background:${i.color}"></i>${esc(i.label)}</span>`).join('') + '</div>';
}
export function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

// ---- canvas scatter ----
// opts: { series: [{label, color, xs, ys}], xLabel, yLabel, height, hlines:[{y,color,label}], vlines:[{x,color,label}] }
export function scatter(el, opts) {
  el.innerHTML = '';
  const W = Math.max(300, el.clientWidth || 600), H = opts.height || 260, dpr = devicePixelRatio || 1;
  const cv = document.createElement('canvas'); cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  el.appendChild(cv);
  const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
  const m = { l: 50, r: 12, t: 12, b: 40 };
  const all = []; opts.series.forEach((s) => s.xs.forEach((x, i) => { if (x !== null && s.ys[i] !== null) all.push([x, s.ys[i]]); }));
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  if (!all.length) { ctx.fillStyle = '#888'; ctx.font = '13px system-ui'; ctx.fillText('No data in this window', m.l, H / 2); el.insertAdjacentHTML('beforeend', legendHtml(opts.series)); return; }
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  (opts.hlines || []).forEach((h) => { y1 = Math.max(y1, h.y); y0 = Math.min(y0, h.y); });
  (opts.vlines || []).forEach((v) => { x1 = Math.max(x1, v.x); x0 = Math.min(x0, v.x); });
  if (x0 === x1) { x0 -= 1; x1 += 1; } if (y0 === y1) { y0 -= 1; y1 += 1; }
  let px, py;
  const sx = niceStep(x1 - x0, 5), sy = niceStep(y1 - y0, 4);
  x0 = Math.floor(x0 / sx) * sx; x1 = Math.ceil(x1 / sx) * sx; y0 = Math.floor(y0 / sy) * sy; y1 = Math.ceil(y1 / sy) * sy;
  px = (x) => m.l + (x - x0) / (x1 - x0) * (W - m.l - m.r); py = (y) => H - m.b - (y - y0) / (y1 - y0) * (H - m.t - m.b);
  ctx.strokeStyle = '#eee'; ctx.fillStyle = '#666'; ctx.font = '11px system-ui'; ctx.lineWidth = 1;
  for (let yv = y0; yv <= y1 + 1e-9; yv += sy) { ctx.beginPath(); ctx.moveTo(m.l, py(yv)); ctx.lineTo(W - m.r, py(yv)); ctx.stroke(); ctx.textAlign = 'right'; ctx.fillText(shortNum(yv), m.l - 6, py(yv) + 4); }
  for (let xv = x0; xv <= x1 + 1e-9; xv += sx) { ctx.textAlign = 'center'; ctx.fillText(shortNum(xv), px(xv), H - m.b + 14); }
  const line = (x1_, y1_, x2_, y2_, color, label) => { ctx.save(); ctx.strokeStyle = color; ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x1_, y1_); ctx.lineTo(x2_, y2_); ctx.stroke(); if (label) { ctx.fillStyle = color; ctx.textAlign = 'right'; ctx.fillText(label, Math.max(x1_, x2_) - 4, Math.min(y1_, y2_) + 12); } ctx.restore(); };
  (opts.hlines || []).forEach((h) => line(m.l, py(h.y), W - m.r, py(h.y), h.color, h.label));
  (opts.vlines || []).forEach((v) => line(px(v.x), m.t, px(v.x), H - m.b, v.color, v.label));
  // straight lines given by their ends in data units, e.g. a fitted line or y = x
  (opts.lines || []).forEach((l) => {
    ctx.save(); ctx.beginPath(); ctx.rect(m.l, m.t, W - m.l - m.r, H - m.t - m.b); ctx.clip();
    ctx.strokeStyle = l.color; ctx.lineWidth = l.width || 1.5; ctx.setLineDash(l.dash || []);
    ctx.beginPath(); ctx.moveTo(px(l.x0), py(l.y0)); ctx.lineTo(px(l.x1), py(l.y1)); ctx.stroke(); ctx.restore();
  });
  opts.series.forEach((s) => {
    ctx.fillStyle = s.color; ctx.globalAlpha = 0.55;
    s.xs.forEach((x, i) => { const y = s.ys[i]; if (x === null || y === null) return; ctx.beginPath(); ctx.arc(px(x), py(y), 2.6, 0, 6.283); ctx.fill(); });
    ctx.globalAlpha = 1;
  });
  ctx.fillStyle = '#444'; ctx.textAlign = 'center'; ctx.fillText(opts.xLabel || '', (m.l + W - m.r) / 2, H - 8);
  ctx.save(); ctx.translate(12, (m.t + H - m.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(opts.yLabel || '', 0, 0); ctx.restore();
  el.insertAdjacentHTML('beforeend', legendHtml(opts.series));
  resizable(el, scatter, opts, H);
}
function shortNum(v) { return Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : (+v.toFixed(2)).toString(); }

// ---- colour scales for heatmaps and the shed map ----
export function scaleColor(v, lo, hi) {
  if (v === null || v === undefined || !isFinite(v)) return '#f1f1f1';
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1)));
  const stops = [[0, [49, 130, 189]], [0.35, [158, 202, 225]], [0.55, [254, 224, 139]], [0.78, [244, 109, 67]], [1, [165, 0, 38]]];
  let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
  const [a, ca] = stops[i], [b, cb] = stops[i + 1], f = (t - a) / (b - a);
  const c = ca.map((x, j) => Math.round(x + (cb[j] - x) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
export function textOn(bg) {
  const m = bg.match(/\d+/g); if (!m) return '#222';
  const [r, g, b] = m.map(Number); return (r * 0.299 + g * 0.587 + b * 0.114) > 150 ? '#222' : '#fff';
}

// ---- export a card as PNG (canvas charts, SVG charts, or HTML grids via SVG foreignObject) ----
export async function cardToPng(card, title) {
  const body = card.querySelector('.card-body');
  const W = Math.ceil(body.getBoundingClientRect().width) + 32;
  const parts = [];
  let H = 44;
  const canv = body.querySelectorAll('canvas'), svgs = body.querySelectorAll(':scope svg');
  if (canv.length) canv.forEach((c) => { parts.push({ img: c, w: c.clientWidth, h: c.clientHeight }); H += c.clientHeight + 8; });
  else if (svgs.length) {
    for (const s of svgs) {
      const blob = new Blob([new XMLSerializer().serializeToString(s)], { type: 'image/svg+xml' });
      const img = await loadImg(URL.createObjectURL(blob));
      parts.push({ img, w: s.clientWidth || +s.getAttribute('width'), h: s.clientHeight || +s.getAttribute('height') }); H += parts[parts.length - 1].h + 8;
    }
  } else { return null; }
  const dpr = 2, cv = document.createElement('canvas'); cv.width = W * dpr; cv.height = (H + 80) * dpr;
  const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H + 80);
  ctx.fillStyle = '#111'; ctx.font = '600 15px system-ui, sans-serif'; ctx.fillText(title, 16, 26);
  let y = 40; parts.forEach((p) => { ctx.drawImage(p.img, 16, y, p.w, p.h); y += p.h + 8; });
  // legend (uPlot's HTML legend or our mini legend) drawn under the chart
  const items = [];
  body.querySelectorAll('.u-legend .u-series').forEach((tr, i) => {
    if (i === 0) return;
    const mk = tr.querySelector('.u-marker'), lab = tr.querySelector('.u-label');
    if (mk && lab) items.push({ color: getComputedStyle(mk).borderColor || getComputedStyle(mk).backgroundColor, label: lab.textContent });
  });
  body.querySelectorAll('.mini-legend span').forEach((sp) => { const i = sp.querySelector('i'); items.push({ color: i ? i.style.background : '#999', label: sp.textContent }); });
  if (items.length) {
    ctx.font = '12px system-ui, sans-serif'; let x = 16;
    items.forEach((it) => { const w = ctx.measureText(it.label).width + 26; if (x + w > W - 8) { x = 16; y += 18; } ctx.fillStyle = it.color; ctx.fillRect(x, y + 2, 12, 12); ctx.fillStyle = '#333'; ctx.fillText(it.label, x + 16, y + 12); x += w; });
    y += 22;
  }
  const out = document.createElement('canvas'); out.width = W * dpr; out.height = (y + 6) * dpr;
  out.getContext('2d').drawImage(cv, 0, 0);
  return out.toDataURL('image/png');
}
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
