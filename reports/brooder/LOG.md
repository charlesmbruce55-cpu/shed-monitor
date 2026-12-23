# Daily check log — Brooder shed (chicks)

Newest day at the top. Farm time (UTC+2). Sensors in place from 22 Dec 2026, ~17:15; chicks due 24 Dec (their day 1). Full numbers for each day are in `YYYY-MM-DD.facts.md`.
**For the write-up** lines mark things worth using in the dissertation.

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
