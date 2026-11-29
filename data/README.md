# Shed Monitor data archive

Saved every night by `.github/workflows/archive.yml` (`tools/archive.py`) from the Google Sheet.
Times ending in `Z` are UTC; `farm_date` / `farm_hour` are farm time (Zimbabwe, UTC+2).

| File | One row per | Notes |
|---|---|---|
| `daily.csv` | node per farm day | completeness, min/mean/max, hours per THI band, heat load, CO2 hours over 3,000 ppm, battery, signal, flag counts |
| `hourly/YYYY-MM.csv` | node per hour | readings per THI band and n/mean/min/max of every measurement |
| `raw/YYYY-MM.csv` | reading | exactly as the gateway delivered it (the readings tab) |
| `nodes.csv` | node | names, intervals, positions on the shed plan |
| `events.csv` | event | power cuts (automatic) and notes |

Column meanings: see the `dictionary` tab in the Sheet or the Data page of the dashboard.
Quick start (Python): `pd.read_csv('data/daily.csv')`.
