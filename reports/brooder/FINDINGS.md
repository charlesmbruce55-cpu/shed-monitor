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
*None yet* (each one needs at least 2 days of support; the first evening is 22 Dec).

## Predictions to check (written down in advance)
- **P1 (22 Dec): the heating levels off ~9 °C above outside.** On the empty first evening the shed rose from ~25 °C to ~29.5 °C after the heating came on at ~18:45, then stayed flat for 2 h with outside at 20–21 °C (first-order fit: time constant ~1.6 h, maximum rise ~9.4 °C). If that is the heater's limit rather than its setting, the shed will not reach the 34 °C day-1 target on a ~20 °C night without more heat or a smaller brooding area. Check: 23–24 Dec nights. If the shed climbs well past 30 °C, it was the setting.
- **P2 (22 Dec): heating will dry the shed below 40% RH.** RH fell from ~60% to ~46% as the air warmed to 29.5 °C. If the air holds the same moisture, it would read ~34% at 35 °C. Chicks, water and drinkers add moisture, so check from day 1 whether RH stays under 40% for hours once the shed is near target.
- **P3 (22 Dec): CO₂ will rise once chicks are in.** The empty, heated shed stayed at 456–554 ppm, so the heating (possibly not unflued combustion) and the shed itself add little CO₂. Any night-time climb from day 1 is probably the chicks' breathing plus how tightly the shed is shut. Check against 2,500 ppm.

## Open questions to ask Dad
- Where does each sensor hang, and on which tier?
- Rows, tiers, cages, chicks per cage. What time did the chicks arrive?
- What do the heaters burn, how are they controlled, and how does fresh air get in? What time were they switched on on 22 Dec (the data says ~18:45), and at what setting? The shed levelled at ~29.5 °C, against 34–36 °C needed for day 1.
- Vent 2: when is the socket fitted? Please check the battery switch in both vent boxes and reseat Vent 2's clock module while there.
