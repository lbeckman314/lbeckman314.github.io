/* What it is really doing up there. The National Weather Service forecasts each square of the
 * mountain by itself, so the village can have rain while the lodge has snow. The page asks for the
 * latest; where it isn't allowed to (or offline) it uses the copy in weather.js.
 */
(function (root) {
  // place, metres up, forecast square (Portland office)
  const SPOTS = [['govy', 'Government Camp', 1140, 'PQR/140,88'], ['meadows', 'Meadows', 1525, 'PQR/144,88'], ['lodge', 'Timberline', 1932, 'PQR/142,89'], ['summit', 'High on the mountain', 2933, 'PQR/143,91']], TOWNS = [['portland', 'PQR/113,104'], ['welches', 'PQR/134,91'], ['hoodriver', 'PQR/152,105']], url = (g) => 'https://api.weather.gov/gridpoints/' + g;
  /** hourly rows from the service's "from this time, for this long" lists; amounts are shared out over their hours */
  function parse(j) {
    const p = j.properties, span = (v) => { const [a, d] = v.validTime.split('/'), m = /P(?:(\d+)D)?(?:T(?:(\d+)H)?)?/.exec(d); return [Date.parse(a) / 1000, (+m[1] || 0) * 24 + (+m[2] || 0) || 1]; }, t0 = span(p.temperature.values[0])[0], row = (k, f, share) => { const o = []; for (const v of (p[k] || { values: [] }).values) { const [a, n] = span(v), i = Math.round((a - t0) / 3600); for (let h = 0; h < n; h++) if (i + h >= 0 && v.value !== null) o[i + h] = Math.round(f(share ? v.value / n : v.value) * 100) / 100; } return o; };
    const o = { t0, temp: row('temperature', (c) => c * 1.8 + 32), precip: row('quantitativePrecipitation', (v) => v, true), snow: row('snowfallAmount', (v) => v / 10, true), cloud: row('skyCover', (v) => v), wind: row('windSpeed', (v) => v / 1.609), gust: row('windGust', (v) => v / 1.609), dir: row('windDirection', (v) => v) }, n = Math.min(o.temp.length, o.cloud.length, o.wind.length);
    for (const k in o) if (k !== 't0') { o[k].length = n; let last = 0; for (let i = 0; i < n; i++) o[k][i] = last = o[k][i] ?? (k === 'precip' || k === 'snow' ? 0 : last); } return o;
  }
  const good = (d) => d && SPOTS.every(([k]) => d[k] && d[k].temp.length > 12);
  async function load() { const o = {}; await Promise.all(SPOTS.map(async ([k, , , g]) => { const r = await fetch(url(g)); if (!r.ok) throw new Error(r.status); o[k] = parse(await r.json()); })); if (!good(o)) throw new Error('incomplete forecast'); await Promise.all(TOWNS.map(async ([k, g]) => { try { o[k] = parse(await (await fetch(url(g))).json()); } catch { /* that town can do without */ } })); return o; }
  const town = (d, k, t) => (d && d[k] ? row(d[k], t) : null);
  const row = (s, t) => { const x = (t / 1000 - s.t0) / 3600, i = Math.floor(x); if (i < 0 || i >= s.temp.length) return null; const j = Math.min(i + 1, s.temp.length - 1), f = x - i, o = {}; for (const k of ['temp', 'precip', 'snow', 'wind', 'gust']) o[k] = s[k][i] + (s[k][j] - s[k][i]) * f; o.cloud = (s.cloud[i] + (s.cloud[j] - s.cloud[i]) * f) / 100; o.dir = s.dir[i]; return o; };
  /** the weather at a height, between the two nearest forecast squares */
  function at(d, t, h = 1800) {
    if (!d) return null; let i = 0; while (i < SPOTS.length - 2 && h > SPOTS[i + 1][2]) i++; const a = row(d[SPOTS[i][0]], t), b = row(d[SPOTS[i + 1][0]], t); if (!a || !b) return null; const f = Math.max(0, Math.min(1, (h - SPOTS[i][2]) / (SPOTS[i + 1][2] - SPOTS[i][2]))), o = {}; for (const k in a) o[k] = a[k] + (b[k] - a[k]) * f; o.dir = f < 0.5 ? a.dir : b.dir; return o;
  }
  root.WX = { SPOTS, TOWNS, town, url, parse, load, at };
})(typeof window === 'undefined' ? globalThis : window);
