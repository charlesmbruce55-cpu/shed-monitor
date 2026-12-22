#!/usr/bin/env python3
"""Screenshot every page of both sheds against tools/replay_api.mjs and report JS errors.
python3 tools/shots_sites.py PORT TAG [now ISO]"""
import sys, json, os
from playwright.sync_api import sync_playwright
port, tag = sys.argv[1], sys.argv[2]; now = sys.argv[3] if len(sys.argv) > 3 else None
P = {'brooder': ['now', 'warmth', 'air', 'shed', 'quality', 'health', 'data'], 'layer': ['now', 'heat', 'air', 'shed', 'weather', 'quality', 'health', 'data']}
os.makedirs('test', exist_ok=True); err = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for v, w in (('desktop', 1280), ('phone', 390)):
        c = b.new_context(viewport={'width': w, 'height': 900})
        c.add_init_script("localStorage.setItem('shedmon2_config', %s)" % json.dumps(json.dumps({'apiUrl': f'http://localhost:{port}/api', 'startDate': '2026-12-06 17:00'})))
        pg = c.new_page()
        if now: pg.clock.install(time=now)
        pg.on('console', lambda m, v=v: err.append(f'{v} {pg.url} {m.text}') if m.type == 'error' and 'favicon' not in m.text else None)
        pg.on('pageerror', lambda e, v=v: err.append(f'{v} {pg.url} PAGEERROR {e}'))
        pg.goto(f'http://localhost:{port}/v2/'); pg.wait_for_timeout(2500)
        for s, pages in P.items():
            for q in pages:
                pg.evaluate(f"location.hash='{s}/{q}'"); pg.wait_for_timeout(1500 if q != 'now' else 2500)
                if now: pg.clock.run_for(400)
                e = pg.query_selector('.error')
                if e: err.append(f'{v} {s}/{q} ERROR {e.inner_text()}')
                over = pg.evaluate('document.documentElement.scrollWidth - innerWidth')
                if over > 2: err.append(f'{v} {s}/{q} sideways scroll {over}px')
                pg.screenshot(path=f'test/{tag}-{v}-{s}-{q}.png', full_page=True)
            print(v, s, pg.evaluate("(()=>{const h=__store.hourlySince(0),d=__store.dailyCurrent('0000',Date.now());return JSON.stringify({firstHour:new Date(h[0].hour).toISOString(),lastHour:new Date(h[h.length-1].hour).toISOString(),hours:h.length,raw0:new Date(__store.raw[0].t).toISOString(),rawN:new Date(__store.raw[__store.raw.length-1].t).toISOString(),daily0:d[0]&&d[0].farm_date})})()"))
        c.close()
    b.close()
print('\n'.join(dict.fromkeys(err)) or 'no errors')
