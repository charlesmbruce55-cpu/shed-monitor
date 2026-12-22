// Limits for chicks: the target temperature steps down as they grow.
// Sources and reasoning: research/literature/chick-brooding-thresholds.md (project notes).
//   up to 3 weeks: cage brooding table of a commercial layer guide (35, 33, 31, 28, 26 °C), shown as ±1 °C.
//     It agrees with Hy-Line Brown (33-36 °C at chick level on arrival) and sits within 1 °C of ISA's room temperature from week 2.
//   from day 22: ISA Brown guide, rearing table (room temperature).
import * as C from './core.js';

export const STEPS = [                                   // day = day of life in the shed, day 1 = the day they arrive as day-olds
  { from: 1, to: 2, lo: 34, hi: 36 }, { from: 3, to: 4, lo: 32, hi: 34 }, { from: 5, to: 7, lo: 30, hi: 32 },
  { from: 8, to: 14, lo: 27, hi: 29 }, { from: 15, to: 21, lo: 25, hi: 27 }, { from: 22, to: 24, lo: 23, hi: 25 },
  { from: 25, to: 28, lo: 21, hi: 23 }, { from: 29, to: 35, lo: 19, hi: 21 }, { from: 36, to: 999, lo: 17, hi: 20 }
];
export const RH = { lo: 55, hi: 70, dry: 40 };            // ISA 55-60 (55-70 later), cage guide 60-70; below 40 % is too dry (Hy-Line)
export const CO2 = { isa: 2500, limit: 3000, baseline: 425 };
export const DRAUGHT = 0.15;                              // m/s: most air speed for young chicks (Aviagen; Ontario) - broiler guidance, first ~2 weeks
export const NEAR = 2;                                    // °C outside the target that still counts as "a bit" cold or warm

export function dayOf(cfg, ms) {                          // 1 = arrival day, 0 or less = before they arrive, null = date not known
  const m = /^\d{4}-\d{2}-\d{2}$/.test(String(cfg.chicksDay1 || '')) ? C.farmDayStartMs(cfg.chicksDay1) : null;
  return m === null ? null : Math.floor((ms - m) / C.DAY_MS) + 1;
}
export function targetAt(cfg, ms) {
  const day = dayOf(cfg, ms);
  if (day === null) return null;
  const s = STEPS.find((x) => day >= x.from && day <= x.to) || STEPS[0];
  return { day, lo: s.lo, hi: s.hi, mid: (s.lo + s.hi) / 2, before: day < 1, until: day < 1 ? null : s.to };
}
export function offBy(t, tg) { return t === null || t === undefined || !tg ? null : t < tg.lo ? t - tg.lo : t > tg.hi ? t - tg.hi : 0; }   // °C outside the target band
export function levelOf(t, tg) {
  const o = offBy(t, tg);
  return o === null ? null : o === 0 ? 'ok' : o < -NEAR ? 'cold' : o < 0 ? 'cool' : o > NEAR ? 'hot' : 'warm';
}
export const LEVELS = {
  cold: { label: 'too cold', color: '#2166ac' }, cool: { label: 'a bit cold', color: '#74add1' }, ok: { label: 'on target', color: '#2e9e5b' },
  warm: { label: 'a bit warm', color: '#e6a117' }, hot: { label: 'too hot', color: '#c62828' }
};
export const LEVEL_ORDER = ['cold', 'cool', 'ok', 'warm', 'hot'];

export function ageText(cfg, ms) {
  const d = dayOf(cfg, ms);
  if (d === null) return 'Chicks’ arrival date not set';
  if (d < 1) return d === 0 ? 'Empty shed: chicks due tomorrow' : `Empty shed: chicks due in ${1 - d} days`;
  return `Chicks: day ${d}` + (d > 7 ? ` (week ${Math.ceil(d / 7)})` : '');
}

// things to act on for one node's latest reading (heat and CO₂; the kit warnings come from core.js alertsFor)
export function chickAlerts(cfg, r, now) {
  const out = [], tg = targetAt(cfg, now), lv = levelOf(r.temp, tg), push = (level, title, fix) => out.push({ level, node: r.node, title, fix });
  const T = r.temp === null ? '' : r.temp.toFixed(1) + ' °C';
  if (tg && tg.before) {
    if (lv === 'cold' || lv === 'cool') push('warn', `Not warm enough yet for chicks (${T}, target ${tg.lo}–${tg.hi} °C)`, 'Start the heating at least 24 h before the chicks arrive.');
  } else if (lv === 'cold') push('bad', `Too cold for the chicks (${T}, target ${tg.lo}–${tg.hi} °C)`, 'More heat, and close draughts. Chicks huddling together are cold.');
  else if (lv === 'cool') push('warn', `A bit cold for the chicks (${T}, target ${tg.lo}–${tg.hi} °C)`, 'Turn the heat up a little and check again in half an hour.');
  else if (lv === 'hot') push('bad', `Too hot for the chicks (${T}, target ${tg.lo}–${tg.hi} °C)`, 'Less heat, more fresh air, check the water. Panting chicks are too hot.');
  else if (lv === 'warm') push('warn', `A bit warm for the chicks (${T}, target ${tg.lo}–${tg.hi} °C)`, 'Turn the heat down a little and check again in half an hour.');
  if (r.rh !== null && r.rh < RH.dry) push('warn', `Air too dry (${Math.round(r.rh)} %)`, 'Put water trays or wet the floor to raise the humidity.');
  if (r.co2 !== null && r.co2 > CO2.limit) push('bad', `CO₂ high (${Math.round(r.co2).toLocaleString()} ppm)`, 'Let in fresh air. Check any fuel heaters are burning properly.');
  else if (r.co2 !== null && r.co2 > CO2.isa) push('warn', `CO₂ rising (${Math.round(r.co2).toLocaleString()} ppm)`, 'Let in a little more fresh air.');
  return out;
}
