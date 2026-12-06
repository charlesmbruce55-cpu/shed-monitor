#!/usr/bin/env python3
"""Screenshot every dashboard page (API mode against the mock server, or CSV mode) and report JS errors.
python3 tools/shots.py [api|csv] [desktop|phone|both]"""
import sys, json
from playwright.sync_api import sync_playwright

mode = sys.argv[1] if len(sys.argv) > 1 else 'api'
sizes = sys.argv[2] if len(sys.argv) > 2 else 'both'
pages = ['now', 'heat', 'air', 'shed', 'weather', 'quality', 'health', 'data']
cfg = {'apiUrl': 'http://localhost:8765/api', 'csvUrl': '', 'startDate': ''} if mode == 'api' else {'apiUrl': '', 'csvUrl': 'http://localhost:8765/test/readings.csv', 'startDate': ''}
views = {'desktop': (1280, 900), 'phone': (390, 844)}
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for vname, (w, h) in views.items():
        if sizes not in ('both', vname):
            continue
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
        ctx.add_init_script(f"localStorage.setItem('shedmon2_config', {json.dumps(json.dumps(cfg))});")
        pg = ctx.new_page()
        pg.on('console', lambda m, v=vname: errors.append(f'[{v}] console.{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e, v=vname: errors.append(f'[{v}] pageerror: {e}'))
        pg.goto('http://localhost:8765/v2/#now')
        pg.wait_for_timeout(5000 if mode == 'csv' else 2500)
        for name in pages:
            pg.evaluate(f"location.hash = '{name}'")
            pg.wait_for_timeout(1800 if name != 'now' else 1200)
            pg.screenshot(path=f'test/shot-{mode}-{vname}-{name}.png', full_page=True)
        # window switching on the heat page
        for win in ['24h', '30d', 'all']:
            pg.evaluate("location.hash = 'heat'")
            pg.wait_for_timeout(500)
            pg.click(f'button[data-win="{win}"]')
            pg.wait_for_timeout(1500)
            pg.screenshot(path=f'test/shot-{mode}-{vname}-heat-{win}.png', full_page=True)
        pg.click('button[data-win="7d"]')
        pg.wait_for_timeout(1200)
        # the Expand button: open the first temperature chart big, then close it with Esc
        pg.click('#page .card [data-act="expand"]')
        pg.wait_for_timeout(900)
        pg.screenshot(path=f'test/shot-{mode}-{vname}-heat-expanded.png')
        pg.keyboard.press('Escape')
        pg.wait_for_timeout(700)
        if pg.query_selector('.card.expanded'):
            errors.append(f'[{vname}] card still expanded after Esc')
        ctx.close()
    b.close()
print('\n'.join(errors) if errors else 'no console errors')
