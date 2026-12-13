# Findings so far — things to talk about

A running list of patterns from the House 1 data, kept up to date by the nightly check (new evidence added daily; a fuller review every Sunday night). Each finding shows **how strong the evidence is** so you know what's safe to write about.

- **Status key:** *Emerging* (1–4 days), *Consistent* (5+ days, same direction), *Confirmed* (2+ weeks, or tested), *Needs a check* (could be a sensor or siting issue rather than the shed).
- **Day numbers:** day 1 = 7 Dec 2026. Full numbers: this folder (`positions.csv` has every node's daily figures for figures and tables).
- **Caveat that applies to everything below:** vent nodes 1–2 have no side-by-side calibration yet, so differences involving them carry about ±0.5 °C uncertainty. Tier/height of each node is still unknown.

## Where in the shed (positions)

1. **The centre of the shed is warmest; Vent 2 is the hot spot.** *Consistent (5 of 5 days since it was installed).* Vent 2 (centre aisle, halfway along) averages ~0.9 °C above the shed average by day and ~0.5 °C above at night (9–13 Dec). It was hottest by day on every day since it was installed, and it gave both heat-stress emergencies (THI 82.3 on 10 Dec, 84.2 on 13 Dec). → Talking point: hot spot in the middle of the house, away from the open sides.
2. **The open side cools the birds at night.** *Consistent (4 of 4 nights).* Vent 1 (side aisle by the far wall) has been the coldest spot every night since it was installed. It runs ~1.2–1.5 °C colder than Vent 2 at night at the same distance along the house (mean −0.8 °C against the shed average; 15.6 °C on 11–12 Dec). → Talking point: birds next to the open side get the night chill first, which fits the guard's worry about chills.
3. **Air barely moves in the centre aisle.** *Consistent (5 of 5 days).* Mean airflow at Vent 2 is 0.04–0.07 m/s, against 0.17–0.25 m/s at Vent 1 by the wall; both are far below the 1.8–2.0 m/s target. → Talking point: natural ventilation reaches the edges but not the middle. This is strong root-cause material for the hot spot in finding 1.
4. **Node 5 is consistently cooler by day than its neighbours.** *Consistent (7 of 7 days), needs a check.* It runs ~1.4 °C below the shed average by day (9–13 Dec), although it hangs in the same centre aisle between Vent 2 and Node 4. On the record day (13 Dec) it peaked at 30.3 °C while the other three inside nodes passed 33.5 °C. At night it is slightly above average (+0.3 °C). Possible reasons: a lower tier, shade, or being nearer an opening. → Ask Dad which tier each node is on and whether anything is near Node 5. If it's height, this becomes a "top vs bottom tier" finding.
5. **No sign of the air warming as it travels along the house.** *Consistent (5 of 5 days), needs a check.* Along the centre aisle (Vent 2 → Node 5 → Node 4, in the airflow direction), the daytime temperature falls rather than rises: −0.8 to −2.0 °C per house length. Even leaving out Node 5, Node 4 near the downwind end was 0.4–0.8 °C cooler than Vent 2 by day on all 5 days, but that is within the vent nodes' ±0.5 °C uncertainty. → Talking point (with care): open-sided natural ventilation behaves differently from the textbook tunnel-ventilated house; the cross-breeze matters more than the length.
13. **By day, the wall's cooling advantage disappears on hot days.** *Emerging (5 days), needs a check.* In the daytime (10:00–16:00), Vent 1 by the wall ran 0.9, 1.0, 0.8, 0.5 and then only 0.2 °C below Vent 2 (9–13 Dec). Over the same days, outside daytime temperatures (node 3) rose from 27.7 to 32.0 °C (10-min correlation r = 0.57). This is probably because the air entering through the open side is itself hot on such days, or possibly afternoon sun on the far wall. Because the gap also simply shrank day by day, drift between the two uncalibrated vent sensors can't be ruled out yet. The night gap changed less (−1.5 → −1.2 °C), which argues somewhat against drift. → Talking point if it holds: the open side helps only when the outside air is cooler. On the hottest days, position matters less and the whole house heats.

## Shed versus outside

6. **Warmer than outside at night, about the same or cooler by day.** *Consistent (7 of 7 days), needs a check for the daytime part.* The shed was warmer than node 3 outside every night (+0.2 to +1.2 °C; the birds' body heat). By day it was ~0.8–1.0 °C cooler on 11–13 Dec (roof shade) but slightly warmer on 7–10 Dec. Node 3 may catch the midday sun: it read ~5–6 °C above the weather model on 10 and 13 Dec. → Ask Dad exactly where node 3 hangs and whether sun reaches it.
7. **The shed follows the weather within the hour.** *Consistent.* Correlation with the outside weather model is r = 0.94 with no lag (8 Dec analysis). → Talking point: an open-sided house has almost no thermal buffer, which is why the daily swing is 12–15 °C.

## Heat and cold

8. **Big daily swing: too cold before dawn and heat stress in the afternoon, on the same day.** *Consistent (7 of 7 days for heat, 6 of 7 for cold).* A typical day goes down to ~16–18 °C at 03:30–05:30 and up to 29–34 °C at 11:00–14:30. The worst node had 1–6 h below 18 °C on every day except 13 Dec (a warm night, shed min 19.0 °C). Hours at 27 °C+ climbed through the week, from 1.8 to 9.8 h. → Talking point: the process is "out of spec" at **both** ends. A capability (Cp/Cpk) analysis against 18–24 °C will show this clearly.
9. **Records so far:** hottest day 13 Dec (shed average peak 32.1 °C; Vent 2 33.8 °C; 2.3 h at 32 °C+ at the worst node); coldest night 11 Dec (shed average 16.5 °C; Vent 1 15.6 °C); worst THI 84.2 (heat-stress emergency, Vent 2, 13 Dec 12:10; also 82.3 on 10 Dec).

## Air quality

10. **CO₂ is never a problem in this shed.** *Consistent (5 of 5 days).* The daily mean was ~540–660 ppm and the maximum ~1,030 ppm (9 Dec), far below the ISA 2,500 ppm maximum. The centre (Vent 2) was higher than the wall on 9–10 Dec, but the two have been level since 11 Dec, so there is no position effect worth claiming. → Talking point: in an open-sided house, CO₂ is a weak ventilation indicator; expect a very different picture in the closed chick houses.

## Data and kit (for the measurement-quality section)

11. **The nodes are reliable; the weak link is the gateway/WiFi/power.** Before 20:55 every node delivered 95–100 % of its readings each day. Every gap so far has hit all nodes at once: 7 Dec 12:10 and 16:00, 10 Dec 19:40, and 13 Dec from ~20:55, still open 3 h later. So the cause is the gateway, WiFi or power, not the nodes. → Talking point: a single gateway is a single point of failure; local SD logging on the nodes is the backup.
12. **Light sensors don't give usable absolute values.** Readings are far too low everywhere (outside max ~63 lux), probably because of the sensor direction or lid. Use light only for day/night timing, and say so as a limitation.

## Open questions to ask Dad (they'd turn "emerging" into "confirmed")
- Which tier is each node on? (Explains finding 4; could add a vertical finding.)
- Where exactly is node 3, and does sun reach it? (Finding 6.)
- Which end does the air come in at, and is it wind or fans? (Finding 5.)
- Which way does the far wall (row 4 side) face, and does afternoon sun reach Vent 1? (Finding 13.)
- Was there a power cut or WiFi outage at the farm from ~21:00 on 13 Dec? (Finding 11.)
- Exact on/off times next time the roof sprinklers are used.
