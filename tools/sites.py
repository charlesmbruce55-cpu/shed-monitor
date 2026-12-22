"""The sheds ("sites") the sensors have been in, read from v2/config.json (the one place they are set)."""
import json, os
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TZ = 'Africa/Harare'


def load_site(site_id):
    cfg = json.load(open(os.path.join(ROOT, 'v2', 'config.json')))
    s = next(x for x in cfg['sites'] if x['id'] == site_id)
    s = dict(s)
    s['start'] = pd.Timestamp(s['startDate'], tz=TZ)
    s['end'] = pd.Timestamp(s['endDate'], tz=TZ) if s.get('endDate') else None
    s['nodes_df'] = pd.DataFrame(s['nodes'])
    return s


def default_site():
    return json.load(open(os.path.join(ROOT, 'v2', 'config.json')))['defaultSite']


def clip(R, site, col='farm'):
    """Only the readings taken while the sensors were in this shed (start and end included)."""
    m = R[col] >= site['start']
    if site['end'] is not None:
        m &= R[col] <= site['end'] + pd.Timedelta(seconds=59)
    return R[m]
