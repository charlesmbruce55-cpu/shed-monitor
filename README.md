# Shed Monitor

Dashboard for a low-cost LoRa environmental monitoring network in a layer shed (Zimbabwe):
5 nodes → gateway → Google Sheet → this site (GitHub Pages).

| Path | What |
|---|---|
| `index.html` | the original one-page dashboard (kept until v2 is approved) |
| `v2/` | **new dashboard**: Now, Heat stress, Air & CO₂, Across the shed, Quality control, System health, Data |
| `apps-script/Dashboard.gs` | add-on for the Sheet: hourly/daily summary tabs + a read-only JSON link (generated — edit `v2/js/core.js` or `apps-script/dashboard_part.gs.js`, then run `python3 tools/build_gs.py`) |
| `data/` | nightly CSV archive of the Sheet (written by `.github/workflows/archive.yml`) |
| `tools/` | build, archive and test scripts |

## How the new dashboard stays fast
The Sheet script keeps small `hourly` and `daily` tabs up to date (only new rows are processed each hour).
The dashboard asks the read-only link for just what it is about to draw — latest status, the last 48 h of
readings (then only newer rows every minute), hourly rows for 7–30 days, daily rows for longer — and keeps
them in the browser. Until the link is set, it falls back to the published CSV (works, but downloads everything).

## Tests (offline, no Google account needed)
```
node tools/synth.mjs 30          # 30 days of realistic fake readings -> test/
node tools/test_gs.mjs           # real Code.gs doPost + Dashboard.gs against a mock Sheet
node tools/test_weather.mjs      # weather tab, hourly update, weather view, and the shed-vs-outside model
node tools/mock_api.mjs 8765     # serve the site + mock JSON link, then open http://localhost:8765/v2/
python3 tools/shots.py api both  # screenshots of every page (desktop + phone)
```
`test/Code.gs.test.js` is a copy of the Sheet's Code.gs with a dummy SECRET (not committed).
