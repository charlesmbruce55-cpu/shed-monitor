# Daily check log — House 1

Newest day at the top. Farm time (UTC+2). Day 1 = 7 Dec 2026 (first full day). Full numbers for each day are in `YYYY-MM-DD.facts.md`.
**For the write-up** lines mark things worth using in the dissertation.

## 18 Dec (day 12) — second-hottest day, third THI emergency
- The shed average ran from 17.7 to 31.2 °C, the second-hottest day after 13 Dec (32.1 °C). The facts file calls it a record, but its check skips 13 Dec because that day was incomplete. Vent 2 peaked at 32.8 °C and hit THI 82.7 at 13:34. The worst node spent 1.7 h at 32 °C+, and Vent 2 and Node 4 spent 8.2–8.5 h at 27 °C+.
- **Analysis:** Node 5 was 2.4 °C cooler than Node 4 by day, its widest gap in 12 days, on a sunny day, and over the 12 days the gap tracks midday sunshine (r = 0.74), so the shade explanation keeps strengthening (finding 4). The wall stayed 1.0 °C cooler than Vent 2 on a hot day, where finding 13 predicted 0.55 °C, so that finding weakens (r down from −0.71 to −0.55).
- **For the write-up:** the THI passed the 81 emergency line at three of the four inside positions (Vent 2 82.7, Vent 1 82.1, Node 4 81.6), but Node 5, in the same centre aisle, peaked at only 78.0. All three emergencies so far (10, 13 and 18 Dec) peaked at Vent 2.
- ⚠️ Both vent nodes restarted together three times in the afternoon heat (13:50, 15:05, 15:25), probably because of mains blips. They lost about 20 min (14:45–15:05), so the battery switch is still worth checking (finding 15). The first CO₂ reading after a restart is usually low (new finding 17).

## 17 Dec (day 11) — heat returns, driest afternoon yet
- After two days with no heat stress, the shed average ran from 17.1 to 29.8 °C. Vent 2 peaked at 31.3 °C (14:34) and spent 7.1 h at 27 °C+, while Vent 1 by the wall spent 5.6 h below 18 °C before dawn (low 16.0 °C).
- **Analysis:** The wall-versus-centre pattern passed its first prediction: with outside peaking at 31.1 °C, the earlier days pointed to Vent 1 being 0.68 °C cooler than Vent 2 by day, and it was 0.73 °C (finding 13). Node 5 was 2.1 °C cooler than Node 4 by day, and over 11 days that gap opens after sunrise and is gone by about 18:00, so shade or less roof heat is now the leading explanation (finding 4).
- **For the write-up:** humidity fell to 12–19 % across the five nodes, and that kept the heat-stress index down. At the same 30–31 °C, Vent 2's THI averaged 76.7, against 80.0 on the more humid 10 Dec, so temperature alone misranks the hot days (new finding 16).
- ⚠️ The outside-weather feed hasn't updated since 16 Dec 12:41, so 17 Dec's weather figures are the forecast, not what happened. It paused like this on 8–10 Dec and came back by itself.

## 16 Dec (day 10) — cloudy, mild; vent nodes lose power
- Second day in a row with no heat stress: the shed average stayed between 17.0 and 24.6 °C, and the hottest reading was 26.1 °C (Vent 2, 11:37). It was cold before dawn again, worst by the wall: 7.3 h below 18 °C at Vent 1 against 2.0 h at Vent 2.
- **Analysis:** Vent 2 was hottest by day again (8 of 8 days) and Vent 1 coldest at night (6 of 6 recorded nights, 1.5 °C below Vent 2), so findings 1 and 2 hold. Node 5 was coolest by day for the 10th day out of 10, and its air holds the same moisture as Node 4's, so a leak or wet floor probably isn't the reason (finding 4).
- **For the write-up:** both vent nodes went dead from 13:05 to 14:10 (probably a power cut), but the gateway and the three battery nodes carried on without a gap, so Dad's 14 Dec gateway fix seems to have worked. It also exposed the next weak point: the vent nodes' backup batteries aren't keeping them running (new finding 15).
- ⚠️ **Check the battery switch inside both vent boxes.** The two have restarted from zero together at least 11 times since 10 Dec and have never once reported running on battery. Today's missing hour won't be on their SD cards either.
- ⚠️ **Vent 2's clock is still lost, even after that full restart,** so pressing RST probably won't fix it as suggested yesterday. The clock module probably needs reseating, or setting again from a laptop. Its readings still arrive and its CO₂ sensor is fine: the "CO2 sensor problem" in the facts file is the clock flag with the wrong label.

## 15 Dec (day 9) — coolest day yet, no heat stress
- Overcast and wet (17 mm rain): the shed average stayed between 17.4 and 23.5 °C, and for the first time in 9 days no node reached 27 °C. It was cold by the wall instead: Vent 1 spent 7.8 h below 18 °C, the longest recorded so far (2.2 h of it in the late evening), while Vent 2 in the centre never dropped below 18 °C.
- **Analysis:** On the coolest day, Vent 1 by the wall was 1.0 °C cooler than Vent 2 by day, the widest gap yet (0.2 °C on the hottest day), so finding 13 strengthens (r = −0.72 with the outside peak, 7 days). Node 5 was only 0.6 °C cooler than Node 4, its smallest gap so far (1.5–2.3 °C on 7–13 Dec), so its cool spot probably depends on sunshine and isn't a fixed offset (finding 4).
- **For the write-up:** at 14:40 Vent 2 sent the impossible 182.7 °C reading and lost its clock in the same reading; both parts share one set of wires, so this was probably one fault with two symptoms, during rain. It shows why the data pipeline needs both a plausibility check and a fallback timestamp (new finding 14).
- ⚠️ **Vent 2 needs a restart.** Its clock has been lost since 14:40, so its readings still arrive (288 of 288) but carry no time. The nightly script drops them (it reports 62 %), and will show Vent 2 as silent from tomorrow. Pressing its RST button will probably bring the clock back, and it's worth checking the box for water at the same time. Today's Vent 2 figures here use arrival times instead.

## 14 Dec (day 8) — rainy, cooler; wall gap reopens
- Cloudy and wet (15 mm rain, 81 % cloud): the shed peaked at 26.8 °C (Vent 2 28.1 °C), with only 1.3 h at 27 °C+ at the worst node, against 9.8 h the day before. Three inside nodes fell by up to 2.3 °C within 20 min around 13:00, probably when the rain arrived.
- **Analysis:** With the outside peak down to 27.7 °C (35.2 °C on 13 Dec), Vent 1 by the wall was again 0.7 °C cooler than Vent 2 by day (only 0.2 °C yesterday). The gap reopened instead of carrying on shrinking, so it tracks outside heat (r = 0.68 over 6 days) and sensor drift now looks unlikely: finding 13 is now Consistent. Vent 2 was hottest by day again (6 of 6 days) and Node 5 coolest (8 of 8).
- **For the write-up:** the 13–14 Dec outage is a ready-made root-cause example. The office power went at ~20:50, the gateway wasn't on the inverter, and its backup battery ran flat, so ~10 h were lost on all 5 nodes at once. Dad moved the gateway onto the inverter the same day (finding 11, now Confirmed).
- ⚠️ Only 64 % of readings arrived on every node: there's no data from 00:00 to ~07:00 (the outage above) and none from 13:40 to 15:10 (while the gateway was moved). So the night position figures and the night shed-versus-outside gap are missing for today, and the daily mean is biased high. The nodes' SD cards should hold the missing night.

## Week 1 round-up (7–13 Dec)
- **Position ranking** (mean deviation from the shed average, 9–13 Dec): by day Vent 2 +0.9 > Node 4 +0.3 > Vent 1 +0.2 > Node 5 −1.4 °C; at night Vent 2 +0.5 > Node 5 +0.3 > Node 4 0.0 > Vent 1 −0.8 °C.
- **Strongest findings:** (1) Vent 2 in the centre aisle is the hot spot: hottest by day on 5 of 5 days and the site of both heat-stress emergencies (THI 82.3 and 84.2). (3) The air there barely moves (0.04–0.07 m/s against a 1.8 m/s target; ~0.2 m/s by the wall), which is probably the root cause. (4) Node 5 has been cooler by day on 7 of 7 days (−1.4 °C), but this needs the tier answer.
- **Trend through the week:** it got steadily hotter. The daily shed peak rose from 26.3 °C (7 Dec) to 32.1 °C (13 Dec), and hours at 27 °C+ at the worst node went from 1.8 to 9.8. Pre-dawn cold spells came on 6 of 7 days (worst 6.1 h below 18 °C, 12 Dec), but last night stayed above 19 °C. This is the first week, so there's nothing earlier to compare with.
- **Emerging:** the wall's daytime cooling advantage shrank from −0.9 to −0.2 °C over the week (new finding 13). The centre-versus-wall CO₂ difference has gone since 11 Dec.
- **Suggested figure:** a plan view of House 1 with each node at its x/y position, coloured by mean day and night deviation (two small panels, from `positions.csv`). It's the one-glance "where is it hot or cold" figure for the positions section.
- **Open questions:** which tier each node is on (finding 4); where node 3 hangs; which way the far wall faces and whether afternoon sun reaches it (finding 13); whether there was a power cut around 21:00 on 13 Dec.

## 13 Dec (day 7) — hottest day yet, 33.8 °C
- The shed average peaked at 32.1 °C (previous record 30.2). Vent 2 reached 33.8 °C, Vent 1 33.7 °C and Node 4 33.5 °C. The worst node spent 2.3 h at 32 °C+ (danger, 11:15–13:55) and 9.8 h at 27 °C+. THI hit 84.2 at Vent 2 at 12:10, the week's second heat-stress emergency.
- **Analysis:** Node 5 never reached 32 °C (max 30.3 °C, 3.5 °C below Vent 2) and was cooler by day for the 7th day out of 7 (finding 4). Vent 1 by the wall was almost as hot as the centre by day (−0.2 °C, against −0.9 °C on 9–10 Dec), so the wall's daytime advantage has shrunk every day as the days got hotter (new finding 13).
- **For the write-up:** 13 Dec is the clearest heat-stress case so far. Three of the four inside positions spent 1.5–2.3 h above 32 °C, but Node 5 stayed below 30.5 °C: on the same afternoon, where a bird sits in the house changed its peak temperature by about 3.5 °C.
- ⚠️ Data stops at about 20:55 farm time on all five nodes at once, and nothing had arrived 3 h later (00:15). That points to the gateway, WiFi or a power cut, not the nodes, which were complete up to then. Because the late evening is missing, today's daily mean (25.3 °C) is biased high; check that tomorrow's run fills the gap.

## 12 Dec (day 6) — hottest day so far
- Shed average peaked at 30.2 °C; Vent 2 reached 31.6 °C. About 7.5 h at 27 °C+ (heat stress).
- Cold before dawn too: up to 6 h below 18 °C (Vent 1 down to 15.6 °C), so a ~15 °C swing in one day.
- Sharp drop of up to 2.4 °C on two nodes around 14:30 (cloud or a shower?).
- **For the write-up:** on 11–12 Dec the shed was ~0.9 °C *cooler* than outside (node 3) in the daytime but ~0.4–0.9 °C *warmer* at night. Likely the roof shading it by day and the birds' heat at night. Good figure for the shed-vs-outside section, *but* node 3 may be catching sun at midday (it read ~5 °C above the weather model on 10 Dec), so check where it hangs before relying on the daytime part.

## 11 Dec (day 5) — coldest night so far
- Shed average fell to 16.5 °C before dawn; Vent 1 (by the open side) 15.6 °C. Up to 5.6 h below 18 °C.
- Every node 99–100 % complete; nothing wrong with the kit.

## 10 Dec (day 4) — heat-stress emergency
- THI 82.3 at Vent 2 at 11:35 (emergency band); Vent 2 briefly reached 32.2 °C (danger). Hottest day so far at the time.
- Roof sprinklers on around 12:00 (field log); a 1.7 °C drop around 11:30 can't be separated from the cloud and light rain.
- 20-min gap on all nodes ~19:40 (gateway/WiFi, not the nodes).

## 9 Dec (day 3) — vent nodes online
- Vent 1 and Vent 2 started reporting at 08:20 / 08:35. CO₂ fine (max 1,026 ppm vs ISA 2,500).
- **For the write-up:** air is almost still where the nodes are. Vent 2 (centre aisle) averages 0.05 m/s and Vent 1 (by the wall) 0.2 m/s, against a 1.8 m/s target. Strong material for the ventilation / root-cause section if it holds up.

## 8 Dec (day 2)
- Storm-like drop: two nodes fell up to 2.4 °C in 20 min around 19:00.
- Up to 6.3 h at 27 °C+ (node 4) and 4.7 h below 18 °C before dawn.

## 7 Dec (day 1)
- First full day in the shed. Mild: up to 1.8 h at 27 °C+, 1 h below 18 °C.
- 30-min gap on all nodes around 16:00 (gateway/WiFi).
