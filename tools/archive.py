#!/usr/bin/env python3
"""Nightly archive: copy the Sheet's data into data/ as plain CSV files (run by GitHub Actions).

  data/daily.csv            all daily rows (rewritten each night)
  data/nodes.csv, events.csv, weather.csv
  data/hourly/YYYY-MM.csv   hourly rows per month
  data/raw/YYYY-MM.csv      every reading per month (farm dates)

Uses the Sheet's read-only JSON link from v2/config.json ("apiUrl"). Does nothing until that is set.
Usage: python tools/archive.py [--api URL] [--all]   (--all re-downloads every month)
"""
import csv, json, os, sys, time, urllib.request, urllib.parse
from datetime import date, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')


def api_url():
    if '--api' in sys.argv:
        return sys.argv[sys.argv.index('--api') + 1]
    with open(os.path.join(ROOT, 'v2', 'config.json')) as f:
        return json.load(f).get('apiUrl', '').strip()


def get(base, **params):
    url = base + ('&' if '?' in base else '?') + urllib.parse.urlencode(params)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'shed-monitor-archive'}), timeout=180) as r:
                j = json.loads(r.read().decode('utf-8'))
            if not j.get('ok'):
                raise RuntimeError(j.get('error', 'API error'))
            return j
        except Exception as e:  # Apps Script is occasionally slow or busy
            if attempt == 3:
                raise
            print(f'  retry {attempt + 1} after: {e}')
            time.sleep(10 * (attempt + 1))


def write(path, columns, rows):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(columns)
        w.writerows(rows)
    os.replace(tmp, path)
    print(f'  {os.path.relpath(path, ROOT)}: {len(rows)} rows')


def month_range(d):
    first = d.replace(day=1)
    nxt = (first + timedelta(days=32)).replace(day=1)
    return first, nxt - timedelta(days=1)


def main():
    base = api_url()
    if not base:
        print('No apiUrl in v2/config.json yet - nothing to archive.')
        return
    print('Archiving from', base.split('/macros/')[0] + '/macros/…')
    daily = get(base, view='daily')
    write(os.path.join(DATA, 'daily.csv'), daily['columns'][1:], [r[1:] for r in daily['rows']])
    for v in ('nodes', 'events'):
        t = get(base, view=v)
        write(os.path.join(DATA, f'{v}.csv'), t['columns'], t['rows'])
    try:   # outside weather (only once setupWeather has been run in the Sheet)
        w = get(base, view='weather', **{'from': '2000-01-01'})
        if w['rows']:
            write(os.path.join(DATA, 'weather.csv'), w['columns'], w['rows'])
    except Exception as e:
        print('  weather skipped:', e)
    if not daily['rows']:
        return
    dates = sorted(str(r[1])[:10] for r in daily['rows'])
    first = date.fromisoformat(dates[0])
    today = date.today()
    # months to (re)write: everything on the first run or with --all, else this month and last month
    months = []
    m = first.replace(day=1)
    while m <= today:
        months.append(m)
        m = (m + timedelta(days=32)).replace(day=1)
    if '--all' not in sys.argv:
        recent = {today.replace(day=1), (today.replace(day=1) - timedelta(days=1)).replace(day=1)}
        months = [m for m in months if m in recent or not os.path.exists(os.path.join(DATA, 'raw', m.strftime('%Y-%m') + '.csv'))]
    for m in months:
        a, b = month_range(m)
        tag = m.strftime('%Y-%m')
        h = get(base, view='hourly', **{'from': a.isoformat(), 'to': b.isoformat()})
        write(os.path.join(DATA, 'hourly', tag + '.csv'), h['columns'][1:], [r[1:] for r in h['rows']])
        raw = get(base, view='raw', **{'from': a.isoformat(), 'to': b.isoformat()})
        write(os.path.join(DATA, 'raw', tag + '.csv'), raw['columns'], raw['rows'])
    readme = os.path.join(DATA, 'README.md')
    if not os.path.exists(readme):
        with open(readme, 'w') as f:
            f.write(README)


README = """# Shed Monitor data archive

Saved every night by `.github/workflows/archive.yml` (`tools/archive.py`) from the Google Sheet.
Times ending in `Z` are UTC; `farm_date` / `farm_hour` are farm time (Zimbabwe, UTC+2).

| File | One row per | Notes |
|---|---|---|
| `daily.csv` | node per farm day | completeness, min/mean/max, hours per THI band, heat load, CO2 hours over 3,000 ppm, battery, signal, flag counts |
| `hourly/YYYY-MM.csv` | node per hour | readings per THI band and n/mean/min/max of every measurement |
| `raw/YYYY-MM.csv` | reading | exactly as the gateway delivered it (the readings tab) |
| `nodes.csv` | node | names, intervals, positions on the shed plan |
| `events.csv` | event | power cuts (automatic) and notes |
| `weather.csv` | hour | outside weather for the farm (Open-Meteo model, CC BY 4.0): `kind` = past or forecast |

Column meanings: see the `dictionary` tab in the Sheet or the Data page of the dashboard.
Quick start (Python): `pd.read_csv('data/daily.csv')`.
"""

if __name__ == '__main__':
    main()
