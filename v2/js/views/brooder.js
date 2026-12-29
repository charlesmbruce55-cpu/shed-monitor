// BROODER SHED (chicks): Now, Warmth, Air, Across the shed and Quality control.
// Everything is judged against the target for the chicks' age (../chick.js), not the layer limits.
import * as C from '../core.js';
import * as K from '../chick.js';
import { lineChart, barChart, fmt, fmtAge, fmtDateTime, fmtShortDate, esc, BAND_FILL } from '../charts.js';
import { card, grid, kpis, timeSeries, seriesCsv, winFrom, dailyFrom, startMs, selectedNodes, nodeColor, nodeName, empty, RES_LABEL, isVent, isOutside, inShed, ZONES, zoneKey } from './common.js';
import { drawPlan } from './brooderplan.js';
import { profile, colorProfile } from './heat.js';

const GREEN = '#2e9e5b';
const signed = (v, d = 1) => (v === null || v === undefined || !isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d));
const pill = (lv) => (lv ? `<span class="pill" style="background:${K.LEVELS[lv].color};color:#fff">${K.LEVELS[lv].label}</span>` : '');
const cfgOf = (ctx) => ctx.store.cfg;
// map colours centred on today's target, so the middle colour always means "about right"
const mapRange = (ctx) => { const tg = K.targetAt(ctx.store.cfg, ctx.now); return { temp: tg ? [tg.mid - 6, tg.mid + 6] : [20, 40], rh: [20, 80], co2: [400, 2500] }; };
const targetText = (ctx) => { const tg = K.targetAt(ctx.store.cfg, ctx.now); return tg ? `${tg.lo}–${tg.hi} °C` : ''; };
const posOf = (n, on) => (n.waiting && on ? 'Position to come' : n.position || '');
const noDate = '<p class="note tip">The chicks’ arrival date isn’t set, so nothing is marked too hot or too cold. Set <code>chicksDay1</code> in <code>v2/config.json</code>.</p>';

function heading(root, ctx) {
  const tg = K.targetAt(cfgOf(ctx), ctx.now);
  root.insertAdjacentHTML('beforeend', `<div class="agebar"><b>${esc(K.ageText(cfgOf(ctx), ctx.now))}</b>${tg ? `<span>Target ${tg.before ? 'before they arrive' : 'today'}: <b>${tg.lo}–${tg.hi} °C</b> at chick level · humidity ${K.RH.lo}–${K.RH.hi} %</span>` : ''}</div>`);
  if (!tg) root.insertAdjacentHTML('beforeend', noDate);
  return tg;
}

// The big number: plain average of the latest reading at every node inside the shed (same figures as the tiles below).
// The outside node and any node that has gone quiet are left out; the coldest and hottest are shown because an average can hide a cold spot.
const isOld = (n, r, t) => t - (r.recv || r.t) > (3 * (+n.interval_min || 10) + 10) * 60000;
function averageNow(ctx, nodes, latest, t) {
  const tg = K.targetAt(cfgOf(ctx), t), inside = nodes.filter((n) => inShed(n) && latest.has(n.node)).map((n) => ({ n, r: latest.get(n.node) }));
  const use = inside.filter(({ n, r }) => !isOld(n, r, t) && r.temp !== null && isFinite(r.temp)).sort((a, b) => a.r.temp - b.r.temp);
  if (!use.length) return '<div class="avgnow"><div class="a-label">Average temperature in the shed now</div><div class="a-big"><b>—</b></div><div class="a-sub">No recent readings from inside the shed. Check the shed by hand.</div></div>';
  const avg = +(use.reduce((s, x) => s + x.r.temp, 0) / use.length).toFixed(1), lv = K.levelOf(avg, tg), off = K.offBy(avg, tg);
  const name = (x) => esc(nodeName(ctx, x.n.node)), lo = use[0], hi = use[use.length - 1], quiet = inside.length - use.length;
  const newest = Math.max(...use.map((x) => x.r.recv || x.r.t));
  const line = tg ? `Target ${tg.lo}–${tg.hi} °C${tg.before ? ' before the chicks arrive' : ''}${off ? ` · <b>${Math.abs(off).toFixed(1)} °C ${off < 0 ? 'below' : 'above'} target</b>` : ''}` : '';
  return `<div class="avgnow" style="--lv:${lv ? K.LEVELS[lv].color : '#8a8577'}"><div class="a-label">Average temperature in the shed now</div>
    <div class="a-big"><b>${avg.toFixed(1)}</b><span>°C</span>${pill(lv)}</div>${line ? `<div class="a-line">${line}</div>` : ''}
    <div class="a-sub">${use.length > 1 ? `Coldest: ${name(lo)} ${fmt(lo.r.temp)} °C · Hottest: ${name(hi)} ${fmt(hi.r.temp)} °C · ` : ''}${use.length} sensor${use.length > 1 ? 's' : ''} inside · updated ${fmtAge(newest, t)}${quiet ? ` · ${quiet} not reporting, left out` : ''}</div></div>`;
}

// ---------------------------------------------------------------- NOW
let mapMetric = 'temp';
export const now = { render(root, ctx) {
  const { store } = ctx, t = ctx.now, cfg = cfgOf(ctx), nodes = store.nodeList(), start = startMs(ctx);
  const latest = store.latest(), outside = new Set(nodes.filter(isOutside).map((n) => n.node));
  const kit = store.alerts(t, start).filter((a) => !/^(Heat stress|CO₂ high)/.test(a.title));
  const stale = new Set(kit.filter((a) => /^No reading/.test(a.title)).map((a) => a.node));
  const alerts = [];
  latest.forEach((r, n) => { if (!outside.has(n) && !stale.has(n)) alerts.push(...K.chickAlerts(cfg, r, t)); });
  alerts.push(...kit);
  const ord = { bad: 0, warn: 1, info: 2 }; alerts.sort((a, b) => ord[a.level] - ord[b.level] || a.node - b.node);
  const bad = alerts.filter((a) => a.level === 'bad').length, warn = alerts.filter((a) => a.level === 'warn').length;
  const waiting = nodes.filter((n) => n.waiting && !latest.has(n.node)), expected = nodes.length - waiting.length;
  // Just opened with an old saved copy: say so, instead of raising alarms about readings that are on their way
  if (!store.live && !store.lastError && !Array.from(latest.values()).some((r) => !isOld(store.meta(r.node) || {}, r, t))) {
    root.insertAdjacentHTML('beforeend', '<div class="avgnow"><div class="a-label">Average temperature in the shed now</div><div class="a-big"><b style="font-size:34px;line-height:1.3">Loading the latest readings…</b></div><div class="a-sub">This can take up to half a minute.</div></div>');
    return;
  }
  root.insertAdjacentHTML('beforeend', averageNow(ctx, nodes, latest, t));
  root.insertAdjacentHTML('beforeend', `<div class="banner ${bad ? 'bad' : warn ? 'warn' : 'ok'}"><div><b>${bad || warn ? `${bad + warn} thing${bad + warn > 1 ? 's' : ''} need${bad + warn > 1 ? '' : 's'} attention` : 'All good'}</b><span>${latest.size} of ${expected} nodes reporting${waiting.length ? ' · ' + waiting.map((n) => esc(n.name)).join(', ') + ' waiting for power' : ''}</span></div></div>`);
  const tg = heading(root, ctx);

  const tiles = document.createElement('div'); tiles.className = 'tiles'; root.appendChild(tiles);
  nodes.forEach((n) => {
    const r = latest.get(n.node), color = nodeColor(ctx, n.node), name = esc(nodeName(ctx, n.node));
    if (!r) { tiles.insertAdjacentHTML('beforeend', `<div class="tile" style="--c:${color}"><div class="t-head"><span class="t-name">${name}</span><span class="t-age stale">not on yet</span></div><div class="pos">${esc(n.position || '')}</div></div>`); return; }
    const old = isOld(n, r, t), out = outside.has(n.node);
    const rows = [['Humidity', fmt(r.rh, 0) + ' %']];
    if (n.type === 'vent') rows.push(['CO₂', r.co2 === null ? '—' : Math.round(r.co2).toLocaleString() + ' ppm'], ['Airflow', r.wind === null ? '—' : fmt(r.wind, 2) + ' m/s'], ['Power', (r.flags || '').indexOf('P') >= 0 ? '<b style="color:var(--danger)">battery (cut)</b>' : 'mains']);
    else rows.push(['Battery', fmt(r.batt, 2) + ' V']);
    rows.push(['Signal', r.rssi === null ? '—' : `<span${r.rssi < C.LIMITS.rssi.weak ? ' style="color:var(--bad);font-weight:600"' : ''}>${Math.round(r.rssi)} dBm</span>`]);
    tiles.insertAdjacentHTML('beforeend', `<div class="tile" style="--c:${color}">
      <div class="t-head"><span class="t-name">${name}</span><span class="t-age ${old ? 'stale' : ''}" title="${esc(fmtDateTime(r.recv || r.t))}">${fmtAge(r.recv || r.t, t)}</span></div>
      <div class="pos">${esc(posOf(n, true))}</div>
      <div class="t-big"><b>${fmt(r.temp)}</b><span class="muted">°C</span>${out ? '' : pill(K.levelOf(r.temp, tg))}</div>
      <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div>`);
  });

  const g = grid(root);
  const ab = card(g, { title: 'Needs attention', png: false });
  ab.innerHTML = alerts.length ? '<ul class="alerts">' + alerts.map((a) => `<li class="${a.level}"><span class="ic"></span><div><b>${esc(nodeName(ctx, a.node))}:</b> ${esc(a.title)}</div><div class="fix">${esc(a.fix)}</div></li>`).join('') + '</ul>' : '<p class="empty">Nothing to do. Every node is reporting and the shed is on target.</p>';

  livePlan(card(g, { title: 'Shed map', sub: 'seen from above · colours are estimated between the four inside sensors · slide back through the last 24 hours' }), ctx, nodes, latest);

  // ---- the last 24 hours at a glance ----
  const c24 = Object.assign({}, ctx, { state: Object.assign({}, ctx.state, { win: '24h', nodes: new Set(nodes.map((n) => n.node)) }) });
  tempCard(g, c24, 'Last 24 hours', false);
} };

// The plan with a slider over the last 24 hours (half-hour steps; the right-hand end is the latest reading).
const STEPS24 = 48;
let planTimer = null, planAt = null;                    // planAt: the moment shown (null = now), kept when the page redraws each minute
function livePlan(body, ctx, nodes, latest) {
  const wasPlaying = planTimer !== null; clearInterval(planTimer); planTimer = null;
  const t1 = ctx.now, by = new Map(nodes.map((n) => [n.node, []]));
  ctx.store.rawSince(t1 - 25.5 * C.HOUR_MS).forEach((r) => { if (by.has(r.node)) by.get(r.node).push(r); });
  let i = planAt === null ? STEPS24 : Math.max(0, Math.min(STEPS24 - 1, Math.round(STEPS24 - (t1 - planAt) / (30 * 60000))));
  const at = (k) => (k === STEPS24 ? t1 : t1 - (STEPS24 - k) * 30 * 60000);
  // the last reading at or before that moment, if it is no more than 40 min old
  const recAt = (n, k) => { if (k === STEPS24) { const r = latest.get(n); return r && !isOld(ctx.store.meta(n) || {}, r, t1) ? r : null; } const t = at(k), a = by.get(n); let x = null; for (const r of a) { if (r.t <= t) x = r; else break; } return x && t - x.t <= 40 * 60000 ? x : null; };
  const draw = () => {
    planAt = i === STEPS24 ? null : at(i);
    const o = {}, recs = nodes.map((n) => [n, recAt(n.node, i)]); recs.forEach(([n, r]) => { o[n.node] = r ? r[mapMetric] : null; });
    // Vent 1 hangs beside the extraction fan: moving air there = fan running; both vents on battery = no mains
    const v1 = recAt(1, i), cut = recs.filter(([n, r]) => n.type === 'vent' && r).map(([, r]) => (r.flags || '').indexOf('P') >= 0), fan = !v1 ? null : cut.length > 1 && cut.every(Boolean) ? 'cut' : v1.wind === null ? null : v1.wind < 0.06 ? 'off' : 'on';
    drawPlan(body, ctx, o, { metric: mapMetric, metrics: ['temp', 'rh', 'co2'], range: mapRange(ctx)[mapMetric], target: targetText(ctx), fan, onMetric: (k) => { mapMetric = k; draw(); },
      foot: `<div class="playrow"><button class="mini" data-play aria-label="Play the last 24 hours">${planTimer ? 'Pause' : 'Play 24 h'}</button><input type="range" min="0" max="${STEPS24}" value="${i}" aria-label="Time"><b>${i === STEPS24 ? 'Now' : fmtDateTime(at(i))}</b></div>` });
    const sl = body.querySelector('input[type=range]');
    sl.addEventListener('input', () => { stop(); i = +sl.value; draw(); body.querySelector('input[type=range]').focus(); });
    body.querySelector('[data-play]').addEventListener('click', () => { if (planTimer) { stop(); draw(); return; } if (i >= STEPS24) i = 0; play(); draw(); });
  };
  const stop = () => { clearInterval(planTimer); planTimer = null; };
  const play = () => { const me = planTimer = setInterval(() => { if (!body.isConnected) { clearInterval(me); if (planTimer === me) planTimer = null; return; } i++; if (i >= STEPS24) { i = STEPS24; stop(); } draw(); }, 350); };
  if (wasPlaying && i < STEPS24) play();
  draw();
}

// ---- temperature chart with the target as a green band that steps down with age ----
function tempCard(g, ctx, title, outsideModel) {
  const cfg = cfgOf(ctx), ts = timeSeries(ctx, { field: 'temp', stat: 'mean', dailyCol: 'temp_mean' });
  const b = card(g, { title, sub: `${RES_LABEL[ts.res]} · green band: the target for the chicks’ age`, wide: true, csv: seriesCsv(ts, '°C') });
  if (!ts.series.length) { empty(b); return; }
  let between = null;
  const series = ts.series.map((s) => (isOutside(ctx.store.meta(s.node) || {}) ? Object.assign(s, { dash: [6, 4], color: '#444' }) : s));
  if (outsideModel) {
    const vals = ts.xs.map((t) => { const w = ctx.store.weather.get(C.hourStart(t)); return w && t <= ctx.now ? w.temp : null; });
    if (vals.some((v) => v !== null)) series.push({ label: 'outside (weather model)', color: '#7a7a7a', dash: [3, 4], values: vals, spanGaps: true });
  }
  if (K.dayOf(cfg, ctx.now) !== null) {
    const tg = ts.xs.map((t) => K.targetAt(cfg, t));
    between = [series.length + 1, series.length, 'rgba(46,158,91,0.20)'];
    series.push({ label: 'target from', color: GREEN, width: 1, values: tg.map((x) => x.lo), points: false }, { label: 'target to', color: GREEN, width: 1, values: tg.map((x) => x.hi), points: false });
  }
  lineChart(b, { xs: ts.xs, xDays: ts.res === 'daily', series, height: 300, unit: '°C', between });
}

// time inside / outside the target, from the hourly averages
function tally(ctx, nodes, from) {
  const cfg = cfgOf(ctx), set = new Set(nodes.map((n) => n.node)), per = new Map(), byDay = new Map();
  const zero = () => ({ cold: 0, cool: 0, ok: 0, warm: 0, hot: 0, n: 0, off: 0, dev: [] });
  ctx.store.hourlySince(from).forEach((b) => {
    if (!set.has(b.node) || !b.v.temp.n) return;
    const tg = K.targetAt(cfg, b.hour); if (!tg || tg.before) return;         // the empty shed is not judged
    const lv = K.levelOf(b.v.temp.mean, tg), d = C.farmDate(b.hour);
    [[per, b.node], [byDay, d]].forEach(([m, k]) => { if (!m.has(k)) m.set(k, zero()); const o = m.get(k); o[lv]++; o.n++; o.off += Math.abs(K.offBy(b.v.temp.mean, tg)); o.dev.push(b.v.temp.mean - tg.mid); });
  });
  return { per, byDay };
}
const beforeText = 'Fills in once the chicks are in the shed.';

// ---------------------------------------------------------------- WARMTH
export const warmth = { render(root, ctx) {
  const tg = heading(root, ctx), from = winFrom(ctx), nodes = selectedNodes(ctx, inShed);
  const { per, byDay } = tally(ctx, nodes, from);
  const all = Array.from(per.values()), n = all.reduce((s, o) => s + o.n, 0), share = (ks) => (n ? 100 * all.reduce((s, o) => s + ks.reduce((q, k) => q + o[k], 0), 0) / n : null);
  const on = share(['ok']), cold = share(['cold', 'cool']), hot = share(['warm', 'hot']);
  kpis(root, [
    { label: 'Time on target', value: fmt(on, 0), unit: '%', cls: on === null ? '' : on >= 80 ? 'good' : on >= 50 ? 'warn' : 'bad', note: 'share of node-hours, nodes inside the shed' },
    { label: 'Too cold', value: fmt(cold, 0), unit: '%', cls: cold > 10 ? 'bad' : cold ? 'warn' : '', note: 'any amount below the target' },
    { label: 'Too hot', value: fmt(hot, 0), unit: '%', cls: hot > 10 ? 'bad' : hot ? 'warn' : '', note: 'any amount above the target' },
    { label: 'Next step down', value: tg && !tg.before && tg.until < 900 ? `day ${tg.until + 1}` : '—', unit: '', note: tg && !tg.before && tg.until < 900 ? (() => { const s = K.STEPS.find((x) => x.from === tg.until + 1); return `target becomes ${s.lo}–${s.hi} °C`; })() : '' }
  ]);
  const g = grid(root);
  tempCard(g, ctx, 'Temperature against the target', true);

  const dates = Array.from(byDay.keys()).sort();
  const b2 = card(g, { title: 'Hours per day on target, too cold, too hot', sub: 'average over the selected nodes inside the shed',
    csv: () => ({ header: ['farm_date'].concat(K.LEVEL_ORDER), rows: dates.map((d) => [d].concat(K.LEVEL_ORDER.map((k) => +(24 * byDay.get(d)[k] / byDay.get(d).n).toFixed(2)))) }) });
  if (dates.length) barChart(b2, { labels: dates.map(fmtShortDate), stacked: true, unit: 'h', height: 230, stacks: K.LEVEL_ORDER.map((k) => ({ label: K.LEVELS[k].label, color: K.LEVELS[k].color, values: dates.map((d) => { const o = byDay.get(d), hrs = o.n / Math.max(1, nodes.length); return o[k] / o.n * Math.min(24, hrs); }) })) });
  else empty(b2, beforeText);

  const rh = timeSeries(ctx, { field: 'rh', stat: 'mean', dailyCol: 'rh_mean' });
  const b3 = card(g, { title: 'Humidity', sub: `${RES_LABEL[rh.res]} · green band: ${K.RH.lo}–${K.RH.hi} %`, csv: seriesCsv(rh, '%') });
  if (rh.series.length) lineChart(b3, { xs: rh.xs, series: rh.series, height: 230, unit: '%', decimals: 0, bands: [{ lo: K.RH.lo, hi: K.RH.hi, color: 'rgba(46,158,91,0.14)' }] }); else empty(b3);

  // ---- inside minus outside: how much warmth the heating and the building add ----
  const outs = ctx.store.nodeList().filter(isOutside), inSet = new Set(nodes.map((x) => x.node)), h = new Map();
  ctx.store.hourlySince(from).forEach((b) => { if (!b.v.temp.n) return; const o = h.get(b.hour) || { i: [], o: [] }; if (inSet.has(b.node)) o.i.push(b.v.temp.mean); else if (outs.some((x) => x.node === b.node)) o.o.push(b.v.temp.mean); h.set(b.hour, o); });
  const hs = Array.from(h.keys()).filter((k) => h.get(k).i.length && h.get(k).o.length).sort((a, b) => a - b), gap = hs.map((k) => C.mean(h.get(k).i) - C.mean(h.get(k).o));
  const b4 = card(g, { title: 'How much warmer is it inside than outside?', sub: 'average of the inside nodes minus the outside node · shows how well the shed holds its heat', csv: () => ({ header: ['hour_utc', 'inside_minus_outside_c'], rows: hs.map((k, i) => [C.isoUtc(k), +gap[i].toFixed(2)]) }) });
  if (hs.length) lineChart(b4, { xs: hs, height: 230, unit: '°C', series: [{ label: 'inside − outside', color: '#D55E00', values: gap, fill: 'rgba(213,94,0,0.10)' }], hlines: [{ y: 0, color: '#888', label: 'same as outside' }] });
  else empty(b4, 'Needs the outside node and at least one inside node in the same hour.');

  const b5 = card(g, { title: 'Target by age', sub: 'temperature at chick level', png: false, wide: true, csv: () => ({ header: ['from_day', 'to_day', 'low_c', 'high_c'], rows: K.STEPS.map((s) => [s.from, s.to > 900 ? '' : s.to, s.lo, s.hi]) }),
    note: 'Up to day 21: cage brooding table from a commercial layer guide, ±1 °C, which agrees with Hy-Line Brown (33–36 °C on arrival). From day 22: ISA Brown rearing table. The chicks are the best thermometer: huddled together means cold, spread out and panting means hot.' });
  const day = K.dayOf(cfgOf(ctx), ctx.now);
  b5.innerHTML = `<div class="tablewrap"><table class="t steps"><thead><tr><th>Day</th>${K.STEPS.map((s) => `<th>${s.to > 900 ? s.from + '+' : s.from + '–' + s.to}</th>`).join('')}</tr></thead><tbody><tr><td>°C</td>${K.STEPS.map((s) => `<td${day !== null && Math.max(1, day) >= s.from && Math.max(1, day) <= s.to ? ' class="hl"' : ''}>${s.lo}–${s.hi}</td>`).join('')}</tr></tbody></table></div>`;
} };

// ---------------------------------------------------------------- AIR
export const air = { render(root, ctx) {
  heading(root, ctx);
  const vents = selectedNodes(ctx, isVent), set = new Set(vents.map((n) => n.node)), from = winFrom(ctx);
  if (!vents.length) { root.insertAdjacentHTML('beforeend', '<p class="empty">Select Vent 1 or Vent 2 above to see CO₂ and airflow.</p>'); return; }
  const hourly = ctx.store.hourlySince(from).filter((b) => set.has(b.node));
  let s = 0, n = 0, mx = null, over = 0, rows = 0, ws = 0, wn = 0;
  hourly.forEach((b) => { rows += b.c.rows; over += b.c.co2Over; if (b.v.co2.n) { s += b.v.co2.mean * b.v.co2.n; n += b.v.co2.n; mx = Math.max(mx || 0, b.v.co2.max); } if (b.v.wind.n) { ws += b.v.wind.mean * b.v.wind.n; wn += b.v.wind.n; } });
  kpis(root, [
    { label: 'Mean CO₂', value: n ? Math.round(s / n).toLocaleString() : '—', unit: 'ppm', note: 'outdoor air is about 425' },
    { label: 'Highest CO₂', value: mx === null ? '—' : Math.round(mx).toLocaleString(), unit: 'ppm', cls: mx > K.CO2.limit ? 'bad' : mx > K.CO2.isa ? 'warn' : mx === null ? '' : 'good', note: 'aim to stay under 2,500; limit 3,000' },
    { label: 'Time above 3,000 ppm', value: rows ? fmt(100 * over / rows, 1) : '—', unit: '%', cls: over ? 'bad' : rows ? 'good' : '' },
    { label: 'Mean airflow', value: wn ? fmt(ws / wn, 2) : '—', unit: 'm/s', note: 'young chicks: below 0.15 m/s, or they feel a draught' }
  ]);
  const g = grid(root);
  const c = timeSeries(ctx, { field: 'co2', stat: 'mean', dailyCol: 'co2_mean', nodes: vents });
  const b1 = card(g, { title: 'CO₂', sub: `${RES_LABEL[c.res]} · a closed, heated shed with little fresh air pushes this up`, wide: true, csv: seriesCsv(c, 'ppm'), note: zoneKey('co2') });
  if (c.series.length) lineChart(b1, { xs: c.xs, series: c.series, height: 270, unit: 'ppm', decimals: 0, yMin: 0, bands: ZONES.co2, hlines: [{ y: 3000, color: '#c62828', label: '3,000 ppm limit', keepInView: true }, { y: 425, color: '#888', label: 'outdoor ~425' }] }); else empty(b1);
  const w = timeSeries(ctx, { field: 'wind', stat: 'mean', dailyCol: 'wind_mean', nodes: vents });
  const b2 = card(g, { title: 'Airflow', sub: `${RES_LABEL[w.res]} · for young chicks, less is better`, csv: seriesCsv(w, 'm/s') });
  if (w.series.length) lineChart(b2, { xs: w.xs, series: w.series, height: 230, unit: 'm/s', decimals: 2, yMin: 0, hlines: [{ y: K.DRAUGHT, color: '#e8710a', label: '0.15 m/s: draught', keepInView: true }] }); else empty(b2);
  const p = colorProfile(ctx, profile(hourly, vents, 'co2'));
  const b3 = card(g, { title: 'CO₂ through the average day', sub: 'mean of each farm hour · is it worst at night, when the shed is shut?' });
  if (p.series.length) lineChart(b3, { xs: p.xs, xTime: false, xIncrs: [1, 2, 3, 4, 6], xFmt: (v) => String(v).padStart(2, '0') + ':00', series: p.series.map((x) => Object.assign(x, { points: true })), height: 230, unit: 'ppm', decimals: 0 }); else empty(b3);
} };

// ---------------------------------------------------------------- ACROSS THE SHED
let mapW = 'temp', mapPart = 'all';
export const shed = { render(root, ctx) {
  heading(root, ctx);
  const from = winFrom(ctx), nodes = selectedNodes(ctx, inShed), { per } = tally(ctx, nodes, from), g = grid(root);
  const hourly = ctx.store.hourlySince(from), avg = (nd, k) => { let s = 0, n = 0, mn = null, mx = null; hourly.forEach((b) => { const v = b.v[k]; if (b.node === nd && v.n) { s += v.mean * v.n; n += v.n; mn = mn === null ? v.min : Math.min(mn, v.min); mx = mx === null ? v.max : Math.max(mx, v.max); } }); return n ? { mean: s / n, min: mn, max: mx } : null; };
  const rows = nodes.map((n) => ({ n, t: avg(n.node, 'temp'), rh: avg(n.node, 'rh'), o: per.get(n.node) })).filter((r) => r.t);
  const house = C.mean(rows.map((r) => r.t.mean)); rows.sort((a, b) => b.t.mean - a.t.mean);
  const tb = card(g, { title: 'Positions ranked', sub: 'warmest first', wide: true, png: false, csv: () => ({ header: ['node', 'position', 'tier', 'mean_c', 'vs_shed_c', 'min_c', 'max_c', 'on_target_pct', 'too_cold_pct', 'too_hot_pct', 'mean_rh'], rows: rows.map((r) => [r.n.name, r.n.position, r.n.tier || '', +r.t.mean.toFixed(2), +(r.t.mean - house).toFixed(2), r.t.min, r.t.max].concat(r.o ? [r.o.ok, r.o.cold + r.o.cool, r.o.warm + r.o.hot].map((x) => +(100 * x / r.o.n).toFixed(1)) : ['', '', ''], [r.rh ? +r.rh.mean.toFixed(1) : ''])) }) });
  const pc = (r, ks) => (r.o ? Math.round(100 * ks.reduce((s, k) => s + r.o[k], 0) / r.o.n) + ' %' : '—');
  tb.innerHTML = rows.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Node</th><th>Position</th><th>Height</th><th>Mean °C</th><th>vs shed</th><th>Min</th><th>Max</th><th>On target</th><th>Too cold</th><th>Too hot</th><th>Humidity</th></tr></thead><tbody>${rows.map((r) => `<tr><td><span style="color:${nodeColor(ctx, r.n.node)}">●</span> ${esc(nodeName(ctx, r.n.node))}</td><td class="left">${esc(posOf(r.n, true))}</td><td>${esc(r.n.tier || '—')}</td><td>${fmt(r.t.mean)}</td><td>${signed(r.t.mean - house)}</td><td>${fmt(r.t.min)}</td><td>${fmt(r.t.max)}</td><td>${pc(r, ['ok'])}</td><td>${pc(r, ['cold', 'cool'])}</td><td>${pc(r, ['warm', 'hot'])}</td><td>${r.rh ? fmt(r.rh.mean, 0) + ' %' : '—'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">No readings in this window yet.</p>';

  const mb = card(g, { title: 'Shed map: averages', sub: 'mean over the selected window · night = 20:00–06:00, day = 09:00–17:00 · colours are estimated between the sensors' });
  const inPart = { all: () => true, day: (h) => h >= 9 && h < 17, night: (h) => h >= 20 || h < 6 };
  const draw = () => {
    const o = {}, sum = {}; hourly.forEach((b) => { const v = b.v[mapW]; if (!v || !v.n || !inPart[mapPart](C.farmHour(b.hour))) return; const q = sum[b.node] = sum[b.node] || [0, 0]; q[0] += v.mean * v.n; q[1] += v.n; });
    ctx.store.nodeList().forEach((n) => { o[n.node] = sum[n.node] ? sum[n.node][0] / sum[n.node][1] : null; });
    drawPlan(mb, ctx, o, { metric: mapW, metrics: ['temp', 'rh', 'co2'], range: mapRange(ctx)[mapW], target: targetText(ctx), fan: null, onMetric: (k) => { mapW = k; draw(); },
      foot: from < Date.parse('2026-12-26T09:40:00Z') ? '<p class="note">Vent 2 may have hung somewhere else before 11:40 on 26 Dec, so longer windows may mix two spots. CO₂ is measured only at the two vent nodes.</p>' : '',
      extra: `<div class="seg" data-g="p">${[['all', 'All hours'], ['day', 'Day'], ['night', 'Night']].map(([k, l]) => `<button data-p="${k}" aria-pressed="${k === mapPart}">${l}</button>`).join('')}</div>` });
    mb.querySelector('[data-g="p"]').addEventListener('click', (e) => { const k = e.target.dataset.p; if (k) { mapPart = k; draw(); } });
  }; draw();

  const set = new Set(nodes.map((n) => n.node)), bh = new Map();
  hourly.forEach((b) => { if (set.has(b.node) && b.v.temp.n) { const a = bh.get(b.hour) || []; a.push(b.v.temp.mean); bh.set(b.hour, a); } });
  const hs = Array.from(bh.keys()).filter((h) => bh.get(h).length > 1).sort((a, b) => a - b), sp = hs.map((h) => Math.max(...bh.get(h)) - Math.min(...bh.get(h)));
  const sb = card(g, { title: 'How even is the warmth?', sub: 'warmest minus coolest node each hour · chicks in a cage can’t move to a better spot, so smaller is better', csv: () => ({ header: ['hour_utc', 'spread_c'], rows: hs.map((h, i) => [C.isoUtc(h), +sp[i].toFixed(2)]) }) });
  if (hs.length) lineChart(sb, { xs: hs, series: [{ label: 'spread', color: '#7a5195', values: sp, fill: 'rgba(122,81,149,0.12)' }], height: 230, unit: '°C', yMin: 0 }); else empty(sb, 'Needs at least two inside nodes with readings in the same hour.');
} };

// ---------------------------------------------------------------- QUALITY CONTROL
let sel = null;
export const quality = { render(root, ctx) {
  heading(root, ctx);
  const nodes = selectedNodes(ctx, inShed), cfg = cfgOf(ctx); if (!nodes.length) { empty(root); return; }
  if (!nodes.some((n) => n.node === sel)) sel = 0;
  const bar = document.createElement('div'); bar.className = 'row';
  bar.innerHTML = `<label>Show <select id="qn"><option value="0">Shed average</option>${nodes.map((n) => `<option value="${n.node}" ${n.node === sel ? 'selected' : ''}>${esc(nodeName(ctx, n.node))}</option>`).join('')}</select></label><span class="muted" style="font-size:12.5px">Measured as °C away from the middle of the target, because the target itself moves with age</span>`;
  root.appendChild(bar); bar.querySelector('#qn').addEventListener('change', (e) => { sel = +e.target.value; ctx.rerender(); });
  const set = new Set(sel ? [sel] : nodes.map((n) => n.node)), today = C.farmDate(ctx.now), hours = new Map();
  ctx.store.hourlySince(Math.min(winFrom(ctx), dailyFrom(ctx))).forEach((b) => { if (!set.has(b.node) || !b.v.temp.n) return; const tg = K.targetAt(cfg, b.hour); if (!tg || tg.before) return; const a = hours.get(b.hour) || []; a.push({ d: b.v.temp.mean - tg.mid, half: (tg.hi - tg.lo) / 2 }); hours.set(b.hour, a); });
  const hh = Array.from(hours.keys()).sort((a, b) => a - b).map((h) => ({ h, d: C.mean(hours.get(h).map((x) => x.d)), half: hours.get(h)[0].half }));
  const day = new Map(); hh.forEach((x) => { const k = C.farmDate(x.h); if (!day.has(k)) day.set(k, []); day.get(k).push(x.d); });
  const pts = Array.from(day.keys()).filter((k) => k < today && day.get(k).length >= 20).sort(), vals = pts.map((k) => C.mean(day.get(k))), imr = C.imrChart(vals), xs = pts.map((k) => C.farmDayStartMs(k) + 12 * C.HOUR_MS);
  const g = grid(root);
  const b1 = card(g, { title: 'Control chart: daily mean, °C from target', sub: 'whole days only · 0 = exactly on target · red dots = out-of-control signals', wide: true, csv: () => ({ header: ['farm_date', 'c_from_target'], rows: pts.map((k, i) => [k, +vals[i].toFixed(3)]) }) });
  if (imr) {
    const sig = new Set(imr.signals.map((s) => s.i));
    lineChart(b1, { xs, xDays: true, height: 270, unit: '°C', decimals: 2, bands: [{ lo: -1, hi: 1, color: BAND_FILL.comfort }], series: [{ label: '°C from target', color: '#0072B2', values: vals, points: true, pointSize: 6 }, { label: 'signal', color: '#c62828', values: vals.map((v, i) => (sig.has(i) ? v : null)), points: true, pointSize: 10, width: 0 }],
      hlines: [{ y: imr.cl, color: '#333', label: 'mean ' + fmt(imr.cl, 2), dash: false }, { y: imr.ucl, color: '#c62828', label: 'UCL ' + fmt(imr.ucl, 2), keepInView: true }, { y: imr.lcl, color: '#c62828', label: 'LCL ' + fmt(imr.lcl, 2), keepInView: true }, { y: 0, color: GREEN, label: 'target', keepInView: true }] });
  } else empty(b1, 'Needs at least 3 whole days with chicks in the shed.');
  const from = winFrom(ctx), hv = hh.filter((x) => x.h >= from).map((x) => x.d), cap = C.capability(hv, -1, 1);
  const b2 = card(g, { title: 'Can the shed hold the target?', sub: 'hourly averages · limits: ±1 °C around the middle of the target', csv: () => ({ header: ['c_from_target'], rows: hv.map((v) => [+v.toFixed(3)]) }), png: false });
  if (cap) b2.innerHTML = `<div class="kpis"><div class="kpi ${cap.ppk >= 1.33 ? 'good' : cap.ppk >= 1 ? 'warn' : 'bad'}"><div class="k-label">Ppk</div><div class="k-val">${fmt(cap.ppk, 2)}</div><div class="k-note">1.33 or more is comfortably capable</div></div><div class="kpi"><div class="k-label">Outside the target</div><div class="k-val">${fmt(cap.pctOut, 0)}<small>% of hours</small></div></div><div class="kpi"><div class="k-label">Average</div><div class="k-val">${signed(cap.mean)}<small>°C from target</small></div><div class="k-note">spread ± ${fmt(cap.sd, 2)} °C · n = ${cap.n} hours</div></div></div>`;
  else empty(b2, beforeText);
  const hr = Array.from({ length: 24 }, () => []); hh.filter((x) => x.h >= from).forEach((x) => hr[C.farmHour(x.h)].push(x.d));
  const b3 = card(g, { title: 'When does it drift?', sub: 'average °C from target for each hour of the day' });
  if (hv.length) lineChart(b3, { xs: hr.map((_, i) => i), xTime: false, xIncrs: [1, 2, 3, 4, 6], xFmt: (v) => String(v).padStart(2, '0') + ':00', height: 230, unit: '°C', decimals: 2, bands: [{ lo: -1, hi: 1, color: BAND_FILL.comfort }], series: [{ label: '°C from target', color: '#0072B2', values: hr.map((a) => (a.length ? C.mean(a) : null)), points: true }], hlines: [{ y: 0, color: GREEN, label: 'target', keepInView: true }] }); else empty(b3, beforeText);
  root.insertAdjacentHTML('beforeend', '<p class="note">Method: individuals chart, σ̂ = MR̄/1.128; signals are a point beyond 3σ̂, or 9 days in a row on one side. Ppk uses the overall spread of the hourly averages.</p>');
} };
