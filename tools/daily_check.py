#!/usr/bin/env python3
"""Daily check of the shed data for one farm day (Africa/Harare, UTC+2).

Reads the nightly archive in data/ and writes, in the shed's own folder
(reports/brooder/ for the chicks, reports/daily/ for House 1, which finished on 22 Dec 2026):
  YYYY-MM-DD.json       every number and flag (for later analysis / the write-up)
  YYYY-MM-DD.facts.md   a short human-readable list of the facts and flags
  positions.csv         every node's daily figures

Usage: python3 tools/daily_check.py [YYYY-MM-DD] [--site brooder|layer]   (default: yesterday, the live shed)
Sheds, dates and node lists come from v2/config.json; the chicks' target by age from v2/js/chick.js.

Flags have a level:
  problem  - kit or data needs attention (node silent, sensor fault, battery low ...)
  notable  - unusual for the shed (record day, sudden change, out-of-control day ...)
  info     - worth knowing, not unusual
The write-up step decides what is "juicy"; this script only measures.
"""
import json, os, re, sys, glob
from datetime import datetime, timedelta, timezone
import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sites import load_site, default_site, clip

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
OUTS = {'layer': os.path.join(ROOT, 'reports', 'daily')}          # any other shed: reports/<id>
TZ = 'Africa/Harare'

# ISA Brown thresholds (v2/js/core.js LIMITS; research/literature/isa-brown-thresholds.md)
T_COLD, T_COMFORT_HI, T_STRESS, T_DANGER, T_EMERG = 18, 24, 27, 32, 35
CO2_ISA, CO2_LIMIT = 2500, 3000
BATT_LOW, BATT_CRIT = 3.5, 3.4
RSSI_WEAK = -115
WIND_TARGET = 1.8
# per-node temperature offsets from the 5-6 Dec on-site co-location (vs node 5); vent nodes not yet measured
OFFSETS = {3: 0.57, 4: 0.28, 5: 0.0}


def load_raw():
    files = sorted(glob.glob(os.path.join(DATA, 'raw', '*.csv')))
    R = pd.concat([pd.read_csv(f) for f in files], ignore_index=True)
    R['reading_utc'] = pd.to_datetime(R['reading_utc'], utc=True, errors='coerce')
    R['received_utc'] = pd.to_datetime(R['received_utc'], utc=True, errors='coerce')
    # A node that has lost its clock (e.g. Vent 2 from 15 Dec 14:40, flag C) sends readings with no time.
    # Time them by arrival minus that node's usual delay (~90 s) instead of dropping them, and flag them T.
    if 'received_utc' in R:
        R['received_utc'] = pd.to_datetime(R['received_utc'], utc=True, errors='coerce')
        miss = R['reading_utc'].isna() & R['received_utc'].notna()
        if miss.any():
            lag = (R['received_utc'] - R['reading_utc']).dt.total_seconds()
            med = lag[(lag > 0) & (lag < 600)].groupby(R['node']).median()
            R.loc[miss, 'reading_utc'] = R.loc[miss, 'received_utc'] - pd.to_timedelta(R.loc[miss, 'node'].map(med).fillna(90), unit='s')
            R.loc[miss, 'flags'] = R.loc[miss, 'flags'].fillna('').astype(str) + 'T'
            # After an outage the gateway sends its saved readings in one burst, so arrival time is no use for those.
            # Count back from the next reading with the node's reading counter (boot): vents 5 min, others 10 min.
            for node, g in R[miss].sort_values(['received_utc', 'boot']).groupby('node'):
                step = 5 if node in (1, 2) else 10
                ix, rc, bt = list(g.index), list(g['received_utc']), list(g['boot'])
                tm = list(g['reading_utc'])
                moved = [False] * len(ix)
                for i in range(len(ix) - 2, -1, -1):
                    d = bt[i + 1] - bt[i]
                    if (rc[i + 1] - rc[i]).total_seconds() < 0.8 * step * 60 and 0 <= d < 2000 and (d * step * 60 > (rc[i + 1] - rc[i]).total_seconds() + 90 or (d == 0 and moved[i + 1])):
                        tm[i] = tm[i + 1] - pd.Timedelta(minutes=step * d); moved[i] = True
                R.loc[ix, 'reading_utc'] = tm
    R = R.dropna(subset=['reading_utc']).drop_duplicates(['node', 'reading_utc']).sort_values('reading_utc')
    R['farm'] = R['reading_utc'].dt.tz_convert(TZ)
    # Sensor faults, not weather: e.g. Vent 2 read 182.7 °C / 100 %RH for one reading on 15 Dec 14:40 farm.
    # Blank that reading's temperature, humidity and THI and flag it X (same rule as v2/js/core.js PLAUSIBLE).
    bad = R['temp_c'].notna() & ((R['temp_c'] < -10) | (R['temp_c'] > 60))
    if bad.any():
        R.loc[bad, ['temp_c', 'rh_pct', 'thi']] = float('nan')
        R.loc[bad, 'flags'] = R.loc[bad, 'flags'].fillna('').astype(str) + 'X'
    return R


def chick_steps():
    """[(from_day, to_day, low, high)] from the dashboard's own table, so there is only one copy of it."""
    js = open(os.path.join(ROOT, 'v2', 'js', 'chick.js')).read()
    return [tuple(float(v) for v in m) for m in re.findall(r"\{ from: (\d+), to: (\d+), lo: (\d+), hi: (\d+) \}", js)]


def chick_target(day_no):
    st = chick_steps()
    return next(((lo, hi) for a, b, lo, hi in st if a <= day_no <= b), st[0][2:])   # before arrival: the day-1 target


def shed_series(frame, inside):
    """Offset-corrected 30-min means per inside node, averaged across nodes (same method for today and history)."""
    f = frame[frame.node.isin(inside)]
    f = f.assign(tc=f.temp_c - f.node.map(OFFSETS).fillna(0), slot=f.farm.dt.floor('30min'))
    return f.pivot_table(index='slot', columns='node', values='tc').mean(axis=1)


def hours(mask, minutes):
    return round(float(mask.sum()) * minutes / 60, 1)


def r1(x, n=1):
    return None if x is None or (isinstance(x, float) and np.isnan(x)) else round(float(x), n)


def main():
    args = [a for a in sys.argv[1:]]
    site_id = args.pop(args.index('--site') + 1) if '--site' in args else default_site()
    args = [a for a in args if a != '--site']
    site = load_site(site_id); chick = site['profile'] == 'chick'
    OUT = OUTS.get(site_id, os.path.join(ROOT, 'reports', site_id))
    day = args[0] if args else (pd.Timestamp.now(tz=TZ) - pd.Timedelta(days=1)).strftime('%Y-%m-%d')
    d0 = pd.Timestamp(day, tz=TZ); d1 = d0 + pd.Timedelta(days=1)
    start = site['start']
    R = clip(load_raw(), site)
    nodes = site['nodes_df']
    ntype = dict(zip(nodes.node, nodes.type)); nname = dict(zip(nodes.node, nodes.name))
    nint = dict(zip(nodes.node, nodes.interval_min))
    D = R[(R.farm >= d0) & (R.farm < d1)]
    upto = R[R.farm < d1]
    flags = []
    def flag(level, text, kind):
        flags.append({'level': level, 'kind': kind, 'text': text})

    last_reading = R['farm'].max()
    rep = {'farm_date': day, 'generated_utc': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
           'data_until_farm': None if pd.isna(last_reading) else last_reading.strftime('%Y-%m-%d %H:%M'),
           'day_number': int((d0 - start.normalize()).days), 'nodes': {}, 'shed': {}, 'outside': {}, 'events': [], 'flags': flags}
    if pd.isna(last_reading) or last_reading < min(d1, site['end'] or d1) - pd.Timedelta(hours=1):
        flag('problem', f"Data only reaches {rep['data_until_farm']} farm time, so this day is incomplete (farm internet, gateway or the archive)", 'data')

    # ---------- per node: data health + conditions ----------
    present = set(D.node.unique())
    last_day = site['end'] is not None and d0 <= site['end'] < d1
    if last_day: flag('info', f"The sensors left this shed at {site['end']:%H:%M}, so this is a part day", 'moved')
    day_no = lo_t = hi_t = None
    if chick:
        if site.get('chicksDay1'):
            day_no = int((d0 - pd.Timestamp(site['chicksDay1'], tz=TZ)).days) + 1
            lo_t, hi_t = chick_target(day_no)
            rep['chicks'] = {'day': day_no, 'target_c': [lo_t, hi_t], 'in_shed': day_no >= 1}
    for n in sorted(nodes.node):
        g = D[D.node == n].sort_values('farm')
        nm = nname.get(n, f'Node {n}'); typ = ntype.get(n, 'basic'); iv = int(nint.get(n, 10))
        seen_before = (upto.node == n).any()
        if g.empty:
            if seen_before:
                flag('problem', f"{nm}: no readings at all (last seen {upto[upto.node == n].farm.max():%d %b %H:%M})", 'silent')
            continue
        o = {'name': nm, 'type': typ}
        exp = 24 * 60 / iv
        if g.farm.min() > d0 + pd.Timedelta(minutes=iv * 2) and not (R[(R.node == n) & (R.farm < d0)]).shape[0]:
            exp = (d1 - g.farm.min()).total_seconds() / 60 / iv          # node started today
            if last_day: exp = (site['end'] - g.farm.min()).total_seconds() / 60 / iv
            flag('info', f"{nm}: first readings today at {g.farm.min():%H:%M}", 'new_node')
        elif last_day: exp = (site['end'] - d0).total_seconds() / 60 / iv
        o['readings'] = int(len(g)); o['completeness_pct'] = r1(100 * len(g) / exp)
        gaps = g.farm.diff().dt.total_seconds() / 60
        big = g[gaps > iv * 2.5]
        o['gaps'] = [{'from': (t - pd.Timedelta(minutes=float(m))).strftime('%H:%M'), 'to': t.strftime('%H:%M'), 'min': int(m)}
                     for t, m in zip(big.farm, gaps[gaps > iv * 2.5])]
        if o['completeness_pct'] is not None and o['completeness_pct'] < 90:
            flag('problem', f"{nm}: only {o['completeness_pct']:.0f}% of readings arrived", 'completeness')
        fl = g['flags'].dropna().astype(str)
        fc = {}
        for f in fl:
            for ch in f:
                fc[ch] = fc.get(ch, 0) + 1
        o['flags'] = fc
        if fc.get('B'): flag('problem', f"{nm}: temperature/humidity sensor missing on {fc['B']} readings (B flag)", 'sensor')
        if fc.get('L'): flag('problem', f"{nm}: light sensor missing on {fc['L']} readings", 'sensor')
        if fc.get('C'): flag('info', f"{nm}: clock problem on {fc['C']} readings (timed by arrival instead)", 'clock')
        if fc.get('S') and fc['S'] >= 3: flag('problem', f"{nm}: CO2 sensor not answering on {fc['S']} readings", 'sensor')
        if fc.get('W'): flag('info' if fc['W'] < 5 else 'problem', f"{nm}: airflow sensor flag (W) on {fc['W']} readings", 'sensor')
        if fc.get('P'):
            pm = hours(g['flags'].astype(str).str.contains('P'), iv)
            o['on_battery_h'] = pm
            flag('info', f"{nm}: mains off (running on battery) for ~{pm} h", 'power')
        if 'sd_ok' in g and (g['sd_ok'].astype(str).str.lower() == 'no').any():
            k = int((g['sd_ok'].astype(str).str.lower() == 'no').sum())
            flag('problem', f"{nm}: SD card writes failed on {k} readings (live link still has the data)", 'sd')
        # stuck sensor: same temperature for 2 h+
        t = g['temp_c']
        if len(t) > 12:
            runs = (t != t.shift()).cumsum(); longest = int(t.groupby(runs).size().max())
            if longest * iv >= 120:
                flag('problem', f"{nm}: temperature stuck on one value for {longest * iv // 60} h", 'stuck')
        late = ((g['received_utc'] - g['reading_utc']).dt.total_seconds() / 60)
        o['late_readings'] = int((late > 30).sum())
        # A long delay on its own is just the gateway sending saved readings after an outage; a wrong clock runs ahead of
        # arrival, or sits more than 7 days behind.
        delay = (g['received_utc'] - g['reading_utc']).dt.total_seconds() / 60
        if ((delay < -10) | (delay > 7 * 24 * 60)).any():
            flag('problem', f"{nm}: clock looks wrong (reading time far from arrival time)", 'clock')
        b = g['battery_v'].dropna()
        if len(b):
            o['battery_v'] = r1(b.iloc[-12:].mean(), 3)
            if typ != 'vent':
                hist = R[(R.node == n) & (R.farm >= d1 - pd.Timedelta(days=7)) & (R.farm < d1)].dropna(subset=['battery_v'])
                if len(hist) > 100:
                    x = (hist.farm - hist.farm.min()).dt.total_seconds() / 86400
                    slope = np.polyfit(x, hist.battery_v, 1)[0]
                    o['battery_v_per_day'] = r1(slope, 4)
                    if slope < -0.002:
                        o['days_to_3v4'] = int(max(0, (o['battery_v'] - BATT_CRIT) / -slope))
                if o['battery_v'] < BATT_CRIT: flag('problem', f"{nm}: battery {o['battery_v']:.2f} V, swap it now", 'battery')
                elif o['battery_v'] < BATT_LOW: flag('problem', f"{nm}: battery {o['battery_v']:.2f} V, charge/swap soon", 'battery')
                elif o.get('days_to_3v4') is not None and o['days_to_3v4'] < 14:
                    flag('notable', f"{nm}: battery trend reaches 3.4 V in ~{o['days_to_3v4']} days", 'battery')
        rs = g['rssi_dbm'].dropna()
        if len(rs):
            o['rssi_median'] = int(rs.median()); o['rssi_min'] = int(rs.min())
            sn = g['snr_db'].dropna(); o['snr_median'] = r1(sn.median()); o['snr_min'] = r1(sn.min())
            if chick:   # far from the gateway, so a weak signal is normal here: what matters is whether readings get through
                if rs.median() < RSSI_WEAK: flag('info', f"{nm}: signal very weak (median {int(rs.median())} dBm, {o['completeness_pct']}% of readings received)", 'signal')
            elif rs.median() < RSSI_WEAK + 10: flag('problem', f"{nm}: weak radio signal (median {int(rs.median())} dBm)", 'signal')
        # conditions
        tt = g['temp_c'].dropna()
        if len(tt):
            o['temp_min'] = r1(tt.min()); o['temp_min_at'] = g.loc[tt.idxmin(), 'farm'].strftime('%H:%M')
            o['temp_max'] = r1(tt.max()); o['temp_max_at'] = g.loc[tt.idxmax(), 'farm'].strftime('%H:%M')
            o['temp_mean'] = r1(tt.mean(), 2)
            o['h_below_18'] = hours(tt < T_COLD, iv); o['h_18_24'] = hours((tt >= T_COLD) & (tt <= T_COMFORT_HI), iv)
            o['h_27_plus'] = hours(tt >= T_STRESS, iv); o['h_32_plus'] = hours(tt >= T_DANGER, iv); o['h_35_plus'] = hours(tt >= T_EMERG, iv)
            if chick and lo_t is not None and typ != 'outside':
                o['target'] = {'h_on': hours((tt >= lo_t) & (tt <= hi_t), iv), 'h_bit_cold': hours((tt < lo_t) & (tt >= lo_t - 2), iv), 'h_too_cold': hours(tt < lo_t - 2, iv),
                               'h_bit_warm': hours((tt > hi_t) & (tt <= hi_t + 2), iv), 'h_too_hot': hours(tt > hi_t + 2, iv), 'mean_from_target': r1(tt.mean() - (lo_t + hi_t) / 2, 2)}
                if day_no >= 1:
                    if o['target']['h_too_cold'] >= 0.5: flag('notable', f"{nm}: {o['target']['h_too_cold']} h more than 2 °C below the chicks' target ({lo_t:.0f}-{hi_t:.0f} °C)", 'cold')
                    if o['target']['h_too_hot'] >= 0.5: flag('notable', f"{nm}: {o['target']['h_too_hot']} h more than 2 °C above the chicks' target ({lo_t:.0f}-{hi_t:.0f} °C)", 'heat')
        rh = g['rh_pct'].dropna()
        if len(rh) and chick: o['rh_mean'] = r1(rh.mean()); o['h_rh_under_40'] = hours(rh < 40, iv)
        if len(rh):
            o['rh_min'] = r1(rh.min()); o['rh_max'] = r1(rh.max()); o['h_rh_over_70'] = hours(rh > 70, iv)
            if (rh >= 99).sum() * iv >= 60: flag('notable', f"{nm}: humidity at 99-100% for {hours(rh >= 99, iv)} h (condensation on the sensor?)", 'rh')
        th = g['thi'].dropna()
        if len(th):
            o['thi_max'] = r1(th.max()); o['thi_max_at'] = g.loc[th.idxmax(), 'farm'].strftime('%H:%M')
            bands = g['thi_band'].value_counts()
            o['thi_band_h'] = {k: round(float(v) * iv / 60, 1) for k, v in bands.items()}
        if typ == 'vent':
            c = g['co2_ppm'].dropna()
            if len(c):
                o['co2_mean'] = int(c.mean()); o['co2_max'] = int(c.max()); o['co2_max_at'] = g.loc[c.idxmax(), 'farm'].strftime('%H:%M')
                o['h_co2_over_2500'] = hours(c > CO2_ISA, iv)
                if c.max() > CO2_LIMIT: flag('notable', f"{nm}: CO2 reached {int(c.max())} ppm (over the 3,000 limit)", 'co2')
                elif c.max() > CO2_ISA: flag('notable', f"{nm}: CO2 reached {int(c.max())} ppm (over the ISA 2,500 maximum)", 'co2')
            w = g['wind_ms'].dropna()
            if len(w):
                o['wind_mean'] = r1(w.mean(), 2); o['wind_max'] = r1(w.max(), 2)
                gu = g['wind_gust_ms'].dropna()
                o['gust_max'] = r1(gu.max(), 2) if len(gu) else None
        lx = g['lux'].dropna()
        if len(lx): o['lux_max'] = r1(lx.max())
        rep['nodes'][str(n)] = o

    # ---------- shed summary (inside nodes, offset-corrected) ----------
    inside = [n for n in sorted(present) if ntype.get(n) != 'outside']
    outside = [n for n in sorted(present) if ntype.get(n) == 'outside']
    D2 = D.assign(tc=D.temp_c - D.node.map(OFFSETS).fillna(0), slot=D.farm.dt.floor('30min'))   # 30-min means: every node has a value in every slot
    P = D2.pivot_table(index='slot', columns='node', values='tc')
    if inside:
        shed = P[[c for c in inside if c in P]].mean(axis=1)
        S = rep['shed']
        S['nodes'] = inside
        S['temp_min'] = r1(shed.min()); S['temp_max'] = r1(shed.max()); S['temp_mean'] = r1(shed.mean(), 2)
        S['hottest_node_max'] = max((rep['nodes'][str(n)].get('temp_max', -99), rep['nodes'][str(n)]['name']) for n in inside)
        S['coldest_node_min'] = min((rep['nodes'][str(n)].get('temp_min', 99), rep['nodes'][str(n)]['name']) for n in inside)
        S['worst_thi'] = max((rep['nodes'][str(n)].get('thi_max', 0), rep['nodes'][str(n)]['name'], rep['nodes'][str(n)].get('thi_max_at')) for n in inside)
        if chick: pass   # the THI bands and 18-24 °C limits below are for adult hens
        elif S['worst_thi'][0] > 81: flag('notable', f"Heat-stress emergency: THI {S['worst_thi'][0]} at {S['worst_thi'][1]} ({S['worst_thi'][2]})", 'heat')
        hot = max(rep['nodes'][str(n)].get('h_27_plus', 0) for n in inside)
        if hot >= 1 and not chick: flag('info', f"Up to {hot} h at 27 °C or above (ISA heat stress) at the worst node", 'heat')
        dang = max(rep['nodes'][str(n)].get('h_32_plus', 0) for n in inside)
        if dang > 0 and not chick: flag('notable', f"Up to {dang} h at 32 °C or above (danger) at the worst node", 'heat')
        cold = max(rep['nodes'][str(n)].get('h_below_18', 0) for n in inside)
        if cold >= 1 and not chick: flag('info', f"Up to {cold} h below 18 °C (ISA too cold) before dawn", 'cold')
        if S['coldest_node_min'][0] < 15 and not chick: flag('notable', f"Cold night: {S['coldest_node_min'][1]} fell to {S['coldest_node_min'][0]} °C", 'cold')
        # sudden change: two or more inside nodes move 2 °C+ the same way within ~20 min (weather front, storm, sprinkler...)
        jumps = []
        for n in inside:
            g = D[D.node == n].set_index('farm')['temp_c'].dropna()
            if len(g) < 4: continue
            ch = g - g.shift(freq='20min').reindex(g.index, method='nearest', tolerance=pd.Timedelta('6min'))
            for t, v in ch.dropna().items():
                # drops of 1.5 °C (storm, rain, sprinklers) or rises of 3 °C (ordinary morning warm-ups are 1.5-2.5 °C)
                if v <= -1.5 or v >= 3.0: jumps.append((t.floor('30min'), int(np.sign(v)), n, v))
        if jumps:
            J = pd.DataFrame(jumps, columns=['slot', 'sign', 'node', 'v'])
            for (slot, sg), grp in J.groupby(['slot', 'sign']):
                if grp.node.nunique() >= 2:
                    flag('notable', f"Sudden change: {grp.node.nunique()} inside nodes {'rose 3' if sg > 0 else 'fell 1.5'} °C+ within 20 min around {slot:%H:%M} (up to {grp.v.abs().max():.1f} °C)", 'sudden')
                    break
        # node spread (in-shed, corrected)
        if len(inside) > 1:
            spread = P[[c for c in inside if c in P]].max(axis=1) - P[[c for c in inside if c in P]].min(axis=1)
            S['spread_mean'] = r1(spread.mean(), 2); S['spread_max'] = r1(spread.max()); S['spread_max_at'] = spread.idxmax().strftime('%H:%M')
        if outside:
            o3 = P[outside[0]] if outside[0] in P else None
            if o3 is not None:
                gap = (shed - o3).dropna()
                if len(gap):
                    hr = gap.index.hour
                    S['shed_minus_outside_night'] = r1(gap[(hr >= 0) & (hr < 6)].mean(), 2)
                    S['shed_minus_outside_day'] = r1(gap[(hr >= 10) & (hr < 16)].mean(), 2)
        # history: records and control limits on the daily mean (I-MR chart)
        insh = [n for n in nodes.node if ntype.get(n) != 'outside']
        hist = R[(R.farm < d0) & (R.node.isin(insh))]
        if not hist.empty and not chick:     # chicks: the target moves with age, so records and fixed control limits mean nothing
            hs = shed_series(hist, insh)
            fd = hs.index.strftime('%Y-%m-%d')
            cover = pd.Series(1, index=hs.index).groupby(fd).size(); full = cover[cover >= 44].index   # whole days only (>= 22 h)
            dm = hs.groupby(fd).agg(['mean', 'max', 'min']).loc[full]
            if d0.strftime('%Y-%m-%d') not in dm.index and len(dm) >= 3:
                S['days_in_history'] = int(len(dm))
                if S['temp_max'] > dm['max'].max() + 0.05: flag('notable', f"Hottest day so far (shed average peaked at {S['temp_max']} °C; previous best {dm['max'].max():.1f})", 'record')
                if S['temp_min'] < dm['min'].min() - 0.05: flag('notable', f"Coldest night so far (shed average down to {S['temp_min']} °C; previous {dm['min'].min():.1f})", 'record')
                if len(dm) >= 14:
                    m = dm['mean'].values; mr = np.abs(np.diff(m)).mean(); sig = mr / 1.128
                    lcl, ucl = m.mean() - 3 * sig, m.mean() + 3 * sig
                    S['imr_limits'] = [r1(lcl, 2), r1(ucl, 2)]
                    if S['temp_mean'] > ucl or S['temp_mean'] < lcl:
                        flag('notable', f"Out of control: daily mean {S['temp_mean']} °C is outside the I-chart limits {lcl:.1f}-{ucl:.1f} °C", 'spc')
                    last = list(m[-7:]) + [S['temp_mean']]
                    if len(last) == 8 and (all(x > m.mean() for x in last) or all(x < m.mean() for x in last)):
                        flag('notable', "Eight days in a row on the same side of the average (a shift in the process?)", 'spc')
    # ---------- positions: how each spot in the shed compares (the spatial story) ----------
    pos = {}
    if len(inside) >= 2:
        cols = [c for c in inside if c in P]
        hr = P.index.hour
        dayM, nightM = (hr >= 10) & (hr < 16), (hr >= 0) & (hr < 6)
        avg = P[cols].mean(axis=1)
        xy = {int(r_.node): (r_.x, r_.y, r_.position) for r_ in nodes.itertuples()}
        rows = []
        for n in cols:
            o = rep['nodes'][str(n)]
            x, y, where = xy.get(n, (None, None, ''))
            e = {'name': o['name'], 'where': where, 'x': None if pd.isna(x) else float(x), 'y': None if pd.isna(y) else float(y),
                 'day_mean': r1(P.loc[dayM, n].mean(), 2), 'night_mean': r1(P.loc[nightM, n].mean(), 2),
                 'day_dev': r1((P.loc[dayM, n] - avg[dayM]).mean(), 2), 'night_dev': r1((P.loc[nightM, n] - avg[nightM]).mean(), 2),
                 'max': o.get('temp_max'), 'min': o.get('temp_min'), 'h_27_plus': o.get('h_27_plus'), 'h_below_18': o.get('h_below_18'),
                 'offset_known': n in OFFSETS}
            pos[str(n)] = e
            rows.append({'farm_date': day, 'node': n, **{k: e[k] for k in ['x', 'y', 'day_mean', 'night_mean', 'day_dev', 'night_dev', 'max', 'min', 'h_27_plus', 'h_below_18']}})
        hotd = max(pos.values(), key=lambda e: e['day_dev'] if e['day_dev'] is not None else -99)  # (None = node not running then)
        coldn = min(pos.values(), key=lambda e: e['night_dev'] if e['night_dev'] is not None else 99)
        rep['positions'] = {'nodes': pos, 'hottest_by_day': hotd['name'], 'coldest_at_night': coldn['name']}
        # along the house: centre-aisle nodes (y about 0.5), temperature against distance along the airflow
        ca = [(e['x'], e['day_mean'], e['night_mean'], e['name']) for e in pos.values() if e['x'] is not None and e['y'] is not None and abs(e['y'] - 0.5) < 0.1]
        if len(ca) >= 2:
            ca.sort()
            xs_ = [c[0] for c in ca]
            if max(xs_) - min(xs_) >= 0.2:
                def grad(i):
                    pts = [(c[0], c[i]) for c in ca if c[i] is not None]
                    return r1(np.polyfit([p_[0] for p_ in pts], [p_[1] for p_ in pts], 1)[0], 2) if len(pts) >= 2 and max(p_[0] for p_ in pts) - min(p_[0] for p_ in pts) >= 0.2 else None
                rep['positions']['along_aisle'] = {'order': [c[3] for c in ca], 'day_gradient_per_house': grad(1), 'night_gradient_per_house': grad(2)}
        # across the house: a wall-side node against the centre-aisle node nearest to it along the house
        wall = [(k, e) for k, e in pos.items() if e['y'] is not None and e['y'] > 0.8]
        cen = [(k, e) for k, e in pos.items() if e['y'] is not None and abs(e['y'] - 0.5) < 0.1]
        if wall and cen:
            wk, we = wall[0]
            ck, ce = min(cen, key=lambda t: abs((t[1]['x'] or 0) - (we['x'] or 0)))
            if abs((ce['x'] or 0) - (we['x'] or 0)) <= 0.2:
                acr = {'wall': we['name'], 'centre': ce['name'],
                       'day_temp_diff': r1(we['day_mean'] - ce['day_mean'], 2) if None not in (we['day_mean'], ce['day_mean']) else None,
                       'night_temp_diff': r1(we['night_mean'] - ce['night_mean'], 2) if None not in (we['night_mean'], ce['night_mean']) else None}
                wo, co = rep['nodes'][wk], rep['nodes'][ck]
                for k_ in ['co2_mean', 'wind_mean']:
                    if wo.get(k_) is not None and co.get(k_) is not None:
                        acr[k_ + '_wall_vs_centre'] = [wo[k_], co[k_]]
                rh_w = D[D.node == int(wk)].rh_pct.mean(); rh_c = D[D.node == int(ck)].rh_pct.mean()
                acr['rh_mean_wall_vs_centre'] = [r1(rh_w), r1(rh_c)]
                rep['positions']['across'] = acr
        # running tally over all days so far (reports/daily/positions.csv)
        pf = os.path.join(OUT, 'positions.csv')
        old = pd.read_csv(pf) if os.path.exists(pf) else pd.DataFrame()
        if len(old): old = old[old.farm_date != day]
        allp = pd.concat([old, pd.DataFrame(rows)], ignore_index=True).sort_values(['farm_date', 'node'])
        os.makedirs(OUT, exist_ok=True); allp.to_csv(pf, index=False)
        allp = allp[allp.farm_date <= day]
        nm_ = {int(k): v for k, v in nname.items()}
        tally = {}
        for fdate, g_ in allp.groupby('farm_date'):
            if g_.node.nunique() < 2: continue
            # skip a measure when no node has it that day (e.g. a gateway outage over the whole night)
            if g_.day_dev.notna().any(): tally.setdefault(nm_.get(int(g_.loc[g_.day_dev.idxmax(), 'node'])), [0, 0])[0] += 1
            if g_.night_dev.notna().any(): tally.setdefault(nm_.get(int(g_.loc[g_.night_dev.idxmin(), 'node'])), [0, 0])[1] += 1
        means = allp.groupby('node')[['day_dev', 'night_dev']].mean().round(2)
        rep['positions']['to_date'] = {'days': int(allp.farm_date.nunique()),
            'hottest_by_day_count': {k: v[0] for k, v in tally.items() if v[0]}, 'coldest_at_night_count': {k: v[1] for k, v in tally.items() if v[1]},
            'mean_day_dev': {nm_.get(int(n)): float(v) for n, v in means.day_dev.items() if pd.notna(v)}, 'mean_night_dev': {nm_.get(int(n)): float(v) for n, v in means.night_dev.items() if pd.notna(v)}}

    if outside:
        g = D[D.node == outside[0]]
        if len(g): rep['outside']['node'] = {'name': nname.get(outside[0]), 'temp_min': r1(g.temp_c.min()), 'temp_max': r1(g.temp_c.max())}
    try:
        W = pd.read_csv(os.path.join(DATA, 'weather.csv'))
        W['farm'] = pd.to_datetime(W.hour_utc, utc=True).dt.tz_convert(TZ)
        w = W[(W.farm >= d0) & (W.farm < d1)]
        if len(w):
            rep['outside']['model'] = {'temp_min': r1(w.temp_c.min()), 'temp_max': r1(w.temp_c.max()), 'rain_mm': r1(w.rain_mm.sum()),
                                       'cloud_mean': int(w.cloud_pct.mean()), 'kind': '/'.join(sorted(w.kind.unique()))}
            if w.rain_mm.sum() >= 5: flag('info', f"Rain: {w.rain_mm.sum():.0f} mm (weather model)", 'weather')
    except Exception as e:
        rep['outside']['model_error'] = str(e)
    # gaps on every node at once = gateway / WiFi / power
    allg = {}
    for n, o in rep['nodes'].items():
        for gp in o.get('gaps', []):
            allg.setdefault(gp['to'][:4], set()).add(n)
    common = [k for k, v in allg.items() if len(v) >= max(2, len(present) - 1)]
    if common: flag('info', f"Gaps on all nodes at once around {', '.join(sorted(common))}0 (gateway / WiFi / power, not the nodes)", 'gateway')
    # events typed in the Sheet
    try:
        E = pd.read_csv(os.path.join(DATA, 'events.csv'))
        E['farm'] = pd.to_datetime(E.time_utc, utc=True, errors='coerce').dt.tz_convert(TZ)
        e = E[(E.farm >= d0) & (E.farm < d1)]
        rep['events'] = [{'time': t.strftime('%H:%M'), 'kind': k, 'note': nt, 'source': s} for t, k, nt, s in zip(e.farm, e.kind, e.note, e.source)]
    except Exception:
        pass

    os.makedirs(OUT, exist_ok=True)
    json.dump(rep, open(os.path.join(OUT, f'{day}.json'), 'w'), indent=1, default=str)
    title = f"# Facts for {day} (farm day {rep['day_number']})"
    if chick: title = f"# {site['name']}: facts for {day}" + ('' if day_no is None else f" (chicks' day {day_no}, target {lo_t:.0f}-{hi_t:.0f} °C)" if day_no >= 1 else f" (empty shed, chicks due in {1 - day_no} day{'s' if day_no < 0 else ''}, target on arrival {lo_t:.0f}-{hi_t:.0f} °C)")
    lines = [title, f"Data until: {rep['data_until_farm']} farm time", '']
    S = rep['shed']
    if S:
        lines.append(f"Shed (nodes {', '.join(map(str, S['nodes']))}, offset-corrected average): {S['temp_min']}–{S['temp_max']} °C, mean {S['temp_mean']} °C. "
                     f"Hottest node {S['hottest_node_max'][1]} {S['hottest_node_max'][0]} °C; coldest {S['coldest_node_min'][1]} {S['coldest_node_min'][0]} °C" + ('.' if chick else f"; worst THI {S['worst_thi'][0]} ({S['worst_thi'][1]}, {S['worst_thi'][2]})."))
        if 'shed_minus_outside_night' in S: sg0 = lambda v: 'n/a' if v is None else f'{v:+}'; lines.append(f"Shed minus outside node: night {sg0(S['shed_minus_outside_night'])} °C, day {sg0(S['shed_minus_outside_day'])} °C. Node spread mean {S.get('spread_mean')} °C, max {S.get('spread_max')} at {S.get('spread_max_at')}.")
    m = rep['outside'].get('model')
    if m: lines.append(f"Outside (weather model): {m['temp_min']}–{m['temp_max']} °C, rain {m['rain_mm']} mm, cloud {m['cloud_mean']}%.")
    for n, o in rep['nodes'].items():
        bits = [f"{o['name']}: {o.get('readings')} readings ({o.get('completeness_pct')}%)", f"{o.get('temp_min')}–{o.get('temp_max')} °C",
                f"<18 °C {o.get('h_below_18')} h, ≥27 °C {o.get('h_27_plus')} h", f"THI max {o.get('thi_max')}"]
        if chick:
            bits = bits[:2] + [f"mean {o.get('temp_mean')} °C"]; t_ = o.get('target')
            if t_: bits.append(f"on target {t_['h_on']} h, a bit cold {t_['h_bit_cold']} h, too cold {t_['h_too_cold']} h, a bit warm {t_['h_bit_warm']} h, too hot {t_['h_too_hot']} h; mean {t_['mean_from_target']:+} °C from target")
            bits += [f"RH mean {o.get('rh_mean')}% ({o.get('rh_min')}-{o.get('rh_max')})", f"signal median {o.get('rssi_median')} dBm, worst {o.get('rssi_min')}, SNR median {o.get('snr_median')} dB"]
        if o['type'] == 'vent': bits += [f"CO2 mean {o.get('co2_mean')} max {o.get('co2_max')} ppm", f"air {o.get('wind_mean')} m/s (max {o.get('wind_max')})"]
        if o.get('battery_v') is not None: bits.append(f"batt {o['battery_v']} V")
        lines.append('- ' + '; '.join(bits))
    PZ = rep.get('positions')
    if PZ:
        lines += ['', 'Positions (offset-corrected where known; vent nodes have no co-location offset yet, so treat their differences as ±0.5 °C):']
        for k, e in PZ['nodes'].items():
            sg = lambda v: 'n/a' if v is None else f'{v:+}'
            lines.append(f"- {e['name']} ({e['where']}): day {e['day_mean']} °C ({sg(e['day_dev'])} vs shed average), night {e['night_mean']} °C ({sg(e['night_dev'])})")
        lines.append(f"Hottest by day: {PZ['hottest_by_day']}; coldest at night: {PZ['coldest_at_night']}.")
        if 'along_aisle' in PZ: lines.append(f"Along the centre aisle ({' → '.join(PZ['along_aisle']['order'])}, in the airflow direction): {PZ['along_aisle']['day_gradient_per_house']} °C per house length by day, {PZ['along_aisle']['night_gradient_per_house']} at night.")
        if 'across' in PZ:
            a = PZ['across']; extra = '; '.join(f"{k.replace('_wall_vs_centre', '')} wall {v[0]} vs centre {v[1]}" for k, v in a.items() if k.endswith('wall_vs_centre'))
            lines.append(f"Across the house ({a['wall']} by the wall vs {a['centre']} centre): temp day {a['day_temp_diff']} °C, night {a['night_temp_diff']} °C; {extra}.")
        t = PZ.get('to_date')
        if t: lines.append(f"So far ({t['days']} days): hottest-by-day count {t['hottest_by_day_count']}; coldest-at-night count {t['coldest_at_night_count']}; mean day deviation {t['mean_day_dev']}; mean night deviation {t['mean_night_dev']}.")
    if rep['events']: lines += ['', 'Events: ' + '; '.join(f"{e['time']} {e['note']}" for e in rep['events'])]
    lines += ['', 'Flags:'] + ([f"- [{f['level']}] {f['text']}" for f in flags] or ['- none'])
    open(os.path.join(OUT, f'{day}.facts.md'), 'w').write('\n'.join(lines) + '\n')
    print('\n'.join(lines))


if __name__ == '__main__':
    main()
