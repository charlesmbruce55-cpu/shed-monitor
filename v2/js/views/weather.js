// OUTSIDE vs SHED: how much warmer (or cooler) the shed runs than outside, what tonight and tomorrow
// look like inside the shed, and the model behind it (for the dissertation).
import * as C from '../core.js';
import { lineChart, scatter, fmt, fmtTime, fmtDay, esc } from '../charts.js';
import { card, grid, kpis, winFrom, startMs, selectedNodes, nodeName, nodeColor, empty, farmIso, ZONES, inShed, isOutside } from './common.js';
import { THI_BANDS } from './heat.js';

const OUT = '#7a7a7a', SHED = '#D55E00';
const hh = (h) => String(h).padStart(2, '0') + ':00';
const signed = (v, d = 1) => (v === null || v === undefined || !isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d));

// shed average per hour bucket (only hours where at least half the selected nodes reported)
function shedHours(store, nodes, fromMs) {
  const set = new Set(nodes.map((n) => n.node)), need = Math.max(1, Math.ceil(nodes.length / 2));
  const by = new Map();
  store.hourlySince(fromMs).forEach((b) => {
    if (!set.has(b.node) || !b.v.temp.n) return;
    let o = by.get(b.hour); if (!o) by.set(b.hour, (o = { t: [], dew: [], thi: [], per: new Map() }));
    o.t.push(b.v.temp.mean); o.per.set(b.node, b.v.temp.mean);
    if (b.v.rh.n) { const d = C.dewPoint(b.v.temp.mean, b.v.rh.mean); if (d !== null) o.dew.push(d); }
    if (b.v.thi.n) o.thi.push(b.v.thi.mean);
  });
  const out = new Map();
  by.forEach((o, H) => { if (o.t.length >= need) out.set(H, { temp: C.mean(o.t), dew: o.dew.length ? C.mean(o.dew) : null, thi: o.thi.length ? C.mean(o.thi) : null, per: o.per }); });
  return out;
}
// hold out the last quarter of the hours, fit on the rest, and measure the error on the held-out part
function holdout(shed, W) {
  const Hs = Array.from(shed.keys()).sort((a, b) => a - b);
  if (Hs.length < C.SHED_MODEL_MIN_HOURS * 1.4) return null;
  const cut = Hs[Math.floor(Hs.length * 0.75)];
  const train = new Map(Hs.filter((H) => H < cut).map((H) => [H, shed.get(H)]));
  const m = C.fitShedModel(train, W);
  if (!m.ready) return null;
  const err = [];
  Hs.filter((H) => H >= cut).forEach((H) => { const p = C.predictShed(m, W, H), o = C.outsideForHour(W, H); if (p && o && o.past) err.push(p.temp - shed.get(H).temp); });
  if (err.length < 12) return null;
  return { rmse: Math.sqrt(C.mean(err.map((e) => e * e))), bias: C.mean(err), n: err.length };
}

export function render(root, ctx) {
  const st = ctx.store, W = st.weather, now = ctx.now;
  if (st.mode !== 'api') { root.insertAdjacentHTML('beforeend', '<p class="empty">Outside weather comes through the Sheet\'s live link. Add the link on the <a href="#data">Data</a> page.</p>'); return; }
  if (!W.size) {
    root.insertAdjacentHTML('beforeend', `<p class="empty">${st.weatherError ? 'Could not load the outside weather: ' + esc(st.weatherError) : 'No outside weather yet. In the Sheet\'s Apps Script, add the Private file and run setupWeather (see apps-script/README.md).'}</p>`);
    return;
  }
  const nodes = selectedNodes(ctx, inShed);
  const outNodes = selectedNodes(ctx, isOutside);      // a node hung outside: measured outside temperature
  if (!nodes.length) { root.insertAdjacentHTML('beforeend', '<p class="empty">Select at least one node inside the shed above.</p>'); return; }
  if (!startMs(ctx)) root.insertAdjacentHTML('beforeend', '<p class="note tip">Tip: set the installation date on the <a href="#data">Data</a> page. Until then, UK bench-test readings are being compared with the farm\'s weather, which makes the numbers below meaningless.</p>');

  const from = winFrom(ctx);
  // the model learns from everything loaded since the installation date (at least the last 8 days)
  const fitFrom = Math.max(startMs(ctx), st.firstTime());
  const shedAll = shedHours(st, nodes, fitFrom);
  const model = C.fitShedModel(shedAll, W);
  const shedWin = new Map(Array.from(shedAll.entries()).filter(([H]) => H >= from));

  // ---- headline numbers ----
  let lastOut = null;
  W.forEach((w) => { if (w.kind === 'past' && w.t <= now && w.temp !== null && (!lastOut || w.t > lastOut.t)) lastOut = w; });
  const lastH = Array.from(shedWin.keys()).filter((H) => C.outsideForHour(W, H)).sort((a, b) => b - a)[0];
  const dNow = lastH ? shedWin.get(lastH).temp - C.outsideForHour(W, lastH).temp : null;
  // average day: shed minus outside by farm hour
  const prof = Array.from({ length: 24 }, () => []);
  shedWin.forEach((s, H) => { const o = C.outsideForHour(W, H); if (o && o.past) prof[C.farmHour(H)].push(s.temp - o.temp); });
  const profMean = prof.map((a) => (a.length ? C.mean(a) : null));
  let maxH = null; profMean.forEach((v, h) => { if (v !== null && (maxH === null || v > profMean[maxH])) maxH = h; });
  const nightH = 5;
  const outBand = lastOut ? C.bandOf(C.thiOf(lastOut.temp, lastOut.rh)) : null;
  kpis(root, [
    { label: 'Outside now', value: lastOut ? fmt(lastOut.temp, 1) : '—', unit: '°C', note: lastOut ? `${Math.round(lastOut.rh)} % humidity · THI ${fmt(C.thiOf(lastOut.temp, lastOut.rh), 0)} (${outBand}) · ${fmtTime(lastOut.t)}` : '' },
    { label: 'Shed vs outside', value: signed(dNow), unit: '°C', note: lastH ? `shed average ${fmt(shedWin.get(lastH).temp, 1)} °C, ${fmtTime(lastH)}–${fmtTime(lastH + C.HOUR_MS)}` : 'no matching hours yet' },
    { label: 'Daytime gain', value: maxH === null ? '—' : signed(profMean[maxH]), unit: '°C', note: maxH === null ? '' : `average at ${hh(maxH)}, the warmest-gain hour`, cls: maxH !== null && profMean[maxH] > 3 ? 'warn' : '' },
    { label: 'At night', value: profMean[nightH] === null ? '—' : signed(profMean[nightH]), unit: '°C', note: profMean[nightH] === null ? '' : `average at ${hh(nightH)}: ${profMean[nightH] >= 0 ? 'the shed holds some warmth' : 'colder than outside'}` },
    model.ready
      ? { label: 'Shed forecast error', value: '±' + fmt(model.rmse, 1), unit: '°C', note: `shed follows outside ${model.lag} h later · R² ${fmt(model.r2, 2)} from ${model.n} hours` }
      : { label: 'Shed forecast', value: 'Learning', unit: '', note: `${model.n} of ${C.SHED_MODEL_MIN_HOURS} matching hours so far` }
  ]);

  const g = grid(root);
  outlook(g, ctx, model, shedAll, W);

  // ---- shed and outside over the window ----
  const Hs = Array.from(shedWin.keys()).sort((a, b) => a - b);
  const outMeas = outNodes.map((n) => ({ n, hrs: new Map(st.hourlySince(from).filter((b) => b.node === n.node && b.v.temp.n).map((b) => [b.hour, b.v.temp.mean])) }));
  const b1 = card(g, { title: 'Shed and outside temperature', sub: 'hourly averages · thick grey = outside (weather model)' + (outMeas.length ? ' · dashed = outside, measured by ' + outMeas.map((o) => nodeName(ctx, o.n.node)).join(', ') : '') + ' · shading: blue too cold, amber/orange warm/heat stress, red danger', wide: true,
    csv: () => ({ header: ['farm_time', 'hour_utc', 'outside_c'].concat(nodes.map((n) => nodeName(ctx, n.node) + ' (C)')),
      rows: xsOf(Hs).map((H) => { const o = C.outsideForHour(W, H), s = shedWin.get(H); return [farmIso(H), C.isoUtc(H), o ? +o.temp.toFixed(2) : ''].concat(nodes.map((n) => (s && s.per.has(n.node) ? +s.per.get(n.node).toFixed(2) : ''))); }) }) });
  if (Hs.length) {
    const xs = xsOf(Hs);
    const series = nodes.map((n) => ({ label: nodeName(ctx, n.node), color: nodeColor(ctx, n.node), width: 1.2, values: xs.map((H) => { const s = shedWin.get(H); return s && s.per.has(n.node) ? s.per.get(n.node) : null; }) }))
      .filter((s) => s.values.some((v) => v !== null));
    series.push({ label: 'Outside', color: OUT, width: 3, values: xs.map((H) => { const o = C.outsideForHour(W, H); return o ? o.temp : null; }) });
    outMeas.forEach((o) => series.push({ label: nodeName(ctx, o.n.node), color: nodeColor(ctx, o.n.node), width: 2, dash: [6, 4], values: xs.map((H) => (o.hrs.has(H) ? o.hrs.get(H) : null)) }));
    lineChart(b1, { xs, series, height: 270, unit: '°C', bands: ZONES.temp });
  } else empty(b1);

  // ---- average day: shed minus outside ----
  const b2 = card(g, { title: 'How much warmer the shed is, through the day', sub: 'shed minus outside, mean of each farm hour · above 0 = warmer than outside · thick = shed average',
    csv: () => ({ header: ['farm_hour', 'shed_average_minus_outside_c'].concat(nodes.map((n) => nodeName(ctx, n.node) + ' minus outside (C)')),
      rows: profMean.map((v, h) => [h, v === null ? '' : +v.toFixed(2)].concat(nodeProfiles.map((p) => (p.values[h] === null ? '' : +p.values[h].toFixed(2))))) }) });
  const nodeProfiles = nodes.map((n) => {
    const acc = Array.from({ length: 24 }, () => []);
    shedWin.forEach((s, H) => { const o = C.outsideForHour(W, H); if (o && o.past && s.per.has(n.node)) acc[C.farmHour(H)].push(s.per.get(n.node) - o.temp); });
    return { label: nodeName(ctx, n.node), color: nodeColor(ctx, n.node), width: 1.2, values: acc.map((a) => (a.length ? C.mean(a) : null)) };
  }).filter((s) => s.values.some((v) => v !== null));
  if (profMean.some((v) => v !== null)) {
    lineChart(b2, { xs: Array.from({ length: 24 }, (_, i) => i), xTime: false, xIncrs: [1, 2, 3, 4, 6], xFmt: hh, height: 240, unit: '°C',
      series: nodeProfiles.concat([{ label: 'Shed average', color: SHED, width: 3, points: true, values: profMean }]),
      hlines: [{ y: 0, color: '#888', label: 'same as outside', dash: false, keepInView: true }] });
  } else empty(b2);

  // ---- scatter: shed against outside ----
  const lag = model.ready ? model.lag : 0;
  const pts = { day: { xs: [], ys: [] }, night: { xs: [], ys: [] } };
  shedWin.forEach((s, H) => { const o = C.outsideForHour(W, H - lag * C.HOUR_MS); if (!o || !o.past) return; const k = C.farmHour(H) >= 6 && C.farmHour(H) < 18 ? 'day' : 'night'; pts[k].xs.push(o.temp); pts[k].ys.push(s.temp); });
  const allX = pts.day.xs.concat(pts.night.xs), allY = pts.day.ys.concat(pts.night.ys);
  const lr = C.linreg(allX, allY);
  const b3 = card(g, { title: 'Shed against outside temperature', sub: `one dot per hour${lag ? `, outside taken ${lag} h earlier` : ''} · dashed = "same as outside" · solid = best straight line` + (lr ? ` (shed ≈ ${fmt(lr.a, 1)} ${lr.b < 0 ? '−' : '+'} ${fmt(Math.abs(lr.b), 2)} × outside)` : ''),
    csv: () => ({ header: ['outside_c', 'shed_average_c', 'day_or_night'], rows: ['day', 'night'].flatMap((k) => pts[k].xs.map((x, i) => [+x.toFixed(2), +pts[k].ys[i].toFixed(2), k])) }) });
  if (allX.length) {
    const lo = Math.min(...allX, ...allY), hi = Math.max(...allX, ...allY);
    const x0 = Math.min(...allX), x1 = Math.max(...allX);
    scatter(b3, { height: 260, xLabel: 'outside (°C)', yLabel: 'shed average (°C)',
      series: [{ label: 'Day 06–18', color: '#E69F00', xs: pts.day.xs, ys: pts.day.ys }, { label: 'Night', color: '#0072B2', xs: pts.night.xs, ys: pts.night.ys }],
      lines: [{ x0: lo, y0: lo, x1: hi, y1: hi, color: '#999', dash: [5, 4] }].concat(lr ? [{ x0, y0: lr.a + lr.b * x0, x1, y1: lr.a + lr.b * x1, color: SHED, width: 2 }] : []) });
  } else empty(b3);

  modelCard(g, ctx, model, shedAll, W);
  root.insertAdjacentHTML('beforeend', '<p class="note">Outside weather: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0). It is a weather model\'s estimate for the farm\'s ~10 km grid square, not a thermometer at the farm. Hours up to now are the model\'s best estimate; later hours are its forecast. It updates every hour.</p>');
}

function term(v) { return (v < 0 ? '− ' : '+ ') + fmt(Math.abs(v), 3); }
function xsOf(Hs) { const xs = []; if (!Hs.length) return xs; for (let H = Hs[0]; H <= Hs[Hs.length - 1]; H += C.HOUR_MS) xs.push(H); return xs; }

// ---- tonight / tomorrow ----
function outlook(g, ctx, model, shedAll, W) {
  const now = ctx.now, fh = C.farmHour(now), today0 = C.farmDayStartMs(C.farmDate(now)), H0 = C.hourStart(now);
  const nStart = fh < 8 ? H0 : Math.max(H0, today0 + 18 * C.HOUR_MS), nEnd = fh < 8 ? today0 + 8 * C.HOUR_MS : today0 + 32 * C.HOUR_MS;
  const dayBase = fh < 12 ? today0 : today0 + 24 * C.HOUR_MS, dayLabel = fh < 12 ? 'Today' : 'Tomorrow';
  const dStart = Math.max(H0, dayBase + 8 * C.HOUR_MS), dEnd = dayBase + 18 * C.HOUR_MS;
  const span = (a, b, f) => { const out = []; for (let H = a; H < b; H += C.HOUR_MS) { const v = f(H); if (v) out.push(Object.assign({ H }, v)); } return out; };
  const lines = [];
  let body;
  if (model.ready) {
    const night = span(nStart, nEnd, (H) => C.predictShed(model, W, H));
    const day = span(dStart, dEnd, (H) => C.predictShed(model, W, H));
    if (night.length) {
      const lo = night.reduce((a, b) => (b.temp < a.temp ? b : a));
      lines.push(`<b>${fh < 8 ? 'Rest of tonight' : 'Tonight'}:</b> shed low about <b>${fmt(lo.temp, 0)} °C</b> around ${hh(C.farmHour(lo.H))} (outside ${fmt(lo.outside.temp, 0)} °C).` +
        (lo.temp < C.LIMITS.temp.lsl ? ' <span class="warn-t">Below the 18 °C comfort band: close the curtains before dark (in a chick house: have the heating ready).</span>' : ''));
    }
    if (day.length) {
      const pk = day.filter((d) => d.thi !== null).reduce((a, b) => (!a || b.thi > a.thi ? b : a), null);
      const hot = day.filter((d) => d.thi !== null && d.thi >= C.LIMITS.thi.alert).length;
      const hiT = day.reduce((a, b) => (b.temp > a.temp ? b : a));
      if (pk) {
        const band = C.bandOf(pk.thi);
        lines.push(`<b>${dayLabel}:</b> shed high about <b>${fmt(hiT.temp, 0)} °C</b>, heat-stress index peaking at <b>${fmt(pk.thi, 0)} (${band})</b> around ${hh(C.farmHour(pk.H))}` +
          (hot ? `, about ${hot} h at THI 70 or more.` : '.') +
          (band === 'danger' || band === 'emergency' ? ` <span class="bad-t">Open the curtains early and check water, fans and sprinklers before ${hh(Math.max(8, C.farmHour(pk.H) - 2))}.</span>` : band === 'alert' ? ' <span class="warn-t">Mild heat stress: keep the curtains open and water topped up.</span>' : ''));
      }
    }
    lines.push(`<span class="muted">Shed forecast from the outside forecast and what the shed has done so far; typical error ±${fmt(model.rmse, 1)} °C.</span>`);
  } else {
    const outs = (a, b) => span(a, b, (H) => { const w = W.get(H); return w && w.temp !== null ? { temp: w.temp } : null; });
    const night = outs(nStart, nEnd), day = outs(dStart, dEnd);
    if (night.length) { const lo = night.reduce((a, b) => (b.temp < a.temp ? b : a)); lines.push(`<b>Tonight outside:</b> low about ${fmt(lo.temp, 0)} °C around ${hh(C.farmHour(lo.H))}.`); }
    if (day.length) { const hi = day.reduce((a, b) => (b.temp > a.temp ? b : a)); lines.push(`<b>${dayLabel} outside:</b> high about ${fmt(hi.temp, 0)} °C around ${hh(C.farmHour(hi.H))}.`); }
    lines.push(`<span class="muted">The shed forecast starts once there are ${C.SHED_MODEL_MIN_HOURS} hours of farm readings to learn from (${model.n} so far).</span>`);
  }
  body = card(g, { title: 'Outlook: tonight and ' + dayLabel.toLowerCase(), sub: 'farm time · past 24 h and the next 48 h · dashed = forecast · dotted line = now', wide: true, cls: 'outlook',
    csv: () => ({ header: ['farm_time', 'hour_utc', 'outside_c', 'outside_kind', 'shed_average_c', 'shed_predicted_c', 'shed_average_thi', 'shed_predicted_thi'],
      rows: xs.map((H) => { const o = C.outsideForHour(W, H), s = shedAll.get(H), p = C.predictShed(model, W, H); return [farmIso(H), C.isoUtc(H), o ? +o.temp.toFixed(2) : '', o ? (o.past ? 'past' : 'forecast') : '', s ? +s.temp.toFixed(2) : '', p ? +p.temp.toFixed(2) : '', s && s.thi !== null ? +s.thi.toFixed(1) : '', p && p.thi !== null ? +p.thi.toFixed(1) : '']; }) }) });
  const text = document.createElement('div'); text.className = 'outlook-text'; text.innerHTML = lines.map((l) => `<p>${l}</p>`).join('');
  body.appendChild(text);
  const xs = []; for (let H = H0 - 24 * C.HOUR_MS; H <= H0 + 48 * C.HOUR_MS; H += C.HOUR_MS) if (C.outsideForHour(W, H)) xs.push(H);
  if (!xs.length) return;
  const o = xs.map((H) => C.outsideForHour(W, H));
  const pastOnly = (f) => xs.map((H, i) => (o[i].past ? f(H, i) : null));
  const futOnly = (f) => xs.map((H, i) => (!o[i].past || (i + 1 < xs.length && !o[i + 1].past) ? f(H, i) : null));
  const t1 = document.createElement('div'); body.appendChild(t1);
  const series = [
    { label: 'Outside', color: OUT, width: 2.5, values: pastOnly((H, i) => o[i].temp) },
    { label: 'Outside forecast', color: OUT, width: 2.5, dash: [6, 4], values: futOnly((H, i) => o[i].temp) },
    { label: 'Shed average', color: SHED, width: 2.5, values: xs.map((H) => (shedAll.get(H) ? shedAll.get(H).temp : null)) }
  ];
  if (model.ready) series.push({ label: 'Shed forecast', color: SHED, width: 2, dash: [6, 4], values: xs.map((H) => { const p = C.predictShed(model, W, H); return p ? p.temp : null; }) });
  lineChart(t1, { xs, series, height: 240, unit: '°C', bands: ZONES.temp, vlines: [{ x: ctx.now, color: '#555', label: 'now' }] });
  if (model.ready) {
    const t2 = document.createElement('div'); t2.className = 'gap-top'; body.appendChild(t2);
    lineChart(t2, { xs, height: 200, unit: 'THI', bands: THI_BANDS, vlines: [{ x: ctx.now, color: '#555' }],
      series: [{ label: 'Shed THI', color: SHED, width: 2.5, values: xs.map((H) => (shedAll.get(H) && shedAll.get(H).thi !== null ? shedAll.get(H).thi : null)) },
        { label: 'Shed THI forecast', color: SHED, width: 2, dash: [6, 4], values: xs.map((H) => { const p = C.predictShed(model, W, H); return p ? p.thi : null; }) }] });
  }
}

// ---- the model, written out for the dissertation ----
function modelCard(g, ctx, m, shedAll, W) {
  const body = card(g, { title: 'How the shed follows the weather (model)', sub: 'least-squares fit on every matching hour since the installation date', wide: true, png: false,
    csv: () => ({ header: ['farm_time', 'hour_utc', 'shed_average_c', 'shed_average_dew_c', 'outside_c', 'outside_c_lagged', 'sun_wm2_lagged', 'wind_ms', 'predicted_c', 'residual_c'],
      rows: Array.from(shedAll.keys()).sort((a, b) => a - b).map((H) => {
        const s = shedAll.get(H), o0 = C.outsideForHour(W, H), oL = C.outsideForHour(W, H - (m.lag || 0) * C.HOUR_MS), p = C.predictShed(m, W, H);
        return [farmIso(H), C.isoUtc(H), +s.temp.toFixed(2), s.dew === null ? '' : +s.dew.toFixed(2), o0 ? +o0.temp.toFixed(2) : '', oL ? +oL.temp.toFixed(2) : '', oL && oL.solar !== null ? oL.solar : '', o0 && o0.wind !== null ? +o0.wind.toFixed(2) : '', p ? +p.temp.toFixed(2) : '', p ? +(s.temp - p.temp).toFixed(2) : ''];
      }) }) });
  if (!m.ready) { body.innerHTML = `<p class="empty">Needs ${C.SHED_MODEL_MIN_HOURS} hours where the shed and the outside weather overlap (${m.n} so far). The CSV button already gives the paired data.</p>`; return; }
  const ho = holdout(shedAll, W);
  const L = m.lag;
  body.innerHTML = `
    <p class="eq">Shed temperature = ${fmt(m.a, 2)} ${term(m.b)} × outside temperature${L ? ` (${L} h earlier)` : ''} ${term(m.c)} × sunshine per 100 W/m²${L ? ` (${L} h earlier)` : ''} ${term(m.d)} × wind (m/s)</p>
    <ul class="plain">
      <li>Each 1 °C warmer outside makes the shed about <b>${fmt(m.b, 2)} °C</b> warmer${L ? `, <b>${L} hour${L > 1 ? 's' : ''}</b> later` : ''}.</li>
      <li>Strong midday sun (about 800 W/m²) changes the shed by about <b>${signed(8 * m.c, 1)} °C</b> on top of the effect of the air temperature.</li>
      <li>Each 1 m/s of wind changes the shed by <b>${signed(m.d, 2)} °C</b>${m.d < 0 ? ' (it cools the shed)' : ''}.</li>
      <li>The shed's air is ${m.dewOffset >= 0 ? 'wetter' : 'drier'} than outside: dew point <b>${signed(m.dewOffset, 1)} °C</b>${m.dewOffset >= 0 ? ' (the birds\' breath, droppings and drinkers add moisture)' : ''}. This is used to forecast humidity and THI.</li>
      <li>Fit: R² <b>${fmt(m.r2, 3)}</b>, typical error <b>±${fmt(m.rmse, 2)} °C</b> from ${m.n} hours (${fmtDay(m.from)} to ${fmtDay(m.to)}).${ho ? ` Check on the last quarter of hours, left out of the fit: <b>±${fmt(ho.rmse, 2)} °C</b> (bias ${signed(ho.bias, 2)} °C, ${ho.n} hours).` : ''}</li>
    </ul>
    <table class="tbl small"><thead><tr><th>Delay tried</th>${m.lags.map((l) => `<th>${l.lag} h</th>`).join('')}</tr></thead>
      <tbody><tr><td>R²</td>${m.lags.map((l) => `<td${l.lag === L ? ' class="hl"' : ''}>${l.r2 === null ? '—' : fmt(l.r2, 3)}</td>`).join('')}</tr></tbody></table>
    <p class="note">Method: each shed hour (mean of the selected nodes) is paired with the outside weather for the same hour (average of the model's values at the start and end of the hour; sunshine is the mean over the hour). Delays of 0–4 h are tried and the one with the highest R² is kept. Outside values come from a weather model, not a station at the farm, so part of the error is the model's. R² above is in-sample; the held-out check shows how well it forecasts hours it has not seen.</p>`;
}
