# Daily check log — Brooder shed (chicks)

Newest day at the top. Farm time (UTC+2). Sensors in place from 22 Dec 2026, ~17:15; chicks due 24 Dec (their day 1). Full numbers for each day are in `YYYY-MM-DD.facts.md`.
**For the write-up** lines mark things worth using in the dissertation.

## Week 1 round-up (22–27 Dec)
- **Positions:** by day the inside nodes agree within ±0.4 °C; at night the warm spot is now Vent 2 (+3 to +5 °C over Vent 1 since its probable move on 26 Dec), Node 5 and Node 4 have lost the warm lead they had on 23–25 Dec, and Vent 1 is coldest (6-day mean night deviation: Node 5 +1.02, Node 4 +0.66, Vent 1 −0.93 °C).
- **Strongest findings:** (6) CO₂ follows the stoking: all 20 half-hours with a heat-up of 1 °C+ came with CO₂ rising (mean +286 ppm, r = 0.67 over 192 half-hours), and on 27 Dec, with no evening burst, CO₂ stayed at ~560 ppm all evening; (1) heating dries the shed: absolute humidity inside at or below outside for 6 days, RH never up to 55%; (2/P7/P8) hand-stoked heat holds the shed mean at 31–32 °C whatever the target, with σ ≈ 1 °C.
- **Trend:** first full week, so no week to compare with; within it, shed time on target went 0, 0, 6, 9 h (days 1–4) and Ppk −0.50, −1.06, −0.20, −0.04, only because the target stepped down (P8).
- **Signal and readings received:** 97.2–101% on every node every day; median −100 to −114 dBm. One gateway outage (24–26 Dec, 35 h) cost only ~24 min of data (finding 5).
- **Suggested figure:** scatter of change in temperature (nodes 4 and 5) against change in CO₂ (Vent 1) per half-hour, 24–27 Dec, heat-ups highlighted: the root-cause evidence for finding 6 in one picture.
- **Open questions:** sensor positions and tiers; hot air or hot water, and where the chimney lets out; was Vent 2 moved on 26 Dec, and was anything changed on 26–27 Dec.

## 27 Dec (chicks' day 4) — no evening stoking, CO₂ stays low
- ⚠️ **Cold at night at three spots:** more than 2 °C below the 32–34 °C target for Vent 1 6.2 h (low 26.3 °C at 05:25), Node 4 4.0 h and Node 5 4.0 h, mostly 01:00–07:30. ⚠️ **Vent 2 too warm 2.3 h** (36.7 °C at 03:50); nodes were 7.0 °C apart at 01:00.
- Shed average on target 9 h, a bit cold 14.5 h, never too cold (mean 31.9 °C; day 32.3, night 31.5; Ppk −0.04). CO₂ peak 1,760 ppm (Vent 1, 03:50), 5.5 h over 1,000 ppm; RH means 33–38%, never up to 55%.
- Readings received 99.7–101% on every node; median signal Nodes 3 and 4 −100 dBm, both vents −110, Node 5 −114 (SNR −0.8 dB). No mains loss on either vent. Node 5's battery is 3.83 V and falling ~0.02 V a day: charge it in the first week of January.
- **Analysis:** The only big stoking came at ~03:30 (shed +2.8 °C and CO₂ +626 ppm in 30 min); with no burst at 17:00–19:00, Vent 1's CO₂ stayed at 520–575 ppm all evening while the shed held ~31 °C with chicks in, and the evening level has fallen 1,296 → 562 ppm over 24–27 Dec as the chicks grow. That points to the stoking (exhaust, or shutting the shed at stoking time), not the chicks' breathing, as the main CO₂ source (finding 6, P6).
- **For the write-up:** The shed's σ has stayed at about 1 °C for four days (0.9–1.4 °C), so Pp ≈ 0.3 even if centred: Ppk rose from −1.06 to −0.04 only because the target came down to meet the heat, not because control improved (finding 2, P8).

## 26 Dec (chicks' day 3) — nearer target; Vent 2 probably moved
- ⚠️ **A bit cold most of the day:** shed average on the 32–34 °C target 6 h, a bit cold 17 h, too cold 0.5 h (mean 31.4 °C, Ppk −0.20). By node, more than 2 °C too cold: Vent 2 8.2 h (low 26.7 °C at 00:25), Vent 1 5.2 h, Node 5 4.8 h (27.3 °C at 22:00); Node 4 warmest (10.2 h on target).
- ⚠️ **Vent 2 too warm 1.2 h** in the late evening (37.3 °C at 23:00), after its probable move (below). CO₂ peak 1,945 ppm (Vent 1, 05:10), 9.4 h over 1,000 ppm; RH means 37–41%, never up to 55%.
- Readings received 97.2–98.6% on every node; median signal Node 4 −99 dBm, Node 3 −100, Vent 1 −108, Vent 2 −112, Node 5 −113 (SNR −0.5 dB). Both vents ran on battery ~12:00–13:05 with no gap, so Vent 2's backup battery works too; Vent 1 was also on battery 03:25–05:35 (its 7th spell in 3 days).
- **Analysis:** At 11:40 Vent 2 lost mains and jumped 3.5 °C in 5 min; from then on it read warmer than the shed (+3.2 °C in the evening), in stiller air (0.04–0.09 m/s), with CO₂ equal to Vent 1's (ratio 0.98, was 0.75–0.88), so it was probably moved and its "coldest at night" record stops there (finding 3, P5). The shed mean barely moved (31.2 → 31.4 °C); time on target rose only because the target stepped down, which is the basis of a new prediction for 28 Dec (P8).
- **For the write-up:** Over 24–26 Dec, all 19 half-hours with a heat-up of 1 °C or more came with CO₂ rising (mean +268 ppm, against −37 ppm otherwise; r = 0.66): a measurable link between stoking and CO₂ for the root-cause chapter (finding 6).

## 25 Dec (chicks' day 2) — below target all day (data recovered)
*Rewritten on 26 Dec. The first version said "no data": the gateway was offline from 23:56 on 24 Dec, but it kept every reading and sent them at ~11:11 on 26 Dec.*
- ⚠️ **Below target all day:** the shed average was never in 34–36 °C (29.0–33.4 °C, mean 31.2 °C), with outside only 17–28 °C. More than 2 °C too cold: Vent 2 23.4 h, Vent 1 20.4 h, Node 4 10.0 h, Node 5 8.2 h. Hottest moment Node 5 38.4 °C.
- CO₂ peaked at 2,209 ppm (Vent 2, just after midnight) and 2,083 ppm (Vent 1), the highest yet but under the 2,500 ppm limit. RH averaged 37–43%, too dry.
- Readings received: 97.6–99.3% on every node. Vent 1 ran on battery for ~6.2 h.
- **Analysis:** CO₂ rose at every burst of heat (00:00, 03:30, 19:00, 22:00) and faded in between, now seen on two days running, so P6 (some coal exhaust getting in) is stronger; P7 (heat stays short of target when managed by hand) held.
- **For the write-up:** The gateway's saved queue turned a 35 h outage into only ~24 min of missing readings: a good example of designing out a single point of failure's worst effect, though live warnings were still lost.

## 24 Dec (chicks' day 1) — shed below target all day
- ⚠️ **Too cold for day-old chicks:** the shed average was never in the 34–36 °C target (0 of 24 h): 12 h a bit cold, 12 h more than 2 °C below; mean 31.9 °C (day 32.5, night 31.4). Too cold by node: Vent 2 18.8 h, Vent 1 16.3 h, Node 5 4.3 h, Node 4 4.2 h. Worst 00:45–02:50, when all four inside nodes fell ~2.5 °C in 10 min; low 26.4 °C (Vent 2, 02:34). Sensor positions are unknown, so it may be warmer at the chicks.
- ⚠️ Vent 1 air speed 0.2–0.3 m/s for 20 of 21 h (limit 0.15 m/s for young chicks); Vent 2 0.01 m/s.
- Warmest Node 4 (on target 10.2 h); hottest moment Node 5 38.9 °C at 20:49 (0.5 h too hot); nodes 3.6 °C apart on average, 7.5 °C at 21:00. CO₂ peak 1,767 ppm (Vent 1, 04:05), 8.7 h over 1,000 ppm. RH 27–54%, under 40% for 8–22 h by node, never up to 55%. Shed +12.1 °C above outside at night, +3.8 °C by day.
- Readings received: Vent 1 99.0% (median −110 dBm), Vent 2 99.3% (−107), node 3 100% (−105), node 4 100% (−99), node 5 98.6% (−112, SNR 0.1 dB). Vent 1 ran 2.8 h on battery (19:45–22:25) with no gap while Vent 2 stayed on mains and the heat carried on: probably Vent 1's plug or socket, not a power cut, and its backup battery now works (its airflow sensor drops out on battery: 36 W flags).
- **Analysis:** Each heat-up (03:00, 19:10, 23:20) came with a CO₂ jump of 400–700 ppm within 20 min and no rise in absolute humidity, so the heaters probably burn fuel inside the shed (possibly charcoal or wood, which make CO₂ but little water; P6). The 00:45 drop came as Vent 1's air speed jumped from 0.01 to 0.20 m/s, so something was opened rather than the heat going off (finding 2).
- **For the write-up:** First capability figure: shed Ppk ≈ −0.50 against 34–36 °C (mean 2.1 °C below the lower limit, σ 1.4 °C on 30-min averages; Node 5 −0.12 to Vent 2 −0.71). Even if centred, Pp would be only 0.24, so both the heat setting and its steadiness need fixing.

## 23 Dec (empty shed) — 40 °C at noon, Vent 2 on
- Warm-up: ~28–29 °C overnight, a step to ~31 °C from ~02:30, then the sun and heat took the shed average to 40.7 °C at 13:40 (Node 5 42.5 °C): 7 h above 36 °C, 2.5 h above 38 °C. It cooled to ~28 °C by 21:30, then the heat went up at ~22:00: 32–36 °C by midnight (Node 4 36.2 °C, Vent 2 31.8 °C), 11–15 °C above outside. CO₂ 437–591 ppm, up ~75 ppm after 22:00; RH under 40% for 14 h (low 19% at 13:40).
- **Vent 2 is reporting since 06:29** (socket fitted, it seems; config still says "waiting"). Readings received: all nodes 99–100%. Median signal: Vent 1 −110 dBm, Vent 2 −106, node 3 −104, node 4 −102, node 5 −113 (SNR −0.3 dB, the thinnest margin, but nothing lost).
- **Analysis:** P1 didn't hold: tonight's climb to 33–36 °C shows the heating is not capped at ~9 °C above outside, so the 22 Dec plateau was its setting (finding 2). The bigger risk for tomorrow is the afternoon: if 24 Dec is like today and the heat is left as it was, the shed will be ~4–6 °C over the 34–36 °C day-1 target from ~11:00 to ~16:00 (P4).
- **For the write-up:** Absolute humidity inside matched outside to within ~1 g/m³ all day (finding 1), so the empty shed adds no moisture and its low RH is caused entirely by heating: a clean root cause to test once chicks and drinkers add water.

## 22 Dec (empty shed) — heating on, levels off ~29.5 °C
- First evening (17:20–00:15): the shed sat at ~25 °C until the heating came on at ~18:45, then climbed ~1.8 °C/h for two hours and ~0.6 °C/h after that, levelling at ~29.5 °C from ~22:30. That was ~9 °C above outside (node 3: 20–21 °C, 14 mm of rain). Node 4 was warmest (30.2 °C, ~22:30) and Vent 1 coolest once it had warmed up (~28.5 °C); the nodes were 0.8 °C apart on average. CO₂ was 456–554 ppm and air speed no more than 0.03 m/s.
- Readings received: Vent 1 99%, nodes 3–5 100%. Median signal: Vent 1 −111 dBm (SNR 1.1 dB), node 5 −112 (0.8 dB), node 4 −99, node 3 −101. These are thin margins, but nothing was lost. Vent 2 is still waiting for its socket.
- **Analysis:** The shed stopped climbing ~5 °C below the day-1 target of 34–36 °C. Either the heater is set to about 30 °C, or ~9 °C above a 20 °C night is all it can give (P1). Humidity fell from ~60% to ~46% as the air warmed: if the air holds the same moisture, it would read about 34% at 35 °C, below the 40% "too dry" line (P2).
- **For the write-up:** The empty-shed warm-up works as a clean step-response test. A first-order fit to the inside-minus-outside gap gives a time constant of ~1.6 h and a maximum rise of ~9.4 °C, a baseline to measure against once the chicks add heat and moisture.
