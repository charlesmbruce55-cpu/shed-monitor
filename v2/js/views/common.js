// Shared bits for the pages: cards, series building, CSV download.
import * as C from '../core.js';
import { NODE_COLORS, cardToPng, esc } from '../charts.js';

export const WINDOWS = { '24h': 1, '7d': 7, '30d': 30, all: null };

// "startDate" (Data page) hides everything before the farm installation, e.g. UK bench tests
// accepts "YYYY-MM-DD" or "YYYY-MM-DD HH:MM" (farm time)
export function startMs(ctx) {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(String(ctx.store.cfg.startDate || '').trim());
  return m ? C.farmDayStartMs(m[1]) + ((+m[2] || 0) * 60 + (+m[3] || 0)) * 60000 : 0;
}
// day-by-day charts start on the first WHOLE farm day after the start time (no part days)
export function startDayMs(ctx) {
  const s = startMs(ctx);
  if (!s) return 0;
  const d0 = C.farmDayStartMs(C.farmDate(s));
  return d0 === s ? s : d0 + C.DAY_MS;
}
export function winFrom(ctx) {
  const d = WINDOWS[ctx.state.win];
  return Math.max(startMs(ctx), d ? ctx.now - d * C.DAY_MS : ctx.store.firstTime());
}
// day-by-day charts need more than one day: with the 24 h window they show the last 7 days
export function dailyFrom(ctx) { return Math.max(startDayMs(ctx), ctx.state.win === '24h' ? Math.min(winFrom(ctx), ctx.now - 7 * C.DAY_MS) : winFrom(ctx)); }
export function dailyNote(ctx) { return ctx.state.win === '24h' ? ' · last 7 days' : ''; }
// which resolution a time chart should use for the current window
export function resFor(ctx) {
  if (ctx.state.win === '24h') return 'raw';
  if (ctx.state.win === '7d' || ctx.state.win === '30d') return 'hourly';
  return (ctx.now - winFrom(ctx)) > 45 * C.DAY_MS ? 'daily' : 'hourly';
}
export const RES_LABEL = { raw: 'every reading', hourly: 'hourly averages', daily: 'daily values' };

export function nodeColor(ctx, node) {
  const i = ctx.store.nodeList().findIndex((n) => n.node === +node);
  return NODE_COLORS[(i < 0 ? node : i) % NODE_COLORS.length];
}
export function nodeName(ctx, node) { const m = ctx.store.meta(node); return m ? (m.name || 'Node ' + node) : 'Node ' + node; }
export function selectedNodes(ctx, filter) {
  return ctx.store.nodeList().filter((n) => ctx.state.nodes.has(n.node) && (!filter || filter(n)));
}
export const isVent = (n) => n.type === 'vent';

// Build an aligned time series for uPlot. spec: { field, stat:'mean'|'max'|'min', dailyCol, res, nodes }
export function timeSeries(ctx, spec) {
  const res = spec.res || resFor(ctx), from = res === 'daily' ? dailyFrom(ctx) : winFrom(ctx);
  const nodes = spec.nodes || selectedNodes(ctx);
  const per = new Map(nodes.map((n) => [n.node, new Map()]));
  if (res === 'raw') {
    ctx.store.rawSince(from).forEach((r) => { const m = per.get(r.node); if (m && r[spec.field] !== null && r[spec.field] !== undefined) m.set(r.t, r[spec.field]); });
  } else if (res === 'hourly') {
    ctx.store.hourlySince(from).forEach((b) => { const m = per.get(b.node); const s = b.v[spec.field]; if (m && s && s.n) m.set(b.hour, s[spec.stat || 'mean']); });
  } else {
    const today = C.farmDate(ctx.now);
    ctx.store.dailyCurrent(C.farmDate(from), ctx.now).forEach((d) => { if (d.farm_date === today && !spec.includeToday) return; const m = per.get(d.node); const v = d[spec.dailyCol]; if (m && v !== null && v !== undefined) m.set(C.farmDayStartMs(d.farm_date) + 12 * C.HOUR_MS, v); });
  }
  const xsSet = new Set(); per.forEach((m) => m.forEach((_, t) => xsSet.add(t)));
  let xs = Array.from(xsSet).sort((a, b) => a - b);
  // hourly/daily: a regular grid, so an hour or day with no data shows as a gap instead of a straight line
  if (res !== 'raw' && xs.length > 1) {
    const step = res === 'hourly' ? C.HOUR_MS : C.DAY_MS, grid = [];
    for (let t = xs[0]; t <= xs[xs.length - 1]; t += step) grid.push(t);
    if (grid.length < 20000) xs = grid;
  }
  const series = nodes.map((n) => {
    const m = per.get(n.node);
    // raw mode: 5-min and 10-min nodes interleave, so other nodes' timestamps are "undefined" (uPlot joins
    // across those) and only a real gap (> 2.5 x the node's interval) is "null" (uPlot breaks the line there)
    const values = xs.map((t) => (m.has(t) ? m.get(t) : (res === 'raw' ? undefined : null)));
    if (res === 'raw') {
      const maxGap = C.nodeInterval(ctx.store.nodeList(), n.node) * 60000 * 2.5;
      let last = -1;
      for (let i = 0; i < xs.length; i++) {
        if (values[i] === undefined) continue;
        if (last >= 0 && i - last > 1 && xs[i] - xs[last] > maxGap) values[last + 1] = null;
        last = i;
      }
    }
    return { label: nodeName(ctx, n.node), color: nodeColor(ctx, n.node), values, node: n.node };
  }).filter((s) => s.values.some((v) => v !== null && v !== undefined));
  return { xs, series, res };
}

// A card with a title, optional subtitle and PNG/CSV buttons. Returns the body element.
export function card(parent, o) {
  const el = document.createElement('section');
  el.className = 'card' + (o.wide ? ' wide' : '') + (o.cls ? ' ' + o.cls : '');
  const tools = [];
  if (o.png !== false) tools.push('<button class="mini" data-act="png" title="Save as picture">PNG</button>');
  if (o.csv) tools.push('<button class="mini" data-act="csv" title="Download the numbers">CSV</button>');
  el.innerHTML = `<header><div><h3>${esc(o.title)}</h3>${o.sub ? `<p class="sub">${o.sub}</p>` : ''}</div><div class="tools">${tools.join('')}</div></header><div class="card-body"></div>${o.note ? `<p class="note">${o.note}</p>` : ''}`;
  parent.appendChild(el);
  el.querySelector('header').addEventListener('click', async (e) => {
    const act = e.target.getAttribute && e.target.getAttribute('data-act');
    if (act === 'csv') { const t = o.csv(); downloadCsv(t.header, t.rows, (o.file || slug(o.title)) + '.csv'); }
    if (act === 'png') { const url = await cardToPng(el, o.title); if (url) { const a = document.createElement('a'); a.href = url; a.download = (o.file || slug(o.title)) + '.png'; a.click(); } else alert('This card has no chart to save. Use CSV instead.'); }
  });
  return el.querySelector('.card-body');
}
export function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60); }
export function downloadCsv(header, rows, name) {
  const q = (v) => { if (v === null || v === undefined) return ''; const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const text = [header.map(q).join(',')].concat(rows.map((r) => r.map(q).join(','))).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export function seriesCsv(ts, unit) {
  return () => ({ header: ['farm_time', 'utc'].concat(ts.series.map((s) => s.label + (unit ? ' (' + unit + ')' : ''))),
    rows: ts.xs.map((t, i) => [farmIso(t), C.isoUtc(t)].concat(ts.series.map((s) => (s.values[i] === null || s.values[i] === undefined ? '' : s.values[i])))) });
}
export function farmIso(ms) { return new Date(ms + C.FARM_UTC_OFFSET_H * C.HOUR_MS).toISOString().slice(0, 16).replace('T', ' '); }
export function empty(body, text) { body.innerHTML = `<p class="empty">${esc(text || 'No data for these nodes in this window yet.')}</p>`; }
export function kpis(parent, items) {
  const el = document.createElement('div'); el.className = 'kpis';
  el.innerHTML = items.map((k) => `<div class="kpi ${k.cls || ''}"><div class="k-label">${esc(k.label)}</div><div class="k-val">${k.value}<small>${esc(k.unit || '')}</small></div>${k.note ? `<div class="k-note">${k.note}</div>` : ''}</div>`).join('');
  parent.appendChild(el);
  return el;
}
export function grid(parent) { const g = document.createElement('div'); g.className = 'grid'; parent.appendChild(g); return g; }
