# Daily checks

A scheduled task runs every night at about 22:15 UK time (00:15 farm time). It refreshes the data archive, runs `tools/daily_check.py` for the farm day that has just ended, and writes:

- `YYYY-MM-DD.facts.md`: every number and flag for that day (data health, temperatures, heat-stress hours, CO₂, airflow, records, sudden changes, control-chart checks)
- `YYYY-MM-DD.json`: the same, machine-readable, for analysis later
- `positions.csv`: every inside node's daily figures (day/night mean, deviation from the shed average, max/min, hours hot/cold) for the position analysis
- `FINDINGS.md`: running list of patterns worth writing about, with how strong the evidence is (updated by the nightly check; fuller review on Sundays)
- `LOG.md`: a short running summary, newest day at the top. Most days get 1–3 lines; a "For the write-up" line appears only when something is worth using in the dissertation.

The same log is kept in the project as `daily-checks/log.md`.
Thresholds: ISA Brown (see `research/literature/isa-brown-thresholds.md` in the project).
