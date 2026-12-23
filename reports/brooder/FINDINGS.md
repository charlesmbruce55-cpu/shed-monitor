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
1. **Heating dries the shed: the empty shed has no moisture source of its own.** *Emerging (2 days, 22–23 Dec).* RH fell from ~60% to ~46% as the shed warmed on 22 Dec, and on 23 Dec the inside average was under 40% for 14 h (low 19% at 13:40, at 40.7 °C). Absolute humidity inside (Vent 1, nodes 4 and 5: 9–14 g/m³) tracked outside (node 3: 10–15 g/m³) to within ~1 g/m³ all day, rising and falling with it. So the shed swaps air with outside, adds no water, and its RH is set by temperature alone (this supports P2). Root cause for "too dry" is therefore heating, not the weather. Next test: whether chicks, drinkers and litter lift absolute humidity above outside from day 1.
2. **Heat comes in steps that look like someone changing the setting, not a heater at its limit.** *Emerging (2 days).* 22 Dec: on at ~18:45, levelled at ~29.5 °C (~9 °C above outside). 23 Dec: a step of ~+2 °C in an hour from ~02:30, and from ~22:00 a climb of 4–5 °C in 2 h to 32–36 °C by midnight (11–15 °C above a 21 °C outside). This rules out P1 (heater capped at ~9 °C rise). By day the closed shed reached 40.7 °C on average at 13:40 (2.5 h above 38 °C) with outside at ~30–33 °C, so overheating in the afternoon is the more likely problem once chicks are in (P4). Heater type and control still to confirm.
3. **At night Node 4 runs warmest and the vent nodes coolest.** *Emerging (2 nights).* 22 Dec evening: Node 4 30.2 °C against Vent 1 ~28.5 °C. Night of 23 Dec: Node 4 +0.66 °C and Vent 1 −0.97 °C from the shed average; at midnight, with the heat up, Node 4 read 36.2 °C and Vent 2 31.8 °C. Vent 1's gap is beyond its ±0.5 °C uncertainty. The spread grew as the heat went up (~0.8 °C average on 22 Dec, 4.4 °C at 23:50 on 23 Dec), which matters because caged chicks can't move to a better spot. By day Node 5 was hottest (+1.9 °C, 1 day only). Needs positions and tiers to explain.

## Predictions to check (written down in advance)
- **P2 (22 Dec): heating will dry the shed below 40% RH.** Supported in the empty shed (finding 1). Still to check from day 1: does RH stay under 40% for hours once chicks, water and drinkers are in and the shed is near target?
- **P3 (22 Dec): CO₂ will rise once chicks are in.** The empty, heated shed stayed at 437–591 ppm on 22–23 Dec. It did rise ~75 ppm (508 → 583 ppm at Vent 1) between 22:00 and midnight on 23 Dec, when the heat went up and air speed at Vent 1 fell from ~0.2 to ~0.01 m/s (something closed, probably). That is the no-chick baseline: any larger night-time climb from day 1 is probably the chicks plus how tightly the shed is shut. Check against 2,500 ppm.
- **P4 (23 Dec): afternoons will run too hot for day-old chicks.** The empty shed was above 36 °C for ~7 h and above 38 °C for 2.5 h on 23 Dec. If 24–25 Dec are similar and the heat stays as it was, the shed will be 4–6 °C over the 34–36 °C day-1 target from ~11:00 to ~16:00. Check 24–26 Dec: hours "too hot" between 10:00 and 17:00.
- **P5 (23 Dec): the two CO₂ sensors disagree by ~80 ppm.** In the empty shed Vent 1 read 83 ppm above Vent 2 on average (hour-to-hour SD 20 ppm), while in House 1 Vent 1 read 26 ppm below Vent 2. If it is a sensor offset it will stay ~80 ppm whatever the shed does; if it is position it will change once chicks add CO₂. A side-by-side check of the two vent nodes would settle it (measurement-system analysis for the report).

## Didn't hold up
- **P1 (22 Dec): the heating levels off ~9 °C above outside.** On 23 Dec the shed went to 32–36 °C at night with outside at 21 °C (11–15 °C above), so the 22 Dec plateau at ~29.5 °C was the setting, not the heater's limit (finding 2).

## Open questions to ask Dad
- Where does each sensor hang, and on which tier? Where is Vent 2 now?
- Rows, tiers, cages, chicks per cage. What time did the chicks arrive?
- What do the heaters burn, how are they controlled, and how does fresh air get in? Are they left on during the day? The empty shed reached 40–42 °C at 13:00–14:00 on 23 Dec.
- What was changed at ~02:30 and at ~22:00 on 23 Dec? At 22:00 the heat went up and the air speed at Vent 1 dropped from ~0.2 to ~0 m/s (a door, curtain or fan?). Air at 0.2 m/s would be above the 0.15 m/s limit for young chicks.
- Vent 2 came on at 06:29 on 23 Dec: was that when the socket was fitted? Please check the battery switch in both vent boxes and reseat Vent 2's clock module while there.
