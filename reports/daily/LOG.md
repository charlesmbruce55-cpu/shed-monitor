# Daily check log — House 1

Newest day at the top. Farm time (UTC+2). Day 1 = 7 Dec 2026 (first full day). Full numbers for each day are in `YYYY-MM-DD.facts.md`.
**For the write-up** lines mark things worth using in the dissertation.

## 22 Dec (day 16) — last day in House 1, sensors moved at 12:30
- A half day: the sensors were taken down at about 12:35 and moved to the brooder shed. Up to 12:30 the shed average ran from 22.1 to 31.1 °C, the warmest night of the trial (no node below 21.4 °C), until a shower at about 12:00 dropped three inside nodes by up to 2.5 °C within 20 min.
- **Analysis:** Vent 2 was hottest by day and Vent 1 coldest at night one last time, so findings 1 and 2 held on every day and every recorded night since the vent nodes went in: 14 of 14 days and 12 of 12 nights. Both are now Confirmed.
- **For the write-up:** the House 1 data set is now closed and fixed: 6 Dec 17:00 to 22 Dec 12:30, about 13,800 readings. See the end-of-trial summary at the top of `FINDINGS.md`.

## 21 Dec (day 15) — second-hottest day, warmest night yet
- The shed average ran from 20.2 °C, the warmest night yet (19.8 °C on 20 Dec), to 33.7 °C, just under the 20 Dec record. Vent 2 again reached 35.9 °C (0.7 h at 35 °C+) and equalled the record THI of 86.3 (12:41). It passed 27 °C at 07:51, the earliest yet, and its 08:00 reading pointed to a 34.5 °C peak, within the ±1.1 °C scatter (finding 19, second pass).
- **Analysis:** The THI emergency (above 81) lasted 5.7 h at Vent 2 and 5.3 h at Node 4 in the centre aisle, 2.0 h at Vent 1 by the wall and 0.7 h at Node 5, against 3.3 h outside, an eightfold range inside one shed (finding 1). The wall was 1.24 °C cooler than Vent 2 by day, the widest gap yet (previously 0.55–1.0 °C), on the day with the most air moving there (0.26 against 0.03 m/s; findings 3 and 13).
- **For the write-up:** 20 Dec was the first out-of-control day on an I-chart of daily shed means (26.9 °C against a UCL of 26.3 °C from the days before), and 21 Dec sits right on the recalculated limit (26.8 °C), after six rising days in a row on 15–20 Dec. The special cause is the heat wave, not the shed, which argues for charting the shed *minus outside* instead (new finding 20; that daytime gap also missed its prediction today, +0.1 against −0.6 °C, finding 6).
- ⚠️ Node 5's battery fell 0.027 V last night (3.827 → 3.800 V at 02:00–04:00), its fastest drop yet. At the last four nights' rate it reaches 3.4 V around 7 Jan (finding 18).

## Week 2 round-up (14–20 Dec)
- **Position ranking** (mean deviation from the shed average; by day 14–19 Dec, at night 14–20 Dec): by day Vent 2 +0.9 > Node 4 +0.3 > Vent 1 +0.1 > Node 5 −1.3 °C; at night Vent 2 +0.7 > Node 5 +0.1 > Node 4 0.0 > Vent 1 −0.7 °C. That is the same order as 9–13 Dec, so the "map" of the shed is stable from week to week.
- **Strongest findings:** (1) Vent 2 in the centre is the hot spot: hottest by day on 11 of 11 days, and all four inside THI emergencies peaked there. (2) Vent 1 by the open side is the coldest spot on 10 of 10 nights and also ~0.8 °C cooler by day, with about 10× the airflow of the centre (0.2 against 0.02 m/s; findings 2, 3, 13). (3) Node 5's daytime cool spot follows the sun and has passed two predictions (finding 4).
- **Trends vs week 1:** cooler on average (shed mean 22.4 against 23.2 °C) because of the wet 14–16 Dec, then five days of warming (19.5 → 25.0 °C, 15–19 Dec) and warmer nights (Vent 1's low 16.0 → 18.8 °C, 17–20 Dec). The cold end shifted to the wall: Vent 1 averaged 4.4 h a day below 18 °C (2.6 h in week 1), Vent 2 only 0.5 h (1.5 h). Hours at 27 °C+ at Vent 2 fell from 7.5 to 4.4 h a day.
- **Kit:** the gateway fix held (no all-node gaps since 14 Dec), but the vent nodes still restart together in power cuts (findings 15, 17), Vent 2's clock is still lost (finding 14) and Node 5's battery is now falling ~7× faster than the others' (finding 18).
- **Suggested figure:** a floor plan of House 1 with each node's mean daytime and night-time deviation from the shed average (two small panels from `positions.csv`), showing the warm centre and the cool open side at a glance.
- **Open questions:** the battery switch in both vent boxes and Vent 2's clock module (urgent); which tier each node is on (finding 4); collecting the SD cards from nodes 3–5.

## 20 Dec (day 14) — hottest day yet, first hours above 35 °C
- A new record: the shed average peaked at 33.9 °C (previous 32.1 °C, 13 Dec), and Vent 2 reached 35.9 °C, the first readings in the 35 °C+ emergency band (1.3 h; Node 4 0.7 h at up to 35.7 °C). The worst THI was 86.3 (Vent 2, 13:34), the highest so far, and the worst node spent 5.8 h at 32 °C+ and 12.5 h at 27 °C+. It was also the warmest night: no node fell below 18 °C (shed low 19.8 °C).
- **Analysis:** The 08:00 early warning passed its first test: Vent 2's 27.7 °C at 08:00–08:30 pointed to a shed peak of about 34.5 °C, and it was 33.9 °C, within the ±1.1 °C scatter (finding 19). Vent 2 was hottest by day again (12 of 12 days, +1.2 °C), and Node 5 was 2.1 °C below the shed average on the sunniest day, peaking at only 32.3 °C (THI 81.6) while the other inside nodes passed 34.8 °C (findings 1, 4).
- **For the write-up:** on the first day in the ISA emergency band, the time spent there depended on position: 1.3 h at Vent 2 in the centre, 0.7 h at Node 4, none at Vent 1 by the wall (peak 34.9 °C) or at Node 5. One thermometer would have missed it, or reported it for the whole house.
- ⚠️ The nightly check first ran on the morning's data only, because GitHub held the archive run in its queue for 38 min. The archive then failed to save, because the check had saved in the meantime (GitHub's "all jobs have failed" email). Fixed 20 Dec 23:35: the archive now catches up and retries, and this entry was re-run on the full day. Node 5's battery: 3.805 V (finding 18).

## 19 Dec (day 13) — second-hottest day, fourth THI emergency
- The shed average ran from 18.0 to 31.6 °C (mean 25.0 °C), second only to 13 Dec on both counts (the facts file's "record" again skips 13 Dec). Vent 2 peaked at 33.4 °C and THI 83.3 (13:24) and spent 2.9 h in the emergency band and 2.2 h at 32 °C+. Vent 1 (81.9) and Node 4 (82.4) also passed THI 81, but Node 5 didn't (79.2).
- The day was in control on the I-MR check (mean 25.0 °C, limits 18.5–26.7 °C), but it was the third rise in a row (23.1 → 24.0 → 25.0 °C).
- **Analysis:** Node 5 passed its second sunshine prediction: the first 12 days predicted it would be 2.0 °C cooler than Node 4 by day, and it was 1.9 °C, so the shade explanation holds (finding 4, r = −0.77 with midday cloud over 13 days). The wall gap missed again (0.89 °C against 0.64 °C predicted), so "the wall's advantage disappears on hot days" moves to *Didn't hold up*, and finding 13 now reads as a steady ~0.8 °C daytime gap.
- **For the write-up:** on the last two hot days the centre hot spot spent longer in the THI emergency band than the open air outside (Vent 2 2.9 h against 2.2 h at node 3 today, 1.6 h against 1.0 h on 18 Dec), while Node 5 in the same aisle has never reached the band in 13 days. One thermometer per shed would miss this.
- ⚠️ Both vent nodes went quiet together at 11:30–11:35 and restarted at 11:49–11:50, losing 15–20 min in the late-morning heat, and their first CO₂ readings after the restart were 140–170 ppm low again (findings 15, 17). The battery switch check is still outstanding.
- ⚠️ Node 5's battery is falling about 7× faster than nodes 3 and 4 over the last two nights (3.895 → 3.850 V at 02:00–04:00). That isn't urgent (about 3 weeks to 3.4 V at this rate), but it's worth watching (new finding 18).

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
