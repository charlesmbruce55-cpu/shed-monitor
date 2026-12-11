// Shed Monitor v2 — app shell: pages, controls, refresh loop.
import * as C from './core.js';
import { Store, loadConfig } from './data.js';
import { destroyAll, fmtAge, fmtDay, fmtTime, esc, setNoteMarkers } from './charts.js';
import { WINDOWS } from './views/common.js';
import * as now from './views/now.js';
import * as heat from './views/heat.js';
import * as air from './views/air.js';
import * as shed from './views/shed.js';
import * as weather from './views/weather.js';
import * as quality from './views/quality.js';
import * as health from './views/health.js';
import * as dataPage from './views/data.js';

const PAGES = [
  { id: 'now', label: 'Now', view: now, usesWindow: false, auto: true },
  { id: 'heat', label: 'Heat stress', view: heat, usesWindow: true },
  { id: 'air', label: 'Air & CO₂', view: air, usesWindow: true },
  { id: 'shed', label: 'Across the shed', view: shed, usesWindow: true },
  { id: 'weather', label: 'Weather', view: weather, usesWindow: true },
  { id: 'quality', label: 'Quality control', view: quality, usesWindow: true },
  { id: 'health', label: 'System health', view: health, usesWindow: true, auto: true },
  { id: 'data', label: 'Data', view: dataPage, usesWindow: false }
];
const ST_KEY = 'shedmon2_state';
const $ = (s) => document.querySelector(s);

const state = { page: 'now', win: '7d', nodes: new Set(), knownNodes: new Set() };
let store, cfg, timer = null, pendingRedraw = false, lastRender = 0;

function readState() {
  try { const s = JSON.parse(localStorage.getItem(ST_KEY) || '{}'); if (s.win && s.win in WINDOWS) state.win = s.win; if (Array.isArray(s.off)) state.off = new Set(s.off); } catch (e) { /* ignore */ }
  const h = location.hash.replace('#', '');
  if (PAGES.some((p) => p.id === h)) state.page = h;
}
function saveState() {
  const off = Array.from(state.knownNodes).filter((n) => !state.nodes.has(n));
  try { localStorage.setItem(ST_KEY, JSON.stringify({ win: state.win, off })); } catch (e) { /* ignore */ }
}
function syncNodes() {
  store.nodeList().forEach((n) => {
    if (!state.knownNodes.has(n.node)) { state.knownNodes.add(n.node); if (!(state.off && state.off.has(n.node))) state.nodes.add(n.node); }
  });
}

function needFromDate() {
  const d = WINDOWS[state.win];
  if (d) return C.farmDate(Date.now() - Math.max(d, 8) * C.DAY_MS);
  const first = store.daily.reduce((m, r) => (r.farm_date < m ? r.farm_date : m), C.farmDate(Date.now() - 8 * C.DAY_MS));
  return first;
}

function renderTabs() {
  $('#tabs').innerHTML = PAGES.map((p) => `<a href="#${p.id}" class="${p.id === state.page ? 'on' : ''}">${p.label}</a>`).join('');
}
function renderControls() {
  const page = PAGES.find((p) => p.id === state.page);
  const el = $('#controls');
  if (!page.usesWindow) { el.hidden = true; return; }
  el.hidden = false;
  const winBtns = [['24h', '24 h'], ['7d', '7 days'], ['30d', '30 days'], ['all', 'All']].map(([k, l]) => `<button data-win="${k}" aria-pressed="${state.win === k}">${l}</button>`).join('');
  const chips = store.nodeList().map((n, i) => {
    const on = state.nodes.has(n.node);
    return `<button class="chip" data-node="${n.node}" aria-pressed="${on}" style="--c:${['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00', '#7F6A00', '#000'][i % 8]}"><i></i>${esc(n.name || 'Node ' + n.node)}</button>`;
  }).join('');
  el.innerHTML = `<div class="seg" role="group" aria-label="Time window">${winBtns}</div><div class="chips" role="group" aria-label="Nodes">${chips}</div>`;
}

function render() {
  pendingRedraw = false; lastRender = Date.now();
  $('#redraw').hidden = true;
  const page = PAGES.find((p) => p.id === state.page);
  renderTabs(); renderControls();
  destroyAll();
  // typed notes (anything that is not an automatic power-cut event) become markers on the time charts
  setNoteMarkers(store.events.filter((e) => e.t && !/^power_/.test(e.kind || '') && e.source !== 'auto')
    .map((e) => ({ t: e.t, label: e.note || e.kind })));
  document.body.classList.remove('noscroll');
  const bd = document.querySelector('.expand-backdrop'); if (bd) bd.hidden = true;
  const root = $('#page');
  const y = window.scrollY;
  root.innerHTML = '';
  root.className = 'page page-' + page.id;
  if (store.mode === 'none') { root.innerHTML = '<p class="empty">No data source set. Open the <a href="#data">Data</a> page to add the Sheet link.</p>'; if (page.id !== 'data') return; }
  try {
    page.view.render(root, { store, state, now: Date.now(), go, rerender: render });
  } catch (e) {
    console.error(e);
    root.insertAdjacentHTML('beforeend', `<p class="error">Something went wrong drawing this page: ${esc(e.message)}</p>`);
  }
  if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
}
function go(pageId) { location.hash = pageId; }

function freshness() {
  const latest = store.latest();
  let newest = 0; latest.forEach((r) => { newest = Math.max(newest, r.recv || r.t || 0); });
  const ageMin = newest ? (Date.now() - newest) / 60000 : Infinity;
  $('#dot').className = 'dot ' + (store.lastError ? 'bad' : ageMin < 20 ? 'ok' : ageMin < 90 ? 'warn' : 'bad');
  const src = store.mode === 'api' ? 'live link' : store.mode === 'csv' ? 'published CSV' : 'no source';
  $('#fresh').textContent = store.lastError ? 'Can’t reach the data: ' + store.lastError
    : newest ? `Latest reading ${fmtAge(newest)} · ${src}` : 'Loading…';
  const f = new Date(Date.now() + C.FARM_UTC_OFFSET_H * C.HOUR_MS);
  $('#farmclock').textContent = 'Farm time ' + fmtDay(Date.now()) + ' ' + fmtTime(Date.now());
  void f;
}

async function refresh(force) {
  if (store.mode === 'none') { freshness(); return; }
  $('#refresh').classList.add('spin');
  try {
    await store.refresh(needFromDate(), force);
  } catch (e) {
    console.warn(e);
  } finally {
    $('#refresh').classList.remove('spin');
  }
  syncNodes();
  freshness();
  const page = PAGES.find((p) => p.id === state.page);
  if (force || (page.auto && !document.querySelector('.card.expanded')) || !lastRender) render();
  else { pendingRedraw = true; $('#redraw').hidden = false; }
}

function schedule() {
  clearInterval(timer);
  timer = setInterval(() => { if (!document.hidden) refresh(false); }, store.mode === 'csv' ? 5 * 60000 : 60000);
  setInterval(freshness, 15000);
}

async function main() {
  readState();
  cfg = await loadConfig();
  store = new Store(cfg);
  window.__store = store;                      // handy in the browser console
  const had = await store.restore();
  syncNodes();
  freshness();
  if (had) render();
  else $('#page').innerHTML = '<p class="empty">Loading readings…</p>';
  await refresh(true);
  schedule();
  window.addEventListener('hashchange', () => { const h = location.hash.replace('#', ''); if (PAGES.some((p) => p.id === h)) { state.page = h; window.scrollTo(0, 0); refresh(false).then(render); render(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - store.lastOk > 60000) refresh(false); });
  $('#controls').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.win) { state.win = b.dataset.win; saveState(); refresh(false).then(render); render(); }
    if (b.dataset.node) {
      const n = +b.dataset.node;
      if (state.nodes.has(n) && state.nodes.size > 1) state.nodes.delete(n); else state.nodes.add(n);
      saveState(); render();
    }
  });
  $('#refresh').addEventListener('click', () => refresh(true));
  $('#redraw').addEventListener('click', () => render());
}
main();
