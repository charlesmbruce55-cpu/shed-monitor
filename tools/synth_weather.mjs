// Fake Open-Meteo for tests: a smooth farm-like day (coolest ~05:00, warmest ~14:00 farm time),
// sunshine by day, an afternoon breeze, and the same "heatwave" days as tools/synth.mjs.
// version changes the forecast hours only (to test that a newer forecast overwrites the old one).
export function openMeteoMock(url, nowMs, version = 1) {
  const q = new URL(url).searchParams;
  const past = +q.get('past_days'), fc = +q.get('forecast_days');
  const day0 = Math.floor(nowMs / 86400000) * 86400000 - past * 86400000;
  const n = (past + fc) * 24;
  const time = [], T = [], RH = [], DEW = [], WIND = [], CLOUD = [], SUN = [], RAIN = [];
  for (let i = 0; i < n; i++) {
    const ms = day0 + i * 3600000;
    const h = ((ms / 3600000 + 2) % 24 + 24) % 24, d = Math.floor((ms + 2 * 3600000) / 86400000);
    const hot = d % 7 === 3 || d % 7 === 4 ? 3 : 0;
    const t = 21 + 6 * Math.sin((h - 8) / 24 * 2 * Math.PI) + hot + (ms > nowMs ? (version - 1) * 0.5 : 0);
    const rh = Math.max(20, Math.min(95, 62 - 22 * Math.sin((h - 8) / 24 * 2 * Math.PI) - hot * 2));
    const g = Math.log(rh / 100) + 17.625 * t / (243.04 + t);
    time.push(new Date(ms).toISOString().slice(0, 16));
    T.push(+t.toFixed(1)); RH.push(Math.round(rh)); DEW.push(+(243.04 * g / (17.625 - g)).toFixed(1));
    WIND.push(+(1.5 + 2 * Math.max(0, Math.sin((h - 10) / 24 * 2 * Math.PI))).toFixed(1));
    CLOUD.push(20 + (d % 5) * 10);
    SUN.push(Math.round(Math.max(0, 950 * Math.sin((h - 6.5) / 12.5 * Math.PI))));
    RAIN.push(d % 9 === 0 && h > 15 && h < 18 ? 2.4 : 0);
  }
  return { code: 200, body: JSON.stringify({ latitude: -17.75, longitude: 30.9, utc_offset_seconds: 0, timezone: 'GMT',
    hourly_units: { time: 'iso8601', temperature_2m: '°C' },
    hourly: { time, temperature_2m: T, relative_humidity_2m: RH, dew_point_2m: DEW, wind_speed_10m: WIND, cloud_cover: CLOUD, shortwave_radiation: SUN, precipitation: RAIN } }) };
}
