// BROODER SHED PLAN with a heat map, drawn from Charles's sketch (29 Dec 2026). Same way up as the sketch: extraction fan and
// door at the top, hot air in at the bottom. u = 0..1 across the shed, v = 0..1 from the fan end to the heat end. Not to scale.
import { scaleColor, textOn, esc, fmt } from '../charts.js';
import { nodeColor, nodeName, isOutside } from './common.js';

const X0 = 30, X1 = 330, Y0 = 66, Y1 = 446, W = 480, H = 560, R = 17;
const X = (u) => X0 + u * (X1 - X0), Y = (v) => Y0 + v * (Y1 - Y0);
const CAGES = [[0.155, 0.42], [0.58, 0.845]], CAGE_V = [0.15, 0.9], TUBES = [0.1, 0.5, 0.885];
const UNIT = { temp: '°C', rh: '%', co2: 'ppm' }, NAME = { temp: 'Temp', rh: 'Humidity', co2: 'CO₂' };

// Colour between the sensors: weighted by distance, and faded where the nearest sensor is far away, so it never claims
// to know the unmeasured heat end.
function field(points, lo, hi) {
  const cw = 60, ch = 76, cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d'), im = g.createImageData(cw, ch), asp = (X1 - X0) / (Y1 - Y0);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    const u = (i + 0.5) / cw, v = (j + 0.5) / ch; let sw = 0, s = 0, dn = 9;
    points.forEach((p) => { const d = Math.hypot((u - p.u) * asp, v - p.v), w = 1 / (d * d + 0.0015); sw += w; s += w * p.val; dn = Math.min(dn, d); });
    const c = scaleColor(s / sw, lo, hi).match(/\d+/g).map(Number), k = 4 * (j * cw + i);
    im.data[k] = c[0]; im.data[k + 1] = c[1]; im.data[k + 2] = c[2];
    im.data[k + 3] = Math.round(248 * Math.max(0, Math.min(1, 1 - (dn - 0.2) / 0.22)));
  }
  g.putImageData(im, 0, 0); return cv.toDataURL();
}

// values: { node: number|null }; opts: metric, range, metrics, onMetric, fan ('on'|'off'|'cut'|null), extra (html), target
export function drawPlan(body, ctx, values, opts) {
  const { metric } = opts, [lo, hi] = opts.range, nodes = ctx.store.nodeList().filter((n) => n.px !== undefined && n.px !== null);
  const val = (n) => { const v = values[n]; return v === undefined || v === null || !isFinite(v) ? null : +v; };
  const txt = (v) => (v === null ? '—' : metric === 'co2' ? String(Math.round(v)) : (+v).toFixed(metric === 'rh' ? 0 : 1));
  const pts = nodes.filter((n) => !isOutside(n) && val(n.node) !== null).map((n) => ({ u: +n.px, v: +n.py, val: val(n.node) }));
  const halo = 'stroke="#fff" stroke-width="3.5" paint-order="stroke"', hot = '#c2410c', air = '#2e7d6b';
  const arrow = (x, y0, y1, col) => `<path d="M${x} ${y0}V${y1 + 6}" stroke="${col}" stroke-width="2" fill="none"/><path d="M${x} ${y1}l-5 8h10z" fill="${col}"/>`;
  let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" font-family="system-ui, sans-serif" role="img" aria-label="Plan of the brooder shed: ${esc(nodes.map((n) => nodeName(ctx, n.node) + ' ' + txt(val(n.node)) + ' ' + UNIT[metric]).join(', '))}">`;
  s += `<defs><pattern id="nohatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V8" stroke="#ddd8cc" stroke-width="2"/></pattern></defs><rect width="${W}" height="${H}" fill="#fff"/>`;
  s += `<rect x="${X0}" y="${Y0}" width="${X1 - X0}" height="${Y1 - Y0}" fill="#faf9f5"/><rect x="${X0}" y="${Y0}" width="${X1 - X0}" height="${Y1 - Y0}" fill="url(#nohatch)"/>`;
  if (pts.length) { const im = field(pts, lo, hi); s += `<image x="${X0}" y="${Y0}" width="${X1 - X0}" height="${Y1 - Y0}" preserveAspectRatio="none" href="${im}"/>`; }
  // cages: two blocks, two rows each
  CAGES.forEach(([a, b], i) => {
    const m = (X(a) + X(b)) / 2, y0 = Y(CAGE_V[0]), y1 = Y(CAGE_V[1]);
    s += `<rect x="${X(a)}" y="${y0}" width="${X(b) - X(a)}" height="${y1 - y0}" rx="3" fill="rgba(255,255,255,0.28)" stroke="#5f5a4e" stroke-width="1.5"/><path d="M${m} ${y0 + (i ? 52 : 0)}V${y1}" stroke="#5f5a4e" stroke-dasharray="4 4" fill="none"/>`;
    [0, 1].forEach((k) => { s += `<text x="${(k ? m + X(b) : X(a) + m) / 2}" y="${Y(0.8)}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#3d3a33" ${halo}>Row ${2 * i + k + 1}</text>`; });
  });
  // mesh hot-air tubes
  TUBES.forEach((u) => { s += `<rect x="${X(u) - 4.5}" y="${Y(0.15)}" width="9" height="${Y1 - Y(0.15)}" fill="rgba(251,146,60,0.55)" stroke="${hot}" stroke-width="0.8" stroke-dasharray="3 2"/>` + arrow(X(u), Y(0.985), Y(0.86), hot); });
  s += `<rect x="${X0}" y="${Y0}" width="${X1 - X0}" height="${Y1 - Y0}" fill="none" stroke="#4a463d" stroke-width="2.5"/>`;
  // door (opens outwards) and extraction fan
  s += `<path d="M${X(0.79)} ${Y0}H${X(0.9)}" stroke="#fff" stroke-width="4"/><path d="M${X(0.9)} ${Y0}L${X(0.82)} ${Y0 - 24}" stroke="#4a463d" stroke-width="2.5"/><text x="${X(0.93)}" y="${Y0 - 12}" font-size="12" fill="#444">Door</text>`;
  const fx = X(0.555), off = opts.fan === 'off' || opts.fan === 'cut', fc = off ? '#8a8577' : air;
  s += `<rect x="${fx - 18}" y="${Y0 - 9}" width="36" height="18" rx="3" fill="${fc}"/>${off ? '' : arrow(fx, Y0 - 12, 30, air)}`;
  s += `<text x="${fx - 24}" y="${Y0 - 28}" text-anchor="end" font-size="12" font-weight="600" fill="${fc}">Extraction fan</text><text x="${fx - 24}" y="${Y0 - 14}" text-anchor="end" font-size="11.5" fill="${opts.fan === 'cut' ? '#c62828' : fc}">${opts.fan === 'cut' ? 'no mains power' : opts.fan === 'off' ? 'looks off' : opts.fan === 'on' ? 'running' : 'air out'}</text>`;
  // heat end, outside
  const mid = X(0.5);
  s += `<rect x="${X0}" y="${Y1}" width="${X1 - X0}" height="22" fill="#fed7aa" stroke="${hot}"/><text x="${mid}" y="${Y1 + 15.5}" text-anchor="middle" font-size="12" fill="#7c2d12">Hot air in along this end</text>`;
  s += arrow(mid, 498, Y1 + 24, hot) + `<rect x="${mid - 62}" y="500" width="124" height="32" rx="4" fill="#ffedd5" stroke="${hot}"/><text x="${mid}" y="520" text-anchor="middle" font-size="12.5" font-weight="600" fill="#7c2d12">Radiator + fan</text>`;
  s += `<rect x="356" y="500" width="112" height="32" rx="4" fill="#e7e5e4" stroke="#57534e"/><text x="412" y="520" text-anchor="middle" font-size="12.5" font-weight="600" fill="#292524">Coal boiler</text><path d="M356 516H${mid + 70}" stroke="${hot}" stroke-width="2" fill="none"/><path d="M${mid + 63} 516l8 -5v10z" fill="${hot}"/><text x="${(356 + mid + 70) / 2}" y="509" text-anchor="middle" font-size="11" fill="#7c2d12">hot water</text>`;
  s += `<text x="340" y="${Y(0.78)}" font-size="11.5" fill="#5f5a4e">No sensor at this end:<tspan x="340" dy="15">striped = not measured</tspan></text>`;
  s += `<text x="340" y="${Y(0.93)}" font-size="11.5" fill="#5f5a4e">Mesh tubes carry hot air</text>`;
  nodes.forEach((n) => {
    const v = val(n.node), out = isOutside(n), cx = out ? 398 : X(+n.px), cy = Y(+n.py), fill = scaleColor(v, lo, hi), t = txt(v);
    s += `<g><circle cx="${cx}" cy="${cy}" r="${R}" fill="${fill}" stroke="#fff" stroke-width="6"/><circle cx="${cx}" cy="${cy}" r="${R}" fill="${fill}" stroke="${nodeColor(ctx, n.node)}" stroke-width="3.5"><title>${esc(nodeName(ctx, n.node))} · ${esc(n.position || '')}: ${t} ${UNIT[metric]}</title></circle>`;
    s += `<text x="${cx}" y="${cy + 4.5}" text-anchor="middle" font-size="${t.length > 3 ? 11.5 : 13}" font-weight="700" fill="${v === null ? '#777' : textOn(fill)}">${t}</text>`;
    s += `<text x="${cx}" y="${cy + R + 15}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#222" ${halo}>${esc(String(n.name).replace(/\s*\(.*\)\s*$/, ''))} · ${fmt(n.heightM, 1).replace(/\.0$/, '')} m up</text>${out ? `<text x="${cx}" y="${cy - R - 9}" text-anchor="middle" font-size="12" font-weight="700" fill="#555">Outside</text>` : ''}</g>`;
  });
  s += '</svg>';
  const btns = opts.metrics.map((k) => `<button data-m="${k}" aria-pressed="${k === metric}">${NAME[k]}</button>`).join('');
  body.innerHTML = `<div class="row"><div class="seg" data-g="m">${btns}</div>${opts.extra || ''}</div><div class="shedmap plan">${s}</div>
    <div class="scale"><span>${lo}</span><span class="bar"></span><span>${hi} ${UNIT[metric]}</span>${metric === 'temp' && opts.target ? `<span>· target ${opts.target}</span>` : ''}</div>${opts.foot || ''}`;
  body.querySelector('[data-g="m"]').addEventListener('click', (e) => { const k = e.target.dataset.m; if (k) opts.onMetric(k); });
}
