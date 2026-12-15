#!/usr/bin/env python3
"""Build the data files for the private egg-production x shed-climate dashboard.

The egg records are farm business data, so they are NOT in this (public) repo.
They are passed in as a folder holding the CSVs kept in the Claude project:
  egg-production-houses-daily.csv, egg-production-house1-sections.csv,
  egg-grading-farm.csv, isa_standard.csv (ISA Brown cage guide v1.1),
  optional extra_events.csv (time_utc,farm_date,node,kind,note,source)

Usage: python3 tools/build_farm_dashboard.py EGG_DIR OUT_DIR
Writes to OUT_DIR (never commit it): farm_daily.csv, h1_sections.csv,
climate_daily.csv, grading.csv, events.csv, isa_standard.csv, record_checks.csv
"""
import os, sys, shutil
import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from daily_check import load_raw, start_time, shed_series, DATA, TZ  # same method as the nightly check

MATURE = ['3A', '3B', '3C', '4A', '4B']           # control houses for House 1 (House 2 is still coming into lay)
DEFECTS = {'Dirty', 'Breakages', 'Pulp', 'Rejects', 'Discards'}
WRITTEN_GRADED = {'2026-12-14': 58250}         # 'eggs graded' total written on each grading sheet
SIZES = ['Extra large', 'Large', 'Standard', 'Medium', 'Small', 'Pullets']


def climate_daily():
    R = load_raw()
    R = R[R.farm >= start_time()]
    nodes = pd.read_csv(os.path.join(DATA, 'nodes.csv'))
    ntype = dict(zip(nodes.node, nodes.type))
    inside = [n for n in nodes.node if ntype.get(n) != 'outside']
    outside = [n for n in nodes.node if ntype.get(n) == 'outside']
    s = shed_series(R, inside)                     # 30-min offset-corrected shed average
    s.index = s.index.tz_convert(TZ)
    df = s.to_frame('t')
    df['farm_date'] = df.index.strftime('%Y-%m-%d')
    g = df.groupby('farm_date')['t']
    C = pd.DataFrame({
        'shed_max': g.max(), 'shed_mean': g.mean(), 'shed_min': g.min(),
        'h_27_plus': g.apply(lambda x: (x >= 27).sum() * 0.5),
        'h_32_plus': g.apply(lambda x: (x >= 32).sum() * 0.5),
        'h_below_18': g.apply(lambda x: (x < 18).sum() * 0.5),
        'completeness_pct': g.count() / 48 * 100,
    })
    R['farm_date'] = R.farm.dt.strftime('%Y-%m-%d')
    ins = R[R.node.isin(inside)]
    C['thi_max'] = ins.groupby('farm_date')['thi'].max() if 'thi' in R else np.nan
    C['rh_mean'] = ins.groupby('farm_date')['rh_pct'].mean() if 'rh_pct' in R else np.nan
    if outside:
        o = R[R.node.isin(outside)].groupby('farm_date')['temp_c']
        C['outside_node_max'] = o.max(); C['outside_node_min'] = o.min()
    W = pd.read_csv(os.path.join(DATA, 'weather.csv'))
    W = W[W.kind == 'past'] if 'kind' in W else W
    w = W.groupby('farm_date')
    C['weather_max'] = w['temp_c'].max(); C['weather_min'] = w['temp_c'].min(); C['rain_mm'] = w['rain_mm'].sum()
    C = C[C.index.isin(C.index)]
    C.index.name = 'farm_date'
    C['full_day'] = (C.completeness_pct >= 22 / 24 * 100).astype(int)
    C['usable'] = (C.completeness_pct >= 60).astype(int)   # enough of the day to trust its peak (6 Dec install day and today are not)
    return C.round(2).reset_index()


def main(egg_dir, out):
    os.makedirs(out, exist_ok=True)
    H = pd.read_csv(os.path.join(egg_dir, 'egg-production-houses-daily.csv'), dtype={'house': str})
    S = pd.read_csv(os.path.join(egg_dir, 'egg-production-house1-sections.csv'), dtype={'house': str})
    G = pd.read_csv(os.path.join(egg_dir, 'egg-grading-farm.csv'))
    I = pd.read_csv(os.path.join(egg_dir, 'isa_standard.csv'))
    shutil.copy(os.path.join(egg_dir, 'isa_standard.csv'), os.path.join(out, 'isa_standard.csv'))
    std = dict(zip(I.week, I.lay_pct))

    # ---- farm_daily: one row per house per day ----
    H['hd_pct'] = (100 * H.eggs / H.chickens).round(2)
    H['isa_std_pct'] = H.age_weeks.map(std)
    H['perf_index'] = (H.hd_pct / H.isa_std_pct).round(3)
    mat = H[H.house.isin(MATURE)].groupby('date').eggs.sum()
    h1 = H[H.house == '1'].set_index('date').eggs
    share = (h1 / mat).round(4)
    H['h1_share_of_mature'] = np.where(H.house == '1', H.date.map(share), np.nan)
    H['eggs_7d_avg'] = H.sort_values('date').groupby('house').eggs.transform(lambda x: x.rolling(7, min_periods=1).mean()).round(0)
    H = H.sort_values(['date', 'house'])
    H[['date', 'house', 'age_weeks', 'chickens', 'deaths', 'eggs', 'hd_pct', 'prod_pct_sheet', 'isa_std_pct', 'perf_index',
       'h1_share_of_mature', 'eggs_7d_avg', 'farm_eggs_daily_total', 'farm_boxes']].to_csv(os.path.join(out, 'farm_daily.csv'), index=False)

    # ---- h1_sections ----
    S['hd_pct'] = (100 * S.eggs / S.chickens).round(2)
    house_pct = S.groupby('date').apply(lambda d: 100 * d.eggs.sum() / d.chickens.sum())
    S['house_pct'] = S.date.map(house_pct).round(2)
    S['dev_from_house'] = (S.hd_pct - S.house_pct).round(2)
    S['rank'] = S.groupby('date').hd_pct.rank(ascending=False, method='min').astype(int)
    S['removed_beyond_deaths'] = S.start_birds - S.chickens - S.deaths_to_date
    S[['date', 'section', 'age_weeks', 'start_birds', 'chickens', 'deaths', 'deaths_to_date', 'removed_beyond_deaths', 'eggs',
       'hd_pct', 'prod_pct_sheet', 'house_pct', 'dev_from_house', 'rank']].to_csv(os.path.join(out, 'h1_sections.csv'), index=False)

    # ---- grading ----
    G['category'] = np.where(G.grade.isin(DEFECTS), 'defect', np.where(G.grade.isin(SIZES), 'size', 'other'))
    G['defect'] = G.grade.isin(DEFECTS).astype(int)
    tot = G.groupby('graded_on').eggs.transform('sum')
    G['pct'] = (100 * G.eggs / tot).round(2)
    G['graded_total'] = tot
    G[['graded_on', 'eggs_picked_on', 'grade', 'category', 'defect', 'eggs', 'pct', 'graded_total']].to_csv(os.path.join(out, 'grading.csv'), index=False)

    # ---- climate ----
    C = climate_daily()
    C.to_csv(os.path.join(out, 'climate_daily.csv'), index=False)

    # ---- events (manual only) ----
    E = pd.read_csv(os.path.join(DATA, 'events.csv'))
    E = E[E.source != 'auto']
    extra = os.path.join(egg_dir, 'extra_events.csv')
    if os.path.exists(extra):
        E = pd.concat([E, pd.read_csv(extra)], ignore_index=True)
    E = E.drop_duplicates(['farm_date', 'note']).sort_values('time_utc')
    E[['time_utc', 'farm_date', 'kind', 'note']].to_csv(os.path.join(out, 'events.csv'), index=False)

    # ---- record checks (slips in the handwritten sheets) ----
    chk = []
    secsum = S.groupby('date').eggs.sum()
    for d, v in secsum.items():
        w = h1.get(d)
        if w is not None and v != w:
            chk.append([d, '1', 'House 1 sections add up to a different total than the written daily total', f'sections {v:,} vs written {int(w):,}', int(v - w)])
    for _, r in S.iterrows():
        if r.hd_pct >= 99.5:
            chk.append([r.date, '1', f'Section {r.section} at {r.hd_pct:.0f}% (eggs from another section or a miscount?)', f'{r.eggs} eggs / {r.chickens} hens', None])
    for sec, g in S.sort_values('date').groupby('section'):
        g = g.reset_index(drop=True)
        for i in range(1, len(g)):
            exp = g.chickens[i - 1] - g.deaths[i]
            if abs(g.chickens[i] - exp) >= 3:      # +-1 is just deaths booked a day early/late
                chk.append([g.date[i], '1', f'Section {sec} hen count changed by more than its deaths', f'{g.chickens[i - 1]} - {g.deaths[i]} deaths -> {g.chickens[i]}', int(g.chickens[i] - exp)])
    last = S[S.date == S.date.max()]
    for _, r in last.iterrows():
        if r.removed_beyond_deaths < 0:
            chk.append([r.date, '1', f'Section {r.section} has more hens than its start minus deaths', f'2,400 - {r.deaths_to_date} deaths = {2400 - r.deaths_to_date}, but {r.chickens} hens', int(r.removed_beyond_deaths)])
    for _, r in H.iterrows():
        if pd.notna(r.prod_pct_sheet) and abs(r.prod_pct_sheet - r.hd_pct) >= 1.5:
            chk.append([r.date, r.house, 'Written production % differs from eggs / hens', f'written {r.prod_pct_sheet:.0f}% vs {r.hd_pct:.1f}%', round(r.prod_pct_sheet - r.hd_pct, 1)])
    small = 0
    for sec, g in S.sort_values('date').groupby('section'):
        g = g.reset_index(drop=True)
        small += sum(1 for i in range(1, len(g)) if 0 < abs(g.chickens[i] - (g.chickens[i - 1] - g.deaths[i])) < 3)
    if small:
        chk.append([S.date.max(), '1', 'Hen counts off by 1-2 from the deaths written (deaths probably booked a day early or late)', f'{small} times so far', small])
    for d, g in G.groupby('graded_on'):
        w = WRITTEN_GRADED.get(d)
        if w and int(g.eggs.sum()) != w:
            chk.append([d, 'farm', 'Grading sheet: grades add up to a different total than written', f'{int(g.eggs.sum()):,} vs written {w:,}', int(g.eggs.sum() - w)])
    pd.DataFrame(chk, columns=['date', 'house', 'check', 'detail', 'size']).sort_values('date').to_csv(os.path.join(out, 'record_checks.csv'), index=False)
    print('wrote', sorted(os.listdir(out)))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
