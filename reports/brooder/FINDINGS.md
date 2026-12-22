# Brooder shed findings so far — things to talk about

A running list of patterns from the brooder shed, kept up to date by the nightly check (fuller review every Sunday night). House 1's list is finished and is in `reports/daily/FINDINGS.md`.

- **Status key:** *Emerging* (1–4 days), *Consistent* (5+ days, same direction), *Confirmed* (2+ weeks, or tested), *Needs a check* (could be a sensor or siting issue rather than the shed).
- **The shed:** closed walls, heaters inside, chicks in tiered cages. Day 1 = 24 Dec 2026 (chicks due as day-olds). The target temperature steps down with age (table in `v2/js/chick.js`), so results are judged as °C from target.
- **Outside node:** node 3 (confirmed 22 Dec; the first evening's readings had already pointed to it).
- **Still unknown:** sensor positions and tiers, cage layout and heater type.
- **Uncertainty:** vent nodes have no side-by-side calibration (±0.5 °C). The signal is far weaker than in House 1, so check readings received before trusting a day.

## Questions this shed can answer
1. Can the heating hold the target, day and night? (time on target, Ppk on °C from target)
2. Which positions and tiers run cold or hot? Caged chicks can't move to a better spot.
3. Does CO₂ build up when the closed shed is heated at night? This is the comparison House 1 was set up for: open sides, never above 1,026 ppm.
4. Does the shed keep up when the outside gets hot, and as the target steps down?

## Findings
*None yet.*

## Open questions to ask Dad
- Where does each sensor hang, and on which tier?
- Rows, tiers, cages, chicks per cage. What time did the chicks arrive, and are they ISA Brown?
- What do the heaters burn, how are they controlled, and how does fresh air get in?
- Vent 2: when is the socket fitted? Please check the battery switch in both vent boxes and reseat Vent 2's clock module while there.
