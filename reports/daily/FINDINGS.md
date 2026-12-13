# Findings so far — things to talk about

A running list of patterns from the House 1 data, kept up to date by the nightly check (new evidence added daily; a fuller review every Sunday night). Each finding shows **how strong the evidence is** so you know what's safe to write about.

- **Status key:** *Emerging* (1–4 days), *Consistent* (5+ days, same direction), *Confirmed* (2+ weeks, or tested), *Needs a check* (could be a sensor or siting issue rather than the shed).
- **Day numbers:** day 1 = 7 Dec 2026. Full numbers: this folder (`positions.csv` has every node's daily figures for figures and tables).
- **Caveat that applies to everything below:** vent nodes 1–2 have no side-by-side calibration yet, so differences involving them carry about ±0.5 °C uncertainty. Tier/height of each node is still unknown.

## Where in the shed (positions)

1. **The centre of the shed is warmest; Vent 2 is the hot spot.** *Consistent (5 of 5 days since it was installed).* Vent 2 (centre aisle, halfway along) averages ~0.9 °C above the shed average in the daytime and ~0.6 °C above at night. It was hottest by day on 3 of the last 4 days and gave the only heat-stress emergency (THI 82.3, 10 Dec). → Talking point: hot spot in the middle of the house, away from the open sides.
2. **The open side cools the birds at night.** *Consistent (4 nights).* Vent 1 (side aisle by the far wall) runs ~1.4 °C colder than Vent 2 at night, at the same distance along the house, and is the coldest spot on most nights (15.6 °C on 11–12 Dec). By day the gap is smaller (~0.8 °C). → Talking point: birds next to the open side get the night chill first, which fits the guard's worry about chills.
3. **Air barely moves in the centre aisle.** *Consistent (5 days).* Mean airflow 0.04–0.07 m/s at Vent 2 versus ~0.2 m/s at Vent 1 by the wall, both far below the 1.8–2.0 m/s target. → Talking point: natural ventilation reaches the edges but not the middle; strong root-cause material for the hot spot in finding 1.
4. **Node 5 is consistently cooler by day than its neighbours.** *Consistent (6 of 6 days), needs a check.* ~1.2 °C below the shed average in the daytime, although it hangs in the same centre aisle between Vent 2 and Node 4. Possible reasons: a lower tier, shade, or nearer an opening. → Ask Dad which tier each node is on and whether anything is near Node 5. If it's height, this becomes a "top vs bottom tier" finding.
5. **No sign (yet) of the air warming as it travels along the house.** *Emerging, needs a check.* Along the centre aisle (Vent 2 → Node 5 → Node 4, in the airflow direction) the temperature does **not** rise; if anything it falls (about −0.8 to −1.3 °C per house length by day). Node 4's extra daytime warmth near the downwind end is probably sun/radiant heat (see the 8 Dec analysis), not warmed air. → Talking point (with care): open-sided natural ventilation behaves differently from the textbook tunnel-ventilated house; the cross-breeze matters more than the length.

## Shed versus outside

6. **Warmer than outside at night, about the same or cooler by day.** *Consistent (6 days), needs a check for the daytime part.* At night the shed is ~0.4–0.9 °C warmer than node 3 outside (the birds' body heat); by day it's level or ~0.9 °C cooler (roof shade). But node 3 may catch the midday sun (it read ~5 °C above the weather model on 10 Dec). → Ask Dad exactly where node 3 hangs and whether sun reaches it.
7. **The shed follows the weather within the hour.** *Consistent.* Correlation with the outside weather model r = 0.94 with no lag (8 Dec analysis). → Talking point: an open-sided house has almost no thermal buffer; that's why the daily swing is 12–15 °C.

## Heat and cold

8. **Big daily swing: too cold before dawn and heat stress in the afternoon, on the same day.** *Consistent (every day).* Typical day: down to ~16–18 °C at 03:30–05:30 and up to 29–31 °C at 12:00–14:30. On 11–12 Dec up to ~6 h below 18 °C and ~7–8 h at 27 °C+ at the worst nodes. → Talking point: the process is "out of spec" at **both** ends; a capability (Cp/Cpk) analysis against 18–24 °C will show this clearly.
9. **Records so far:** hottest day 12 Dec (shed average peak 30.2 °C; Vent 2 31.6 °C); coldest night 11 Dec (shed average 16.5 °C; Vent 1 15.6 °C); heat-stress emergency 10 Dec 11:35 (THI 82.3, Vent 2).

## Air quality

10. **CO₂ is never a problem in this shed.** *Consistent (5 days).* Mean ~540–660 ppm, max ~1,030 ppm (9 Dec), far below the ISA 2,500 ppm maximum. Slightly higher in the centre (Vent 2) than by the wall on most days. → Talking point: in an open-sided house, CO₂ is a weak ventilation indicator; expect a very different picture in the closed chick houses.

## Data and kit (for the measurement-quality section)

11. **The network is reliable.** 95–100 % of readings arrive; the only gaps so far (7 Dec 12:10 and 16:00, 10 Dec 19:40) hit every node at once, so they're gateway/WiFi/power, not the nodes.
12. **Light sensors don't give usable absolute values.** Readings are far too low everywhere (outside max ~63 lux). Probably the sensor direction/lid. Use light only for day/night timing, and say so as a limitation.

## Open questions to ask Dad (they'd turn "emerging" into "confirmed")
- Which tier is each node on? (Explains finding 4; could add a vertical finding.)
- Where exactly is node 3, and does sun reach it? (Finding 6.)
- Which end does the air come in at, and is it wind or fans? (Finding 5.)
- Exact on/off times next time the roof sprinklers are used.
