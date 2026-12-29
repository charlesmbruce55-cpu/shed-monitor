// Shed Monitor v2 — app shell: pages, controls, refresh loop.
import * as C from './core.js';
import { makeStore, loadConfig, siteRange } from './data.js';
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
import * as brooder from './views/brooder.js';

const LAYER_PAGES = [
  { id: 'now', label: 'Now', view: now, usesWindow: false, auto: true },
  { id: 'heat', label: 'Heat stress', view: heat, usesWindow: true },
  { id: 'air', label: 'Air & CO₂', view: air, usesWindow: true },
  { id: 'shed', label: 'Across the shed', view: shed, usesWindow: true },
  { id: 'weather', label: 'Weather', view: weather, usesWindow: true },
  { id: 'quality', label: 'Quality control', view: quality, usesWindow: true },
  { id: 'health', label: 'System health', view: health, usesWindow: true, auto: true },
  { id: 'data', label: 'Data', view: dataPage, usesWindow: false }
];
const CHICK_PAGES = [
  { id: 'now', label: 'Now', view: brooder.now, usesWindow: false, auto: true },
  { id: 'warmth', label: 'Warmth', view: brooder.warmth, usesWindow: true },
  { id: 'air', label: 'Air & CO₂', view: brooder.air, usesWindow: true },
  { id: 'shed', label: 'Across the shed', view: brooder.shed, usesWindow: true },
  { id: 'quality', label: 'Quality control', view: brooder.quality, usesWindow: true },
  { id: 'health', label: 'System health', view: health, usesWindow: true, auto: true },
  { id: 'data', label: 'Data', view: dataPage, usesWindow: false }
];
const ST_KEY = 'shedmon2_state';
const $ = (s) => document.querySelector(s);

const state = { page: 'now', win: '7d', nodes: new Set(), knownNodes: new Set() };
let store, cfg, site, PAGES = CHICK_PAGES, timer = null, pendingRedraw = false, lastRender = 0;
const stores = new Map();                       // one per shed, so switching back is instant

// the "present" of a shed: now, or the last reading if the sensors have moved on
function nowMs() { return store && store.frozen ? siteRange(site).to : Date.now(); }
// address: #brooder/warmth, #layer/heat. An address without a shed keeps the shed that is open.
function parseHash() {
  const [a, b] = location.hash.replace('#', '').split('/');
  const s = cfg.sites.find((x) => x.id === a);
  return { site: s || site || cfg.sites.find((x) => x.id === cfg.defaultSite) || cfg.sites[0], page: s ? (b || 'now') : a };
}
function readState() {
  state.nodes = new Set(); state.knownNodes = new Set(); state.off = null;
  try { const s = JSON.parse(localStorage.getItem(ST_KEY + '_' + site.id) || '{}'); state.win = s.win in WINDOWS ? s.win : '7d'; if (Array.isArray(s.off)) state.off = new Set(s.off); } catch (e) { /* ignore */ }
}
function saveState() {
  const off = Array.from(state.knownNodes).filter((n) => !state.nodes.has(n));
  try { localStorage.setItem(ST_KEY + '_' + site.id, JSON.stringify({ win: state.win, off })); } catch (e) { /* ignore */ }
}
function syncNodes() {
  store.nodeList().forEach((n) => {
    if (!state.knownNodes.has(n.node)) { state.knownNodes.add(n.node); if (!(state.off && state.off.has(n.node))) state.nodes.add(n.node); }
  });
}
// open a shed: its own pages, dates, limits and readings
async function openSite(s) {
  site = s; PAGES = s.profile === 'chick' ? CHICK_PAGES : LAYER_PAGES;
  let had = true;
  if (!stores.has(s.id)) { stores.set(s.id, makeStore(cfg, s)); had = await stores.get(s.id).restore(); }
  if (site !== s) return;                       // switched again meanwhile
  store = stores.get(s.id); window.__store = store; lastRender = 0;
  readState(); syncNodes();
  document.body.dataset.site = s.id;
  $('.where').textContent = s.where || s.name;
  document.title = 'Shed Monitor · ' + s.name;
  $('#sites').innerHTML = cfg.sites.map((x) => `<a href="#${x.id}/now" class="${x === s ? 'on' : ''}"${x === s ? ' aria-current="true"' : ''}><b>${esc(x.name)}</b><span>${x.frozen ? '' : '<i></i>'}${esc(x.status || '')}</span></a>`).join('');
  freshness();
  if (had && store.lastOk) render(); else { renderTabs(); $('#controls').hidden = true; $('#page').innerHTML = '<p class="empty">Loading readings…</p>'; }
  await refresh(!store.frozen);
}
async function route() {
  const h = parseHash();
  state.page = (h.site.profile === 'chick' ? CHICK_PAGES : LAYER_PAGES).some((p) => p.id === h.page) ? h.page : 'now';
  window.scrollTo(0, 0);
  if (h.site !== site) { await openSite(h.site); return; }
  render(); refresh(false).then(() => render());
}

function needFromDate() {
  const d = WINDOWS[state.win], start = C.farmDate(siteRange(site).from);
  if (d) { const x = C.farmDate(Date.now() - Math.max(d, 8) * C.DAY_MS); return x < start ? start : x; }
  const first = store.daily.reduce((m, r) => (r.farm_date < m ? r.farm_date : m), C.farmDate(Date.now() - 8 * C.DAY_MS));
  return first < start ? start : first;
}

function renderTabs() {
  $('#tabs').innerHTML = PAGES.map((p) => `<a href="#${site.id}/${p.id}" class="${p.id === state.page ? 'on' : ''}">${p.label}</a>`).join('');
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
  if (store.frozen) root.insertAdjacentHTML('beforeend', `<div class="banner done"><div><b>This trial has finished</b><span>${esc(site.where)}. Nothing here changes any more: time windows count back from the last reading, ${esc(fmtDay(nowMs()))} ${esc(fmtTime(nowMs()))}.</span></div></div>`);
  try {
    page.view.render(root, { store, state, now: nowMs(), go, rerender: render });
  } catch (e) {
    console.error(e);
    root.insertAdjacentHTML('beforeend', `<p class="error">Something went wrong drawing this page: ${esc(e.message)}</p>`);
  }
  if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
}
function go(pageId) { location.hash = site.id + '/' + pageId; }

function freshness() {
  if (store.frozen) { $('#dot').className = 'dot done'; $('#fresh').textContent = store.lastError ? 'Can’t load the saved copy: ' + store.lastError : 'Finished: saved copy'; $('#farmclock').textContent = ''; $('#refresh').hidden = true; return; }
  $('#refresh').hidden = false;
  const latest = store.latest();
  let newest = 0; latest.forEach((r) => { newest = Math.max(newest, r.recv || r.t || 0); });
  const ageMin = newest ? (Date.now() - newest) / 60000 : Infinity;
  $('#dot').className = 'dot ' + (store.lastError ? 'bad' : ageMin < 20 ? 'ok' : ageMin < 90 ? 'warn' : 'bad');
  const src = store.mode === 'api' ? 'live link' : store.mode === 'csv' ? 'published CSV' : 'no source';
  $('#fresh').textContent = store.lastError ? 'Can’t reach the data: ' + store.lastError
    : newest ? `Latest reading ${fmtAge(newest)} · ${src}` : 'Loading…';
  if (!store.live && !store.lastError && store.mode !== 'none' && ageMin >= 20) { $('#dot').className = 'dot warn'; $('#fresh').textContent = 'Loading the latest readings…'; }
  const f = new Date(Date.now() + C.FARM_UTC_OFFSET_H * C.HOUR_MS);
  $('#farmclock').textContent = 'Farm time ' + fmtDay(Date.now()) + ' ' + fmtTime(Date.now());
  void f;
}

async function refresh(force) {
  if (store.mode === 'none') { freshness(); return; }
  const mine = store;
  $('#refresh').classList.add('spin');
  try {
    await store.refresh(needFromDate(), force);
  } catch (e) {
    console.warn(e);
  } finally {
    $('#refresh').classList.remove('spin');
  }
  if (mine !== store) return;                   // the other shed was opened while this was loading
  syncNodes();
  freshness();
  const page = PAGES.find((p) => p.id === state.page);
  if (force || (page.auto && !document.querySelector('.card.expanded')) || !lastRender) render();
  else { pendingRedraw = true; $('#redraw').hidden = false; }
}

function schedule() {
  clearInterval(timer);
  timer = setInterval(() => { if (!document.hidden && !store.frozen) refresh(false); }, store.mode === 'csv' ? 5 * 60000 : 60000);
  setInterval(freshness, 15000);
}

async function main() {
  cfg = await loadConfig();
  if (!cfg.sites || !cfg.sites.length) { $('#page').innerHTML = '<p class="error">The settings file (config.json) did not load. Refresh the page.</p>'; return; }
  await route();
  schedule();
  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !store.frozen && Date.now() - store.lastOk > 60000) refresh(false); });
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
