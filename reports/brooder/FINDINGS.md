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
1. **Heating dries the shed: no moisture source shows up inside, even on day 1.** *Emerging (3 days, 22–24 Dec).* RH fell from ~60% to ~46% as the shed warmed on 22 Dec; on 23 Dec the inside average was under 40% for 14 h (low 19% at 13:40, at 40.7 °C). Absolute humidity inside tracked outside to within ~1 g/m³ on 23 Dec, and on 24 Dec (chicks' day 1) it was again no higher than outside (inside 11.6–14.8 g/m³, outside 12.2–15.0). So RH is set by temperature: on 24 Dec it was 27–54%, under 40% for 8–22 h depending on the node, and never reached the 55% lower limit. Root cause of "too dry" is heating plus air exchange, not the weather (supports P2). Next: whether drinkers and litter lift absolute humidity above outside as the chicks grow.
2. **Heat changes in steps that look like someone acting by hand, not a thermostat.** *Emerging (3 days).* 22 Dec: on at ~18:45, levelled at ~29.5 °C. 23 Dec: +2 °C from ~02:30, then +4–5 °C in 2 h from ~22:00. 24 Dec: at 00:45 all four inside nodes fell ~2.5 °C in 10 min as Vent 1's air speed jumped from 0.01 to 0.20 m/s (something opened, probably), and the shed sat at 27–30 °C until ~02:50; then rises at ~03:00, ~19:10 and ~23:20 (2–5 °C in 20–30 min). Between steps the shed drifts with the weather (it cooled ~3 °C from 15:00 to 18:30 on 24 Dec as outside fell). On day 1 the shed average spent 0 h in 34–36 °C (Ppk ≈ −0.50). Heater type and control still to confirm.
3. **Node 4 runs warmest at night and the vent nodes coolest; Node 5 swings most.** *Emerging (3 nights).* Night deviation from the shed average: Node 4 +0.66 (23 Dec), +1.86 (24 Dec), and warmest on 22 Dec too; Vent 1 −0.97 and −1.12; Vent 2 −2.01 (24 Dec). Vent 1's gap is beyond its ±0.5 °C uncertainty. By day on 24 Dec Vent 1 and Vent 2 had the same mean (32.44 °C) but differed by 0.9 °C at night, so their night gap is probably position, not sensor offset. Node 5 jumps most at each heat-up (+5 °C at 19:00–19:30 on 24 Dec, to 38.9 °C at 20:49), so it is possibly nearest a heater. The spread grows when the heat is up (0.8 °C average on 22 Dec, 3.6 °C on 24 Dec, 7.5 °C at 21:00): caged chicks can't move to a better spot. Time on target on day 1: Node 4 10.2 h, Node 5 5.7 h, Vent 1 0.3 h, Vent 2 0 h. Needs positions and tiers.
4. **Vent 1 sits in moving air, Vent 2 in still air.** *Emerging (2 days, 23–24 Dec); Needs a check (position).* Vent 1 read ~0.2 m/s for most of 23 Dec (down to ~0.01 from 22:00 to 00:45) and 0.2–0.3 m/s for 20 of 21 h on 24 Dec, above the 0.15 m/s limit for young chicks; Vent 2 read 0.01–0.02 m/s on both days. If Vent 1 is at chick level, that is a draught on top of the cold; it may instead hang near an opening.

## Predictions to check (written down in advance)
- **P2 (22 Dec): heating will dry the shed below 40% RH.** Supported on day 1 with chicks in: under 40% for 8–22 h by node (finding 1). Keep checking as the target steps down.
- **P3 (22 Dec): CO₂ will rise once chicks are in.** Supported on 24 Dec: peak 1,767 ppm (Vent 1, 04:05), 8.7 h above 1,000 ppm, against 437–591 ppm in the empty shed and House 1's 1,026 ppm maximum. But the jumps line up with heat-ups (P6), so much of the rise is probably the heaters, not the chicks. Check against 2,500 ppm.
- **P4 (23 Dec): afternoons will run too hot for day-old chicks.** Not on day 1: 0 h too hot between 10:00 and 17:00 on 24 Dec (shed ~32–33 °C, outside up to ~30 °C, 74% cloud); the problem was cold instead. Check 25–26 Dec, especially a sunny day.
- **P5 (23 Dec): the two CO₂ sensors disagree by ~80 ppm.** Changing: on 24 Dec Vent 1 read 118 ppm above Vent 2 on average (SD 70), and the gap grew with the level (Vent 1 ≈ 1.20 × Vent 2 − 36 ppm; ~330 ppm at 04:00). So it is not a fixed offset: either position (Vent 1 nearer the CO₂ source) or a span difference. Only a side-by-side check can separate the two (measurement-system analysis).
- **P6 (24 Dec): the heaters burn fuel inside the shed.** Three heat-ups on 24 Dec (03:00, 19:10, 23:20) each came with CO₂ +400–700 ppm within 20 min. Absolute humidity did not rise with them (it fell slightly in two). Gas or paraffin should add ~0.8 g/m³ of water per 1,000 ppm of CO₂; charcoal or wood add very little. Prediction: every further heat-up will bring a CO₂ jump of 300+ ppm within 20 min, with no matching rise in absolute humidity if the fuel is charcoal or wood. Check against Dad's answer. If confirmed, carbon monoxide is the unmeasured risk.
- **P7 (24 Dec): the heat will stay short of target while it is managed by hand.** If 25 Dec is run like 24 Dec, the shed average will be in 34–36 °C for under 6 h, with the coldest spell after midnight. Check on 25 Dec.

## Didn't hold up
- **P1 (22 Dec): the heating levels off ~9 °C above outside.** On 23 Dec the shed went to 32–36 °C at night with outside at 21 °C (11–15 °C above), so the 22 Dec plateau at ~29.5 °C was the setting, not the heater's limit (finding 2).

## Open questions to ask Dad
- Did the chicks arrive on 24 Dec, and at what time? How many cages and tiers, chicks per cage?
- Where does each sensor hang, and on which tier? Is Vent 1 near a door, vent or opening (finding 4)? Where is Vent 2?
- What do the heaters burn (gas, paraffin, charcoal, wood?), are they inside the shed, and how are they controlled? Is there a flue? If they burn fuel inside, a carbon monoxide alarm would be worth having.
- What happened at ~00:45 on 24 Dec (shed dropped ~2.5 °C in 10 min and air started moving at Vent 1), and at ~03:00, ~19:10 and ~23:20 (heat and CO₂ up together)?
- Was Vent 1 unplugged from ~19:45 to ~22:25 on 24 Dec? It ran on battery the whole time, so has its battery switch been fixed? Please check Vent 2's switch and reseat its clock module.
- Vent 2 has reported since 06:29 on 23 Dec: was that when the socket was fitted? (Config still says "waiting".)
